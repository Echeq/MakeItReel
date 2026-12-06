#!/usr/bin/env python3
"""Executable QA gate for a ``choice-cut`` short.

The script evaluates every machine-checkable contract in
``references/QA.md`` / ``references/PACING.md`` / ``references/LOOK.md`` and
exits non-zero if any check fails.  It is importable: every check is a
``check_*`` function that returns a :class:`CheckResult` (or a list of them).

Usage
-----
    .venv/bin/python .opencode/skills/choice-cut/scripts/qa.py <video.mp4> \
        --words extra/<name>/voice/words.json \
        --manifest extra/<name>/shotManifest.json \
        [--comp door-test] [--determinism] [--stills-dir work/<name>/qa]

Exit codes
----------
0   every check passed (SKIP is allowed only when a check was not requested)
1   at least one gate line failed
2   bad input (missing/unreadable file, malformed manifest or words.json)

The script never prints raw multi-megabyte tool output: stderr tails are
truncated to ``STDERR_TAIL`` characters.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image

# ---------------------------------------------------------------------------
# Thresholds and other contract constants.  Change a number here, never in a
# check body; the report prints the constant itself.
# ---------------------------------------------------------------------------
FPS = 30.0
FPS_MIN = 29.97
FPS_MAX = 30.03

WIDTH = 1080
HEIGHT = 1920

DURATION_MIN = 30.0
DURATION_MAX = 60.0

VIDEO_CODEC = "h264"
PIXEL_FORMAT = "yuv420p"
AUDIO_CODEC = "aac"
SAMPLE_RATE = 48000

LUFS_TARGET = -14.0
LUFS_TOLERANCE = 0.5
TRUE_PEAK_MAX = -1.5  # dBTP

# Speech pacing: words per spoken second (beat time), not wall-clock windows.
WORD_RATE_MIN = 2.4
WORD_RATE_MAX = 3.4

# Silence budget: authored hesitation + unplanned inter-beat gaps.
SILENCE_SHARE_MAX = 0.18
UNPLANNED_GAP_MAX = 0.35

MAX_LINE_WORDS = 7
FIRST_WORD_MAX = 1.5

CAPTION_MAX_CHARS = 14
CAPTION_MAX_WORDS = 2
CAPTION_MIN_FRAMES = 2

PHASE_MAX = 2.05  # seconds
E_HOLD = 0.20     # seconds added to the outcome beat for phase E

DECISION_MIN = 4
DECISION_MAX = 7
SILENCE_MIN = 0.55
SILENCE_MAX = 0.65
COMMIT_TOLERANCE_FRAMES = 1

SILENCE_RMS_MAX_DB = -40.0
SILENCE_PEAK_MAX_DB = -30.0
SILENCE_EDGE_TOLERANCE = 1.0 / FPS  # one frame at each edge

CUT_TOLERANCE_FRAMES = 1

GROUND_RGB = (0x0E, 0x0E, 0x10)
GROUND_TOLERANCE = 10          # per-channel distance that still counts as ground
EDGE_IGNORE_PX = 2             # ignore the outer two pixels of every frame
CONTENT_X_MIN = 0
CONTENT_X_MAX = WIDTH
CONTENT_Y_MIN = 220
CONTENT_Y_MAX = 1500

HUD_BAND = (260, 340)          # y0, y1 (exclusive)
CAPTION_BAND = (1180, 1420)    # y0, y1 (exclusive)

SAMPLE_STEP_SECONDS = 0.5

DET_TIMEOUT_SECONDS = 300
STDERR_TAIL = 600

REPO_ROOT = Path(__file__).resolve().parents[4]


# ---------------------------------------------------------------------------
# Result objects and small helpers
# ---------------------------------------------------------------------------
@dataclass
class CheckResult:
    num: int | str
    name: str
    status: str  # "PASS", "FAIL" or "SKIP"
    measured: str
    threshold: str
    detail: str = ""

    @property
    def passed(self) -> bool:
        return self.status in ("PASS", "SKIP")


@dataclass
class FrameSet:
    """Frames extracted once and reused by checks 11 and 12."""

    frames: dict[int, Path] = field(default_factory=dict)
    total_frames: int = 0
    error: str = ""


def _tail(text: str, limit: int = STDERR_TAIL) -> str:
    text = (text or "").replace("\r", " ").replace("\n", " ").strip()
    return text[-limit:]


def _run(cmd: list[str], *, timeout: float | None = None,
         cwd: Path | None = None, env: dict | None = None,
         text: bool = True) -> subprocess.CompletedProcess:
    """Run a command, capture both streams, and never let it print MBs."""
    return subprocess.run(
        cmd,
        capture_output=True,
        text=text,
        timeout=timeout,
        cwd=str(cwd) if cwd else None,
        env=env,
        check=False,
    )


def _json_block(text: str, marker: str) -> dict:
    """Extract the last flat JSON object that contains ``marker``."""
    idx = text.rfind(marker)
    if idx < 0:
        raise ValueError(f"no {marker!r} in tool output")
    start = text.rfind("{", 0, idx)
    if start < 0:
        raise ValueError(f"no JSON object before {marker!r}")
    depth = 0
    for i in range(start, len(text)):
        ch = text[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return json.loads(text[start:i + 1])
    raise ValueError(f"unterminated JSON object containing {marker!r}")


def _parse_rate(value: object) -> float:
    try:
        raw = str(value)
        if "/" in raw:
            num, den = raw.split("/", 1)
            den_f = float(den)
            return float(num) / den_f if den_f else 0.0
        return float(raw)
    except (TypeError, ValueError, ZeroDivisionError):
        return 0.0


def probe_media(video: Path) -> dict:
    cmd = [
        "ffprobe", "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", str(video),
    ]
    cp = _run(cmd, timeout=60)
    if cp.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {_tail(cp.stderr)}")
    return json.loads(cp.stdout)


def _stream(probe: dict, kind: str) -> dict | None:
    for stream in probe.get("streams", []):
        if stream.get("codec_type") == kind:
            return stream
    return None


def video_total_frames(probe: dict) -> int:
    video = _stream(probe, "video") or {}
    raw = video.get("nb_frames")
    if raw not in (None, "N/A", ""):
        try:
            return int(raw)
        except (TypeError, ValueError):
            pass
    duration = _format_duration(probe)
    return int(round(duration * FPS))


def _format_duration(probe: dict) -> float:
    fmt = probe.get("format", {}) or {}
    raw = fmt.get("duration")
    if raw in (None, "N/A", ""):
        video = _stream(probe, "video") or {}
        raw = video.get("duration")
    try:
        return float(raw)
    except (TypeError, ValueError):
        return 0.0


def _fmt_float(value: float, digits: int = 3) -> str:
    return f"{value:.{digits}f}"


# ---------------------------------------------------------------------------
# Check 1 - container and stream specs
# ---------------------------------------------------------------------------
def check_container(probe: dict) -> CheckResult:
    video = _stream(probe, "video") or {}
    audio = _stream(probe, "audio") or {}
    duration = _format_duration(probe)
    fps = _parse_rate(video.get("avg_frame_rate")) or _parse_rate(
        video.get("r_frame_rate"))
    width = int(video.get("width") or 0)
    height = int(video.get("height") or 0)
    vcodec = str(video.get("codec_name") or "")
    pix_fmt = str(video.get("pix_fmt") or "")
    acodec = str(audio.get("codec_name") or "")
    sample_rate = int(audio.get("sample_rate") or 0)

    failures = []
    if vcodec != VIDEO_CODEC:
        failures.append(f"video codec {vcodec!r}")
    if pix_fmt != PIXEL_FORMAT:
        failures.append(f"pixel format {pix_fmt!r}")
    if width != WIDTH or height != HEIGHT:
        failures.append(f"resolution {width}x{height}")
    if not (FPS_MIN <= fps <= FPS_MAX):
        failures.append(f"fps {fps:.3f}")
    if not (DURATION_MIN <= duration <= DURATION_MAX):
        failures.append(f"duration {duration:.3f}s")
    if acodec != AUDIO_CODEC:
        failures.append(f"audio codec {acodec!r}")
    if sample_rate != SAMPLE_RATE:
        failures.append(f"sample rate {sample_rate}")

    measured = (
        f"{vcodec}/{pix_fmt} {width}x{height} {fps:.3f}fps "
        f"{duration:.3f}s | {acodec} {sample_rate}Hz"
    )
    threshold = (f"{VIDEO_CODEC}/{PIXEL_FORMAT} {WIDTH}x{HEIGHT} "
                 f"{FPS_MIN}-{FPS_MAX}fps {DURATION_MIN:g}-{DURATION_MAX:g}s | "
                 f"{AUDIO_CODEC} {SAMPLE_RATE}Hz")
    if failures:
        return CheckResult(1, "Container & stream specs", "FAIL", measured,
                           threshold, "; ".join(failures))
    return CheckResult(1, "Container & stream specs", "PASS", measured,
                       threshold)


# ---------------------------------------------------------------------------
# Check 2 - +faststart (moov before mdat)
# ---------------------------------------------------------------------------
def top_level_atoms(path: Path) -> list[tuple[str, int, int]]:
    """Return the top-level ISO-BMFF boxes as ``(type, offset, size)``."""
    file_size = path.stat().st_size
    atoms: list[tuple[str, int, int]] = []
    with path.open("rb") as handle:
        pos = 0
        while pos + 8 <= file_size:
            handle.seek(pos)
            header = handle.read(8)
            if len(header) < 8:
                break
            box_size = int.from_bytes(header[:4], "big")
            box_type = header[4:8].decode("latin-1", errors="replace")
            header_size = 8
            if box_size == 1:
                extended = handle.read(8)
                if len(extended) < 8:
                    break
                box_size = int.from_bytes(extended, "big")
                header_size = 16
            elif box_size == 0:
                box_size = file_size - pos
            if box_size < header_size:
                break
            atoms.append((box_type, pos, box_size))
            pos += box_size
    return atoms


def check_faststart(video: Path) -> CheckResult:
    threshold = "moov atom before mdat atom"
    try:
        atoms = top_level_atoms(video)
    except OSError as exc:
        return CheckResult(2, "Faststart atom order", "FAIL", f"error: {exc}",
                           threshold)
    types = [atom[0] for atom in atoms]
    try:
        moov = types.index("moov")
        mdat = types.index("mdat")
    except ValueError:
        return CheckResult(
            2, "Faststart atom order", "FAIL",
            "atoms: " + ",".join(types[:8]),
            threshold, "moov and/or mdat missing",
        )
    measured = f"atoms: {','.join(types[:8])} (moov@{moov}, mdat@{mdat})"
    if moov < mdat:
        return CheckResult(2, "Faststart atom order", "PASS", measured,
                           threshold)
    return CheckResult(2, "Faststart atom order", "FAIL", measured, threshold,
                       "moov follows mdat; remux with -movflags +faststart")


# ---------------------------------------------------------------------------
# Check 3 - loudness
# ---------------------------------------------------------------------------
def measure_loudness(video: Path) -> tuple[float, float]:
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-i", str(video),
        "-af", (f"loudnorm=I={LUFS_TARGET:g}:TP={TRUE_PEAK_MAX:g}:"
                f"LRA=11:print_format=json"),
        "-f", "null", "-",
    ]
    cp = _run(cmd, timeout=180)
    if cp.returncode != 0:
        raise RuntimeError(f"ffmpeg loudnorm failed: {_tail(cp.stderr)}")
    data = _json_block(cp.stderr, "input_i")
    return float(data["input_i"]), float(data["input_tp"])


def check_loudness(video: Path) -> CheckResult:
    threshold = (f"integrated {LUFS_TARGET:g} ±{LUFS_TOLERANCE:g} LUFS; "
                 f"true peak ≤ {TRUE_PEAK_MAX:g} dBTP")
    try:
        integrated, true_peak = measure_loudness(video)
    except Exception as exc:  # noqa: BLE001 - report, never traceback
        return CheckResult(3, "Loudness", "FAIL", f"error: {_tail(str(exc))}",
                           threshold)
    measured = f"I={integrated:.2f} LUFS, TP={true_peak:.2f} dBTP"
    failures = []
    if abs(integrated - LUFS_TARGET) > LUFS_TOLERANCE:
        failures.append(f"integrated off by {integrated - LUFS_TARGET:+.2f} LU")
    if true_peak > TRUE_PEAK_MAX:
        failures.append(f"true peak {true_peak:.2f} > {TRUE_PEAK_MAX:g}")
    status = "FAIL" if failures else "PASS"
    return CheckResult(3, "Loudness", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 4 - pacing: speech rate over spoken time + silence share
# ---------------------------------------------------------------------------
def _word_count_for_beat(beat: dict, words_by_line: dict[int, list[dict]]) -> int:
    beat_words = beat.get("words")
    if isinstance(beat_words, list) and beat_words:
        return len(beat_words)
    try:
        line = int(beat.get("i", -1))
    except (TypeError, ValueError):
        return 0
    return len(words_by_line.get(line, []))


def check_speech_rate(manifest: dict, words: list[dict]) -> CheckResult:
    """4a: words per *spoken* second, not per wall-clock second.

    The 0.60 s hesitation is authored silence; dividing by wall time would
    punish the style's core device.  The denominator is the sum of beat spans
    that carry words.
    """
    threshold = (f"overall {WORD_RATE_MIN:g}-{WORD_RATE_MAX:g} words/s over "
                 f"spoken beat time; per-beat max ≤ {WORD_RATE_MAX:g} words/s")
    beats = manifest.get("beats") or []
    if not words:
        return CheckResult("4a", "Word pacing", "FAIL", "no words", threshold)
    if not beats:
        return CheckResult("4a", "Word pacing", "FAIL", "no beats", threshold)

    words_by_line: dict[int, list[dict]] = {}
    for word in words:
        try:
            line = int(word.get("line", 0))
        except (TypeError, ValueError):
            line = 0
        words_by_line.setdefault(line, []).append(word)

    spoken_time = 0.0
    per_beat: list[tuple[str, int, float]] = []
    for beat in beats:
        try:
            start = float(beat["s"])
            end = float(beat["e"])
        except (KeyError, TypeError, ValueError):
            continue
        count = _word_count_for_beat(beat, words_by_line)
        if count <= 0:
            continue
        duration = end - start
        beat_id = str(beat.get("id", "?"))
        if duration <= 0:
            per_beat.append((beat_id, count, float("inf")))
            continue
        spoken_time += duration
        per_beat.append((beat_id, count, count / duration))

    if spoken_time <= 0 or not per_beat:
        return CheckResult("4a", "Word pacing", "FAIL",
                           "no spoken beat time", threshold)

    overall = len(words) / spoken_time
    max_beat_id, max_beat_words, max_beat_rate = max(
        per_beat, key=lambda item: item[2])
    failures = []
    if not (WORD_RATE_MIN - 1e-9 <= overall <= WORD_RATE_MAX + 1e-9):
        failures.append(f"overall {overall:.2f} words/s")
    fast = [item for item in per_beat
            if item[2] > WORD_RATE_MAX + 1e-9]
    if fast:
        failures.append(
            "hyper-fast beat " + ", ".join(
                f"{bid}={rate:.2f} w/s ({count} words)"
                for bid, count, rate in fast[:4]
            )
        )

    measured = (f"{len(words)} words / {spoken_time:.3f}s spoken = "
                f"{overall:.2f} words/s; fastest beat {max_beat_rate:.2f} "
                f"words/s ({max_beat_id}, {max_beat_words} words)")
    status = "FAIL" if failures else "PASS"
    return CheckResult("4a", "Word pacing", status, measured, threshold,
                       "; ".join(failures))


def check_silence_share(manifest: dict) -> CheckResult:
    """4b: authored hesitation + unplanned gaps must stay bounded."""
    threshold = (f"planned silence + unplanned gaps ≤ "
                 f"{SILENCE_SHARE_MAX:.0%} of duration; no unplanned gap > "
                 f"{UNPLANNED_GAP_MAX:g}s")
    try:
        duration = float(manifest.get("duration") or 0.0)
    except (TypeError, ValueError):
        duration = 0.0
    if duration <= 0:
        return CheckResult("4b", "Silence share", "FAIL",
                           "no manifest duration", threshold)

    decisions = manifest.get("decisions") or []
    planned: list[tuple[float, float]] = []
    planned_sum = 0.0
    for decision in decisions:
        silence = decision.get("silence") or {}
        try:
            sil_s = float(silence["s"])
            sil_e = float(silence["e"])
        except (KeyError, TypeError, ValueError):
            continue
        if sil_e > sil_s:
            planned.append((sil_s, sil_e))
            planned_sum += sil_e - sil_s

    beats = sorted(
        (b for b in (manifest.get("beats") or []) if "s" in b and "e" in b),
        key=lambda b: float(b["s"]),
    )
    gaps: list[tuple[str, str, float, bool]] = []
    for previous, following in zip(beats, beats[1:]):
        try:
            gap_start = float(previous["e"])
            gap_end = float(following["s"])
        except (KeyError, TypeError, ValueError):
            continue
        gap = gap_end - gap_start
        if gap <= 1e-9:
            continue
        is_planned = any(
            abs(gap_start - sil_s) <= SILENCE_EDGE_TOLERANCE + 1e-9
            and abs(gap_end - sil_e) <= SILENCE_EDGE_TOLERANCE + 1e-9
            for sil_s, sil_e in planned
        )
        gaps.append((
            str(previous.get("id", "?")),
            str(following.get("id", "?")),
            gap,
            is_planned,
        ))

    unplanned_sum = sum(gap for _, _, gap, is_planned in gaps
                        if not is_planned)
    unplanned = [(a, b, gap) for a, b, gap, is_planned in gaps
                 if not is_planned]
    max_unplanned = max((gap for _, _, gap in unplanned), default=0.0)
    share = (planned_sum + unplanned_sum) / duration

    failures = []
    if share > SILENCE_SHARE_MAX + 1e-9:
        failures.append(f"silence share {share:.1%}")
    if max_unplanned > UNPLANNED_GAP_MAX + 1e-9:
        failures.append(
            f"unplanned gap {max_unplanned:.3f}s between " + ", ".join(
                f"{a}->{b}" for a, b, gap in unplanned
                if gap == max_unplanned
            )
        )

    measured = (f"{planned_sum:.2f}s planned + {unplanned_sum:.2f}s gaps / "
                f"{duration:.2f}s = {share:.1%}; max unplanned gap "
                f"{max_unplanned:.3f}s")
    status = "FAIL" if failures else "PASS"
    return CheckResult("4b", "Silence share", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 5 - narration lines and first word
# ---------------------------------------------------------------------------
def check_lines_and_first_word(words: list[dict]) -> CheckResult:
    threshold = (f"≤{MAX_LINE_WORDS} words per line; first word ≤ "
                 f"{FIRST_WORD_MAX:g}s")
    if not words:
        return CheckResult(5, "Narration lines & first word", "FAIL",
                           "no words", threshold)
    grouped: dict[int, list[dict]] = {}
    for w in words:
        grouped.setdefault(int(w.get("line", 0)), []).append(w)
    counts = {line: len(items) for line, items in grouped.items()}
    worst_line = max(counts, key=counts.get)
    worst_count = counts[worst_line]
    first = min(float(w["s"]) for w in words)
    measured = (f"longest line {worst_count} words (line {worst_line}); "
                f"first word {first:.3f}s")
    failures = []
    if worst_count > MAX_LINE_WORDS:
        failures.append(f"line {worst_line} has {worst_count} words")
    if first > FIRST_WORD_MAX:
        failures.append(f"first word at {first:.3f}s")
    status = "FAIL" if failures else "PASS"
    return CheckResult(5, "Narration lines & first word", status, measured,
                       threshold, "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 6 - caption chunker
# ---------------------------------------------------------------------------
def _sentence_end(word: str) -> bool:
    stripped = word.strip()
    return bool(stripped) and stripped[-1] in ".?!"


def chunk_words(words: list[dict]) -> list[dict]:
    """Authoring-time caption chunker used by the gate.

    Break when the chunk already holds ``CAPTION_MAX_WORDS`` words, when adding
    the next word exceeds ``CAPTION_MAX_CHARS``, when the previous word ends a
    sentence, or when the spoken line changes.  The chunk span is
    ``[first word start, last word end]``.
    """
    chunks: list[list[dict]] = []
    current: list[dict] = []

    def flush() -> None:
        nonlocal current
        if current:
            chunks.append(current)
            current = []

    for word in words:
        if current:
            previous = current[-1]
            candidate = " ".join(str(w["w"]) for w in current + [word])
            if (len(current) >= CAPTION_MAX_WORDS
                    or len(candidate) > CAPTION_MAX_CHARS
                    or int(previous.get("line", 0)) != int(word.get("line", 0))
                    or _sentence_end(str(previous["w"]))):
                flush()
        current.append(word)
    flush()
    return [
        {
            "words": group,
            "text": " ".join(str(w["w"]) for w in group),
            "s": float(group[0]["s"]),
            "e": float(group[-1]["e"]),
            "line": int(group[0].get("line", 0)),
        }
        for group in chunks
    ]


def check_captions(chunks: list[dict]) -> CheckResult:
    threshold = (f"≤{CAPTION_MAX_CHARS} chars and ≥{CAPTION_MIN_FRAMES} "
                 f"frames per chunk")
    if not chunks:
        return CheckResult(6, "Caption chunks", "FAIL", "no chunks", threshold)
    too_long = [c for c in chunks if len(c["text"]) > CAPTION_MAX_CHARS]
    too_short = [
        c for c in chunks
        if (c["e"] - c["s"]) * FPS < CAPTION_MIN_FRAMES - 1e-6
    ]
    max_chars = max(len(c["text"]) for c in chunks)
    min_frames = min((c["e"] - c["s"]) * FPS for c in chunks)
    measured = (f"{len(chunks)} chunks, max {max_chars} chars, "
                f"min {min_frames:.1f} frames")
    failures = []
    for c in too_long[:4]:
        failures.append(f"'{c['text']}' = {len(c['text'])} chars")
    for c in too_short[:4]:
        frames = (c["e"] - c["s"]) * FPS
        failures.append(f"'{c['text']}' = {frames:.1f} frames")
    status = "FAIL" if failures else "PASS"
    return CheckResult(6, "Caption chunks", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 7 - phase length
# ---------------------------------------------------------------------------
def _phase_durations(manifest: dict) -> list[tuple[str, str, float]]:
    beats = manifest.get("beats", []) or []
    by_id = {str(b.get("id")): b for b in beats}
    decisions = manifest.get("decisions", []) or []
    durations: list[tuple[str, str, float]] = []

    endcard_starts = [
        float(b["s"]) for b in beats
        if b.get("kind") == "endcard" and b.get("s") is not None
    ]
    fallback_end = float(manifest.get("duration") or 0.0)

    for pos, decision in enumerate(decisions):
        did = str(decision.get("id", f"#{pos}"))
        question = by_id.get(str(decision.get("question")))
        if question is None:
            continue
        window = by_id.get(str(decision.get("window")))
        outcome = by_id.get(str(decision.get("outcome")))
        if outcome is None:
            continue
        silence = decision.get("silence") or {}
        try:
            sil_s = float(silence["s"])
            sil_e = float(silence["e"])
        except (KeyError, TypeError, ValueError):
            continue

        q_s, q_e = float(question["s"]), float(question["e"])
        durations.append((did, "A", q_e - q_s))

        if window is not None:
            # Two readings of the documented rule are checked: the gap from
            # question end to window start, and the window beat itself.
            durations.append((did, "B-gap", float(window["s"]) - q_e))
            durations.append((did, "B-window",
                              float(window["e"]) - float(window["s"])))
        else:
            durations.append((did, "B", sil_s - q_e))

        durations.append((did, "C", sil_e - sil_s))
        durations.append((did, "D", E_HOLD))
        durations.append((did, "E", float(outcome["e"]) + E_HOLD
                          - float(outcome["s"])))

        if pos + 1 < len(decisions):
            nxt = by_id.get(str(decisions[pos + 1].get("question")))
            next_start = float(nxt["s"]) if nxt is not None else fallback_end
        else:
            later = [s for s in endcard_starts if s >= float(outcome["e"])]
            next_start = min(later) if later else fallback_end
        durations.append((did, "F", next_start - float(outcome["e"])))
    return durations


def check_phases(manifest: dict) -> CheckResult:
    threshold = f"no phase > {PHASE_MAX:g}s"
    durations = _phase_durations(manifest)
    if not durations:
        return CheckResult(7, "Phase length", "FAIL",
                           "no decision phases derivable", threshold)
    worst = max(durations, key=lambda item: item[2])
    over = [item for item in durations if item[2] > PHASE_MAX + 1e-9]
    measured = f"max {worst[2]:.3f}s ({worst[0]} {worst[1]}), " \
               f"{len(durations)} phase spans"
    detail = "; ".join(f"{d} {p}={v:.3f}s" for d, p, v in over[:6])
    status = "FAIL" if over else "PASS"
    return CheckResult(7, "Phase length", status, measured, threshold, detail)


# ---------------------------------------------------------------------------
# Check 8 - decisions, hesitation, commit frame
# ---------------------------------------------------------------------------
def check_decisions(manifest: dict) -> CheckResult:
    threshold = (f"{DECISION_MIN}-{DECISION_MAX} decisions; silence "
                 f"{SILENCE_MIN:g}-{SILENCE_MAX:g}s; commitFrame = "
                 f"round(silence.e*30) ±{COMMIT_TOLERANCE_FRAMES}")
    decisions = manifest.get("decisions", []) or []
    failures = []
    if not (DECISION_MIN <= len(decisions) <= DECISION_MAX):
        failures.append(f"decision count {len(decisions)}")
    silences = []
    commit_deltas = []
    for pos, decision in enumerate(decisions):
        did = str(decision.get("id", f"#{pos}"))
        silence = decision.get("silence")
        if not isinstance(silence, dict):
            failures.append(f"{did}: no silence")
            continue
        try:
            sil_s = float(silence["s"])
            sil_e = float(silence["e"])
        except (KeyError, TypeError, ValueError):
            failures.append(f"{did}: malformed silence")
            continue
        length = sil_e - sil_s
        silences.append(length)
        if not (SILENCE_MIN <= length <= SILENCE_MAX):
            failures.append(f"{did}: silence {length:.3f}s")
        expected = int(round(sil_e * FPS))
        if "commitFrame" not in decision:
            failures.append(f"{did}: no commitFrame")
            continue
        try:
            actual = int(decision["commitFrame"])
        except (TypeError, ValueError):
            failures.append(f"{did}: malformed commitFrame")
            continue
        delta = actual - expected
        commit_deltas.append(abs(delta))
        if abs(delta) > COMMIT_TOLERANCE_FRAMES:
            failures.append(f"{did}: commitFrame {actual} vs {expected}")

    if silences:
        measured = (f"{len(decisions)} decisions, silence "
                    f"{min(silences):.3f}-{max(silences):.3f}s, "
                    f"max commit delta {max(commit_deltas, default=0)} frames")
    else:
        measured = f"{len(decisions)} decisions, no usable silence"
    status = "FAIL" if failures else "PASS"
    return CheckResult(8, "Decisions & hesitation", status, measured,
                       threshold, "; ".join(failures[:6]))


# ---------------------------------------------------------------------------
# Check 9 - real silence in the decoded audio
# ---------------------------------------------------------------------------
def decode_audio_mono(video: Path, sample_rate: int = SAMPLE_RATE) -> np.ndarray:
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(video),
        "-vn", "-ac", "1", "-ar", str(sample_rate), "-f", "f32le", "pipe:1",
    ]
    cp = _run(cmd, timeout=300, text=False)
    if cp.returncode != 0:
        stderr = cp.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"ffmpeg audio decode failed: {_tail(stderr)}")
    return np.frombuffer(cp.stdout, dtype="<f4").astype(np.float32)


def _db(value: float) -> float:
    return 20.0 * math.log10(max(value, 1e-12))


def check_real_silence(video: Path, manifest: dict) -> CheckResult:
    threshold = (f"RMS < {SILENCE_RMS_MAX_DB:g} dBFS and peak < "
                 f"{SILENCE_PEAK_MAX_DB:g} dBFS in each silence, "
                 f"±{SILENCE_EDGE_TOLERANCE:.3f}s edges")
    try:
        audio = decode_audio_mono(video)
    except Exception as exc:  # noqa: BLE001
        return CheckResult(9, "Real silence in audio", "FAIL",
                           f"error: {_tail(str(exc))}", threshold)
    if audio.size == 0:
        return CheckResult(9, "Real silence in audio", "FAIL",
                           "decoded audio is empty", threshold)

    decisions = manifest.get("decisions", []) or []
    if not decisions:
        return CheckResult(9, "Real silence in audio", "FAIL",
                           "no decisions", threshold)

    failures = []
    rms_values = []
    peak_values = []
    for pos, decision in enumerate(decisions):
        did = str(decision.get("id", f"#{pos}"))
        silence = decision.get("silence") or {}
        try:
            sil_s = float(silence["s"]) + SILENCE_EDGE_TOLERANCE
            sil_e = float(silence["e"]) - SILENCE_EDGE_TOLERANCE
        except (KeyError, TypeError, ValueError):
            failures.append(f"{did}: malformed silence")
            continue
        i0 = int(round(sil_s * SAMPLE_RATE))
        i1 = int(round(sil_e * SAMPLE_RATE))
        i0 = max(0, min(i0, audio.size))
        i1 = max(0, min(i1, audio.size))
        window = audio[i0:i1]
        if window.size < max(1, int(0.1 * SAMPLE_RATE)):
            failures.append(f"{did}: silence window outside audio")
            continue
        rms_db = _db(float(np.sqrt(np.mean(np.square(window)))))
        peak_db = _db(float(np.max(np.abs(window))))
        rms_values.append(rms_db)
        peak_values.append(peak_db)
        if rms_db >= SILENCE_RMS_MAX_DB:
            failures.append(f"{did}: RMS {rms_db:.1f} dBFS")
        if peak_db >= SILENCE_PEAK_MAX_DB:
            failures.append(f"{did}: peak {peak_db:.1f} dBFS")

    if rms_values:
        measured = (f"worst RMS {max(rms_values):.1f} dBFS, worst peak "
                    f"{max(peak_values):.1f} dBFS across {len(rms_values)} "
                    f"silences")
    else:
        measured = "no measurable silence window"
    status = "FAIL" if failures else "PASS"
    return CheckResult(9, "Real silence in audio", status, measured,
                       threshold, "; ".join(failures[:6]))


# ---------------------------------------------------------------------------
# Check 10 - cut alignment
# ---------------------------------------------------------------------------
def check_cut_alignment(manifest: dict, words: list[dict]) -> CheckResult:
    threshold = (f"commitFrame and beat start within ±"
                 f"{CUT_TOLERANCE_FRAMES} frame of a word onset")
    if not words:
        return CheckResult(10, "Cut alignment", "FAIL", "no words", threshold)
    onsets = np.array([float(w["s"]) for w in words], dtype=np.float64)
    by_line: dict[int, list[float]] = {}
    for w in words:
        by_line.setdefault(int(w.get("line", 0)), []).append(float(w["s"]))

    failures = []
    deviations = []

    for pos, decision in enumerate(manifest.get("decisions", []) or []):
        did = str(decision.get("id", f"#{pos}"))
        if "commitFrame" not in decision:
            failures.append(f"{did}: no commitFrame")
            continue
        frame = float(decision["commitFrame"])
        deviation = float(np.min(np.abs(onsets * FPS - frame)))
        deviations.append(deviation)
        if deviation > CUT_TOLERANCE_FRAMES + 1e-6:
            failures.append(f"{did}: commit {frame:.0f} is "
                            f"{deviation:.2f} frames off")

    for beat in manifest.get("beats", []) or []:
        bid = str(beat.get("id"))
        line = int(beat.get("i", -1))
        line_words = by_line.get(line)
        if line_words:
            first_onset = min(line_words)
        elif beat.get("words"):
            try:
                first_onset = float(beat["words"][0][0])
            except (TypeError, ValueError, IndexError):
                continue
        else:
            continue
        beat_frame = float(beat.get("s", 0.0)) * FPS
        deviation = abs(beat_frame - first_onset * FPS)
        deviations.append(deviation)
        if deviation > CUT_TOLERANCE_FRAMES + 1e-6:
            failures.append(f"{bid}: beat start {beat_frame:.1f} is "
                            f"{deviation:.2f} frames off")

    measured = (f"max deviation {max(deviations, default=0.0):.2f} frames "
                f"({len(deviations)} anchors)")
    status = "FAIL" if failures else "PASS"
    return CheckResult(10, "Cut alignment", status, measured, threshold,
                       "; ".join(failures[:6]))


# ---------------------------------------------------------------------------
# Frames: extract once, reuse for checks 11 and 12
# ---------------------------------------------------------------------------
def _frame_numbers_for_qa(manifest: dict, chunks: list[dict],
                          total_frames: int) -> list[int]:
    numbers = set(range(0, max(total_frames, 1),
                        max(1, int(round(FPS * SAMPLE_STEP_SECONDS)))))
    for chunk in chunks:
        midpoint = int(round((chunk["s"] + chunk["e"]) * 0.5 * FPS))
        if 0 <= midpoint < total_frames:
            numbers.add(midpoint)
    return sorted(n for n in numbers if 0 <= n < total_frames)


def build_frame_set(video: Path, stills_dir: Path, manifest: dict,
                    chunks: list[dict], total_frames: int) -> FrameSet:
    if total_frames <= 0:
        return FrameSet(total_frames=0, error="unknown frame count")
    numbers = _frame_numbers_for_qa(manifest, chunks, total_frames)
    if not numbers:
        return FrameSet(total_frames=total_frames, error="no frames selected")

    out_dir = stills_dir / "frames"
    if out_dir.exists():
        for old in out_dir.glob("frame_*.png"):
            try:
                old.unlink()
            except OSError:
                pass
        for old in out_dir.glob("batch_*.png"):
            try:
                old.unlink()
            except OSError:
                pass
    out_dir.mkdir(parents=True, exist_ok=True)

    # A single select expression with hundreds of `eq(n,...)` terms makes the
    # filter graph allocate a term per frame on some ffmpeg builds.  Batch the
    # selection instead: same frames, bounded graph size.
    frames: dict[int, Path] = {}
    batch_size = 20
    for batch_index in range(0, len(numbers), batch_size):
        batch = numbers[batch_index:batch_index + batch_size]
        select = "+".join(f"eq(n\\,{n})" for n in batch)
        pattern = out_dir / f"batch_{batch_index:04d}_%03d.png"
        cmd = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(video),
            "-vf", f"select={select}",
            "-fps_mode", "passthrough",
            "-frames:v", str(len(batch)),
            str(pattern),
        ]
        cp = _run(cmd, timeout=600)
        if cp.returncode != 0:
            return FrameSet(
                total_frames=total_frames,
                error=f"ffmpeg frame extraction failed: {_tail(cp.stderr)}",
            )
        produced = sorted(out_dir.glob(f"batch_{batch_index:04d}_*.png"))
        if len(produced) != len(batch):
            return FrameSet(
                total_frames=total_frames,
                error=(f"ffmpeg produced {len(produced)} frames for "
                       f"{len(batch)} selected"),
            )
        for path, frame_no in zip(produced, batch):
            frames[frame_no] = path

    if not frames:
        return FrameSet(total_frames=total_frames,
                        error="ffmpeg produced no frames")
    return FrameSet(frames=frames, total_frames=total_frames)


def _load_rgb(path: Path) -> np.ndarray:
    with Image.open(path) as image:
        return np.asarray(image.convert("RGB"), dtype=np.int16)


def _ink_mask(array: np.ndarray, y0: int, y1: int,
              x0: int = 0, x1: int | None = None) -> np.ndarray:
    if x1 is None:
        x1 = array.shape[1]
    crop = array[y0:y1, x0:x1]
    ground = np.array(GROUND_RGB, dtype=np.int16)
    return np.max(np.abs(crop - ground), axis=2) > GROUND_TOLERANCE


def _bbox(mask: np.ndarray, y_offset: int, x_offset: int
          ) -> tuple[int, int, int, int] | None:
    rows = np.where(mask.any(axis=1))[0]
    cols = np.where(mask.any(axis=0))[0]
    if rows.size == 0 or cols.size == 0:
        return None
    return (int(rows[0]) + y_offset, int(rows[-1]) + y_offset + 1,
            int(cols[0]) + x_offset, int(cols[-1]) + x_offset + 1)


# ---------------------------------------------------------------------------
# Check 11 - content bbox
# ---------------------------------------------------------------------------
def check_content_bbox(frame_set: FrameSet) -> CheckResult:
    threshold = (f"content bbox inside y {CONTENT_Y_MIN}-{CONTENT_Y_MAX}, "
                 f"x {CONTENT_X_MIN}-{CONTENT_X_MAX}")
    if frame_set.error:
        return CheckResult(11, "Content bbox", "FAIL",
                           f"error: {frame_set.error}", threshold)
    violations: list[tuple[int, tuple[int, int, int, int]]] = []
    checked = 0
    for frame_no, path in sorted(frame_set.frames.items()):
        try:
            array = _load_rgb(path)
        except Exception:  # noqa: BLE001
            continue
        checked += 1
        height, width = array.shape[:2]
        edge = EDGE_IGNORE_PX
        if height <= 2 * edge or width <= 2 * edge:
            continue
        mask = _ink_mask(array, edge, height - edge, edge, width - edge)
        box = _bbox(mask, edge, edge)
        if box is None:
            continue
        y0, y1, x0, x1 = box
        if (y0 < CONTENT_Y_MIN or y1 > CONTENT_Y_MAX
                or x0 < CONTENT_X_MIN or x1 > CONTENT_X_MAX):
            violations.append((frame_no, (y0, y1, x0, x1)))

    if checked == 0:
        return CheckResult(11, "Content bbox", "FAIL",
                           "no frames readable", threshold)
    if not violations:
        measured = f"{checked} frames sampled, no violation"
        return CheckResult(11, "Content bbox", "PASS", measured, threshold)

    def severity(item):
        frame_no, (y0, y1, x0, x1) = item
        return max(CONTENT_Y_MIN - y0, y1 - CONTENT_Y_MAX,
                   CONTENT_X_MIN - x0, x1 - CONTENT_X_MAX)

    worst = max(violations, key=severity)
    frame_no, box = worst
    measured = (f"{len(violations)}/{checked} frames violate; worst frame "
                f"{frame_no} bbox y{box[0]}-{box[1]} x{box[2]}-{box[3]}")
    detail = "; ".join(
        f"f{n}: y{a}-{b} x{c}-{d}"
        for n, (a, b, c, d) in sorted(violations, key=severity,
                                      reverse=True)[:5]
    )
    return CheckResult(11, "Content bbox", "FAIL", measured, threshold, detail)


# ---------------------------------------------------------------------------
# Check 12 - caption band vs HUD band
# ---------------------------------------------------------------------------
def check_caption_hud(frame_set: FrameSet, chunks: list[dict]) -> CheckResult:
    threshold = (f"caption ink present in y {CAPTION_BAND[0]}-{CAPTION_BAND[1]}; "
                 f"HUD y {HUD_BAND[0]}-{HUD_BAND[1]} disjoint")
    if frame_set.error:
        return CheckResult(12, "Caption band vs HUD band", "FAIL",
                           f"error: {frame_set.error}", threshold)
    if not chunks:
        return CheckResult(12, "Caption band vs HUD band", "FAIL",
                           "no caption chunks", threshold)

    checked = 0
    failures = []
    for chunk in chunks:
        midpoint = int(round((chunk["s"] + chunk["e"]) * 0.5 * FPS))
        path = frame_set.frames.get(midpoint)
        if path is None:
            # Frame outside the rendered range: the duration gate owns this.
            continue
        try:
            array = _load_rgb(path)
        except Exception:  # noqa: BLE001
            failures.append(f"f{midpoint}: unreadable frame")
            continue
        checked += 1
        hud_mask = _ink_mask(array, HUD_BAND[0], HUD_BAND[1])
        cap_mask = _ink_mask(array, CAPTION_BAND[0], CAPTION_BAND[1])
        hud_box = _bbox(hud_mask, HUD_BAND[0], 0)
        cap_box = _bbox(cap_mask, CAPTION_BAND[0], 0)
        if cap_box is None:
            failures.append(f"f{midpoint}: no caption ink")
            continue
        if hud_box is not None and not (
                hud_box[1] <= cap_box[0] or cap_box[1] <= hud_box[0]):
            failures.append(f"f{midpoint}: HUD/caption overlap")

    if checked == 0:
        return CheckResult(12, "Caption band vs HUD band", "FAIL",
                           "no caption frames inside the render", threshold)
    measured = f"{checked} caption frames checked, {len(failures)} failures"
    status = "FAIL" if failures else "PASS"
    return CheckResult(12, "Caption band vs HUD band", status, measured,
                       threshold, "; ".join(failures[:6]))


# ---------------------------------------------------------------------------
# Check 13 - determinism
# ---------------------------------------------------------------------------
def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def check_determinism(video: Path, manifest: dict, comp: str | None,
                      enabled: bool) -> CheckResult:
    threshold = "two stills of the same frame have identical sha256"
    if not enabled:
        return CheckResult(13, "Determinism", "SKIP",
                           "not requested (--determinism absent)", threshold)
    if not comp:
        return CheckResult(13, "Determinism", "SKIP",
                           "no --comp given", threshold)
    decisions = manifest.get("decisions", []) or []
    if not decisions or "commitFrame" not in decisions[0]:
        return CheckResult(13, "Determinism", "FAIL",
                           "no decision commitFrame to sample", threshold)
    frame = int(decisions[0]["commitFrame"])

    tmp_root = Path("/tmp/opencode")
    tmp_parent = tmp_root if tmp_root.is_dir() else None
    try:
        with tempfile.TemporaryDirectory(prefix="qa-det-", dir=tmp_parent) as tmp:
            tmp_path = Path(tmp)
            env = os.environ.copy()
            env["TEMP"] = str(tmp_path)
            env["TMP"] = str(tmp_path)
            env["REMOTION_TMP"] = str(tmp_path)
            hashes = []
            for name in ("a.png", "b.png"):
                still = tmp_path / name
                cmd = [
                    "npx", "remotion", "still", "src/index.ts", comp,
                    str(still), "--frame", str(frame), "--gl=angle-egl",
                ]
                cp = _run(cmd, timeout=DET_TIMEOUT_SECONDS, cwd=REPO_ROOT,
                          env=env, text=True)
                if cp.returncode != 0:
                    return CheckResult(
                        13, "Determinism", "FAIL",
                        f"remotion still failed for frame {frame}",
                        threshold,
                        f"exit {cp.returncode}: {_tail(cp.stderr)}",
                    )
                if not still.is_file():
                    return CheckResult(
                        13, "Determinism", "FAIL",
                        f"still missing for frame {frame}", threshold,
                        f"remotion stdout: {_tail(cp.stdout)}",
                    )
                hashes.append(_sha256(still))
            measured = (f"frame {frame}: {'MATCH' if hashes[0] == hashes[1] else 'DIFFER'} "
                        f"({hashes[0][:12]}... / {hashes[1][:12]}...)")
            if hashes[0] == hashes[1]:
                return CheckResult(13, "Determinism", "PASS", measured,
                                   threshold)
            return CheckResult(13, "Determinism", "FAIL", measured, threshold,
                               "re-render produced different pixels")
    except subprocess.TimeoutExpired:
        return CheckResult(13, "Determinism", "FAIL",
                           "remotion still timed out", threshold,
                           f"timeout {DET_TIMEOUT_SECONDS}s")
    except Exception as exc:  # noqa: BLE001 - never traceback
        return CheckResult(13, "Determinism", "FAIL",
                           f"error: {_tail(str(exc))}", threshold)


# ---------------------------------------------------------------------------
# Check 14 - manifest and words sanity
# ---------------------------------------------------------------------------
def check_manifest_sanity(manifest: dict, words: list[dict],
                          probe: dict) -> CheckResult:
    threshold = ("fps 30; totalFrames = round(duration*30) ±1; ids exist; "
                 "words monotonic & non-overlapping")
    failures = []
    fps_raw = manifest.get("fps")
    try:
        fps = float(fps_raw)
    except (TypeError, ValueError):
        fps = 0.0
    if abs(fps - FPS) > 1e-6:
        failures.append(f"fps {fps_raw!r}")

    try:
        duration = float(manifest.get("duration"))
    except (TypeError, ValueError):
        duration = 0.0
    try:
        total_frames = int(manifest.get("totalFrames"))
    except (TypeError, ValueError):
        total_frames = -1
    if total_frames < 0 or abs(total_frames - round(duration * FPS)) > 1:
        failures.append(f"totalFrames {total_frames} vs {round(duration * FPS)}")

    beats = manifest.get("beats", []) or []
    beat_ids = {str(b.get("id")) for b in beats}
    if not beats:
        failures.append("no beats")
    if len(beat_ids) != len(beats):
        failures.append("duplicate beat ids")
    for beat in beats:
        try:
            if float(beat["s"]) > float(beat["e"]) + 1e-9:
                failures.append(f"beat {beat.get('id')}: s > e")
        except (KeyError, TypeError, ValueError):
            failures.append(f"beat {beat.get('id')}: malformed span")

    decisions = manifest.get("decisions", []) or []
    for decision in decisions:
        did = str(decision.get("id"))
        for key in ("question", "window", "outcome", "bridge"):
            ref = decision.get(key)
            if ref is None and key in ("window", "bridge"):
                continue
            if ref is not None and str(ref) not in beat_ids:
                failures.append(f"{did}: {key} id {ref!r} missing")

    tally = manifest.get("tally") or []
    decision_ids = {str(d.get("id")) for d in decisions}
    for entry in tally:
        if str(entry.get("decision")) not in decision_ids:
            failures.append(f"tally references {entry.get('decision')!r}")

    previous_end = -1.0
    for pos, word in enumerate(words):
        try:
            start = float(word["s"])
            end = float(word["e"])
        except (KeyError, TypeError, ValueError):
            failures.append(f"word {pos}: malformed span")
            continue
        if start > end + 1e-9:
            failures.append(f"word {pos}: s > e")
        if start < previous_end - 1e-9:
            failures.append(f"word {pos}: overlaps previous word")
        previous_end = max(previous_end, end)
    if not words:
        failures.append("words.json is empty")

    measured = (f"{len(beats)} beats, {len(decisions)} decisions, "
                f"{len(words)} words, {total_frames} frames / {duration:.3f}s")
    status = "FAIL" if failures else "PASS"
    return CheckResult(14, "Manifest sanity", status, measured, threshold,
                       "; ".join(failures[:8]))


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Executable QA gate for a choice-cut short.",
    )
    parser.add_argument("video", type=Path, help="final muxed <video>.mp4")
    parser.add_argument("--words", type=Path, required=True,
                        help="extra/<name>/voice/words.json")
    parser.add_argument("--manifest", type=Path, required=True,
                        help="extra/<name>/shotManifest.json")
    parser.add_argument("--comp", default=None,
                        help="Remotion composition id for --determinism")
    parser.add_argument("--determinism", action="store_true",
                        help="also run the two-still frame-hash check")
    parser.add_argument("--stills-dir", type=Path, default=None,
                        help="directory for sampled QA frames "
                             "(default: <video-dir>/qa)")
    return parser.parse_args(argv)


def _print_result(result: CheckResult) -> None:
    print(f"{result.num:>2}  {result.status:<4}  {result.name:<26}  "
          f"{result.measured}")
    print(f"    {'':<26}  threshold: {result.threshold}")
    if result.detail:
        print(f"    {'':<26}  detail   : {result.detail}")


def _input_error(message: str) -> int:
    print(f"INPUT ERROR: {message}", file=sys.stderr)
    print("exit 2 (bad input)", file=sys.stderr)
    return 2


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    for label, path in (("video", args.video), ("words", args.words),
                        ("manifest", args.manifest)):
        if not path.is_file():
            return _input_error(f"{label} file not found: {path}")

    try:
        words = json.loads(args.words.read_text(encoding="utf-8"))
        manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return _input_error(f"cannot read JSON: {exc}")
    if not isinstance(words, list):
        return _input_error("words.json is not a list")
    if not isinstance(manifest, dict):
        return _input_error("shotManifest.json is not an object")

    try:
        probe = probe_media(args.video)
    except Exception as exc:  # noqa: BLE001
        return _input_error(f"ffprobe could not read {args.video}: {exc}")

    stills_dir = args.stills_dir or (args.video.parent / "qa")
    try:
        stills_dir.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        return _input_error(f"cannot create stills dir {stills_dir}: {exc}")

    results: list[CheckResult] = []
    results.append(check_container(probe))
    results.append(check_faststart(args.video))
    results.append(check_loudness(args.video))

    chunks = chunk_words(words)
    results.append(check_speech_rate(manifest, words))
    results.append(check_silence_share(manifest))
    results.append(check_lines_and_first_word(words))
    results.append(check_captions(chunks))
    results.append(check_phases(manifest))
    results.append(check_decisions(manifest))
    results.append(check_real_silence(args.video, manifest))
    results.append(check_cut_alignment(manifest, words))

    total_frames = video_total_frames(probe)
    if total_frames <= 0:
        try:
            total_frames = int(manifest.get("totalFrames") or 0)
        except (TypeError, ValueError):
            total_frames = 0
    frame_set = build_frame_set(args.video, stills_dir, manifest, chunks,
                                total_frames)
    results.append(check_content_bbox(frame_set))
    results.append(check_caption_hud(frame_set, chunks))
    results.append(check_determinism(args.video, manifest, args.comp,
                                     args.determinism))
    results.append(check_manifest_sanity(manifest, words, probe))

    print()
    print(f"{'#':>2}  {'':<4}  {'CHECK':<26}  {'MEASURED'}")
    print("-" * 110)
    for result in results:
        _print_result(result)
    print("-" * 110)

    passed = sum(1 for r in results if r.status == "PASS")
    failed = sum(1 for r in results if r.status == "FAIL")
    skipped = sum(1 for r in results if r.status == "SKIP")
    verdict = "PASS" if failed == 0 else "FAIL"
    print(f"SUMMARY: {passed} PASS, {failed} FAIL, {skipped} SKIP "
          f"(of {len(results)}) -> GATE {verdict}")
    print(f"stills: {stills_dir}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
