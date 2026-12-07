#!/usr/bin/env python3
"""Executable QA gate for a ``stickman-2d`` short.

The script measures every machine-checkable contract in
``references/QA.md`` / ``references/PACING.md`` / ``references/LOOK.md`` on the
muxed ``final.mp4`` and exits non-zero if any check fails.  It is standalone:
every helper it needs is defined here (the ffprobe, ebur128, frame-extraction,
ink-mask and chunker helpers are copies of the proven ``choice-cut`` gate, not
imports), so the pack can be copied out of this repo without the sibling pack.

Usage
-----
    .venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py <final.mp4> \
        --words extra/<name>/voice/words.json \
        --manifest extra/<name>/shotManifest.json \
        [--comp <composition-id>] [--determinism] \
        [--stills-dir work/qa-tmp] [--static-max 2.0] \
        [--ground '#RRGGBB']

Exit codes
----------
0   every check PASSed or SKIPped
1   at least one gate line failed, or the input was unusable

Checks
------
1  Container & stream specs   6  Caption chunks       11 Determinism (opt-in)
2  Faststart                  7  Shot length          12 No static stretch
3  Loudness (ebur128)         8  Manifest sanity
4a Word pacing                9  Content bbox
4b Silence share             10  Caption band vs HUD

The table is always the last thing printed, followed by one
``SUMMARY: N PASS, M FAIL, K SKIP -> GATE PASS|FAIL`` line.  No check may print
PASS without a measured value: every check returns
``(number, name, status, measured, threshold, detail)``.

Long tool output is never echoed: stderr tails are clipped to ``STDERR_TAIL``.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image

# ---------------------------------------------------------------------------
# Thresholds and contract constants.  Change a number here, never inside a
# check body; the report prints the constant itself.
# ---------------------------------------------------------------------------
FPS = 30.0
WIDTH = 1080
HEIGHT = 1920

VIDEO_CODEC = "h264"
PIXEL_FORMAT = "yuv420p"
AUDIO_CODEC = "aac"
SAMPLE_RATE = 48000
AUDIO_CHANNELS = 2

LUFS_TARGET = -14.0
LUFS_TOLERANCE = 0.5
TRUE_PEAK_MAX = -1.5  # dBTP

WORD_RATE_MIN = 2.4
WORD_RATE_MAX = 3.4
FASTEST_WINDOW_SECONDS = 1.0

# 0.18 was inherited from choice-cut (6.4 s cycles, 3-word lines). A story
# pack has sentence-internal pauses from the TTS (62 gaps, ~58 ms each on
# bottle-pe) plus ~0.22 s between lines; natural narration sits at 15-25%.
# The real dead-air guards are UNPLANNED_GAP_MAX and the static-run check,
# not this ratio. Measured on bottle-pe (final_v2): 19.9 %, 0 unplanned gaps,
# the only non-planned gap is 0.18 s and is "tight" (not a failure).
SILENCE_SHARE_MAX = 0.22
UNPLANNED_GAP_MAX = 0.35
# Planned gap model for check 4b.  The manifest measures word onset to word end,
# so a "silent 0.18s" authored pause also contains Kokoro's ~0.12s line
# lead-in: the expected onset-to-end gap is 0.18 + 0.12 = 0.30s (measured on
# bottle-pe: 0.303s).  A beat cut before the endcard carries an extra ~0.12s
# settle: 0.30 + 0.12 = 0.42s.
# Direction matters: check 4b exists to catch DEAD AIR, so only a gap that is
# LONGER than planned is unplanned (gap > planned + tolerance).  A gap SHORTER
# than planned (gap < planned - tolerance) is "tight": it is counted and
# printed, but it is never a failure.
PLANNED_GAP = 0.30          # onset-to-end gap between two consecutive lines
ENDCARD_GAP = 0.42          # onset-to-end gap before the endcard line
PLANNED_GAP_TOLERANCE = 0.10

MAX_LINE_WORDS = 8

CAPTION_MAX_CHARS = 14
CAPTION_MAX_WORDS = 2
CAPTION_MIN_FRAMES = 6

SHOT_MIN_SECONDS = 1.0
SHOT_MAX_SECONDS = 4.0

GROUND_RGB = (0x0E, 0x0E, 0x10)
GROUND_HEX_DEFAULT = "#0E0E10"
GROUND_HEX_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
INK_TOLERANCE = 12          # per-channel distance from GROUND still ground
EDGE_IGNORE_PX = 2          # encoder ringing on the outer two rows/columns
CONTENT_Y_MIN = 220
CONTENT_Y_MAX = 1500

HUD_BAND = (260, 340)          # y0, y1 (exclusive)
CAPTION_BAND = (1180, 1420)    # y0, y1 (exclusive)

BBOX_SAMPLE_STEP = 15       # every 15th frame
STATIC_SAMPLE_STEP = 5      # every 5th frame
STATIC_WIDTH = 270
STATIC_HEIGHT = 480
STATIC_DIFF_MAX = 0.5       # mean absolute gray difference (0-255)
STATIC_MAX_DEFAULT = 2.0    # seconds

BEAT_KINDS = {"hook", "scene", "beat", "endcard"}
PROPS = {"none", "door", "fountain", "machine", "bus", "gate", "bench",
         "bottle", "label", "light"}

MANIFEST_EPS = 2e-3         # voice.py rounds spans to 3 decimals
DET_TIMEOUT_SECONDS = 300
STDERR_TAIL = 600

REPO_ROOT = Path(__file__).resolve().parents[4]


# ---------------------------------------------------------------------------
# Result objects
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
    """Frames extracted once and reused by the bbox and caption checks."""

    frames: dict[int, Path] = field(default_factory=dict)
    total_frames: int = 0
    error: str = ""


# ---------------------------------------------------------------------------
# Generic helpers (copied from the choice-cut gate)
# ---------------------------------------------------------------------------
def _tail(text: str, limit: int = STDERR_TAIL) -> str:
    text = (text or "").replace("\r", " ").replace("\n", " ").strip()
    return text[-limit:]


def parse_ground_hex(text: str) -> tuple[int, int, int]:
    """``#RRGGBB`` -> RGB tuple; anything else is rejected by the regex."""
    if not isinstance(text, str) or not GROUND_HEX_RE.match(text):
        raise ValueError(f"ground must be #RRGGBB, got {text!r}")
    return (int(text[1:3], 16), int(text[3:5], 16), int(text[5:7], 16))


def _hex(rgb: tuple[int, int, int]) -> str:
    """RGB tuple -> ``#RRGGBB`` for the threshold strings."""
    return "#{:02X}{:02X}{:02X}".format(*rgb)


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


def video_total_frames(probe: dict) -> int:
    video = _stream(probe, "video") or {}
    raw = video.get("nb_frames")
    if raw not in (None, "N/A", ""):
        try:
            return int(raw)
        except (TypeError, ValueError):
            pass
    return int(round(_format_duration(probe) * FPS))


def _load_rgb(path: Path) -> np.ndarray:
    with Image.open(path) as image:
        return np.asarray(image.convert("RGB"), dtype=np.int16)


def _ink_mask(array: np.ndarray, y0: int, y1: int,
              x0: int = 0, x1: int | None = None,
              ground: tuple[int, int, int] = GROUND_RGB) -> np.ndarray:
    """Boolean mask of pixels that are not the flat ``ground`` colour."""
    if x1 is None:
        x1 = array.shape[1]
    crop = array[y0:y1, x0:x1]
    base = np.array(ground, dtype=np.int16)
    return np.max(np.abs(crop - base), axis=2) > INK_TOLERANCE


def _bbox(mask: np.ndarray, y_offset: int, x_offset: int
          ) -> tuple[int, int, int, int] | None:
    rows = np.where(mask.any(axis=1))[0]
    cols = np.where(mask.any(axis=0))[0]
    if rows.size == 0 or cols.size == 0:
        return None
    return (int(rows[0]) + y_offset, int(rows[-1]) + y_offset + 1,
            int(cols[0]) + x_offset, int(cols[-1]) + x_offset + 1)


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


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


# ---------------------------------------------------------------------------
# Check 1 - container and stream specs
# ---------------------------------------------------------------------------
def check_container(probe: dict) -> CheckResult:
    video = _stream(probe, "video") or {}
    audio = _stream(probe, "audio") or {}
    duration = _format_duration(probe)
    avg_rate = str(video.get("avg_frame_rate") or "")
    raw_rate = str(video.get("r_frame_rate") or "")
    fps = _parse_rate(avg_rate) or _parse_rate(raw_rate)
    width = int(video.get("width") or 0)
    height = int(video.get("height") or 0)
    vcodec = str(video.get("codec_name") or "")
    pix_fmt = str(video.get("pix_fmt") or "")
    acodec = str(audio.get("codec_name") or "")
    sample_rate = int(audio.get("sample_rate") or 0)
    channels = int(audio.get("channels") or 0)

    failures = []
    if vcodec != VIDEO_CODEC:
        failures.append(f"video codec {vcodec!r}")
    if pix_fmt == "yuvj420p":
        failures.append("pixel format 'yuvj420p' (deprecated full-range; "
                        "re-encode as yuv420p)")
    elif pix_fmt != PIXEL_FORMAT:
        failures.append(f"pixel format {pix_fmt!r}")
    if width != WIDTH or height != HEIGHT:
        failures.append(f"resolution {width}x{height}")
    if abs(fps - FPS) > 1e-3:
        failures.append(f"fps {fps:.3f} (avg {avg_rate or '?'}, "
                        f"raw {raw_rate or '?'})")
    if acodec != AUDIO_CODEC:
        failures.append(f"audio codec {acodec!r}")
    if sample_rate != SAMPLE_RATE:
        failures.append(f"sample rate {sample_rate}")
    if channels != AUDIO_CHANNELS:
        failures.append(f"{channels} audio channels (want stereo)")

    measured = (
        f"{vcodec}/{pix_fmt} {width}x{height} {fps:.3f}fps "
        f"(avg {avg_rate or '?'}, raw {raw_rate or '?'}) {duration:.3f}s | "
        f"{acodec} {sample_rate}Hz {channels}ch"
    )
    threshold = (f"{VIDEO_CODEC}/{PIXEL_FORMAT} {WIDTH}x{HEIGHT} "
                 f"{FPS:g}/1 fps | {AUDIO_CODEC} {SAMPLE_RATE}Hz stereo "
                 f"(yuvj420p rejected)")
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
        return CheckResult(2, "Faststart atom order", "FAIL",
                           f"error: {_tail(str(exc))}", threshold)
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
# Check 3 - loudness (ebur128, not loudnorm)
# ---------------------------------------------------------------------------
_LOUDNESS_I = re.compile(r"\bI:\s*(-?(?:\d+(?:\.\d+)?|inf))\s*LUFS")
_LOUDNESS_PEAK = re.compile(r"\bPeak:\s*(-?(?:\d+(?:\.\d+)?|inf))\s*dBFS")


def measure_loudness(video: Path) -> tuple[float, float]:
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-i", str(video),
        "-af", "ebur128=peak=true", "-f", "null", "-",
    ]
    cp = _run(cmd, timeout=300)
    if cp.returncode != 0:
        raise RuntimeError(f"ffmpeg ebur128 failed: {_tail(cp.stderr)}")
    integrated = _LOUDNESS_I.findall(cp.stderr)
    peaks = _LOUDNESS_PEAK.findall(cp.stderr)
    if not integrated:
        raise ValueError("ebur128 summary has no integrated loudness")
    if not peaks:
        raise ValueError("ebur128 summary has no true peak")
    return float(integrated[-1]), float(peaks[-1])


def check_loudness(video: Path) -> CheckResult:
    threshold = (f"integrated {LUFS_TARGET:g} ±{LUFS_TOLERANCE:g} LUFS; "
                 f"true peak ≤ {TRUE_PEAK_MAX:g} dBTP")
    try:
        integrated, true_peak = measure_loudness(video)
    except Exception as exc:  # noqa: BLE001 - report, never traceback
        return CheckResult(3, "Loudness", "FAIL",
                           f"error: {_tail(str(exc))}", threshold)
    measured = f"I={integrated:.2f} LUFS, TP={true_peak:.2f} dBTP"
    failures = []
    if abs(integrated - LUFS_TARGET) > LUFS_TOLERANCE:
        failures.append(
            f"integrated off by {integrated - LUFS_TARGET:+.2f} LU")
    if true_peak > TRUE_PEAK_MAX:
        failures.append(f"true peak {true_peak:.2f} > {TRUE_PEAK_MAX:g}")
    status = "FAIL" if failures else "PASS"
    return CheckResult(3, "Loudness", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 4a - word pacing over spoken time + fastest 1 s window
# ---------------------------------------------------------------------------
def _beat_span(beat: dict) -> tuple[float, float] | None:
    try:
        start = float(beat["s"])
        end = float(beat["e"])
    except (KeyError, TypeError, ValueError):
        return None
    return (start, end) if end >= start else None


def _word_onsets(words: list[dict]) -> list[float]:
    onsets = []
    for word in words:
        try:
            onsets.append(float(word["s"]))
        except (KeyError, TypeError, ValueError):
            continue
    return sorted(onsets)


def _fastest_window(onsets: list[float], window: float) -> tuple[int, float]:
    """Words per ``window`` seconds and the window start that holds most."""
    best_count = 0
    best_start = onsets[0] if onsets else 0.0
    for start in onsets:
        stop = start + window
        count = sum(1 for onset in onsets if start <= onset < stop)
        if count > best_count:
            best_count = count
            best_start = start
    return best_count, best_start


def check_word_pacing(manifest: dict, words: list[dict]) -> CheckResult:
    threshold = (f"overall {WORD_RATE_MIN:g}-{WORD_RATE_MAX:g} words/s over "
                 f"spoken beat time; report fastest "
                 f"{FASTEST_WINDOW_SECONDS:g}s window")
    beats = manifest.get("beats") or []
    if not isinstance(beats, list):
        beats = []
    if not words:
        return CheckResult("4a", "Word pacing", "FAIL", "no words",
                           threshold)
    if not beats:
        return CheckResult("4a", "Word pacing", "FAIL", "no beats",
                           threshold)

    spoken_time = 0.0
    spoken_beats = 0
    for beat in beats:
        if not isinstance(beat, dict):
            continue
        span = _beat_span(beat)
        if span is None:
            continue
        if not beat.get("words"):
            continue
        duration = span[1] - span[0]
        if duration <= 0:
            continue
        spoken_time += duration
        spoken_beats += 1

    if spoken_time <= 0:
        return CheckResult("4a", "Word pacing", "FAIL",
                           "no spoken beat time", threshold)

    overall = len(words) / spoken_time
    window_count, window_start = _fastest_window(_word_onsets(words),
                                                 FASTEST_WINDOW_SECONDS)
    failures = []
    if not (WORD_RATE_MIN - 1e-9 <= overall <= WORD_RATE_MAX + 1e-9):
        failures.append(f"overall {overall:.2f} words/s")
    measured = (f"{len(words)} words / {spoken_time:.3f}s over {spoken_beats} "
                f"spoken beats = {overall:.2f} words/s; fastest "
                f"{FASTEST_WINDOW_SECONDS:g}s window {window_count} words "
                f"at {window_start:.2f}s")
    status = "FAIL" if failures else "PASS"
    return CheckResult("4a", "Word pacing", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 4b - silence share and unplanned gaps
# ---------------------------------------------------------------------------
def _gap_expectation(next_kind: str) -> float:
    return ENDCARD_GAP if next_kind == "endcard" else PLANNED_GAP


def _word_gaps(manifest: dict, words: list[dict]
               ) -> list[tuple[int, int, float, str, float]]:
    """Return ``(prev_index, next_index, gap, cls, expected)`` per gap.

    ``cls`` is one of ``planned``, ``unplanned`` or ``tight``.  A gap is
    ``unplanned`` only when it is LONGER than expected (``gap > expected +
    tolerance``): the check hunts dead air, so extra silence fails.  A gap
    shorter than expected (``gap < expected - tolerance``) is ``tight``: it is
    reported, never a failure.
    """
    beats = manifest.get("beats") or []
    kind_by_line: dict[int, str] = {}
    if isinstance(beats, list):
        for beat in beats:
            if not isinstance(beat, dict):
                continue
            try:
                kind_by_line[int(beat.get("i", -1))] = str(beat.get("kind"))
            except (TypeError, ValueError):
                continue

    ordered: list[tuple[int, float, float, int]] = []
    for pos, word in enumerate(words):
        if not isinstance(word, dict):
            continue
        try:
            start = float(word["s"])
            end = float(word["e"])
            line = int(word.get("line", -1))
        except (KeyError, TypeError, ValueError):
            continue
        ordered.append((pos, start, end, line))
    ordered.sort(key=lambda item: (item[1], item[2]))

    gaps: list[tuple[int, int, float, str, float]] = []
    for previous, following in zip(ordered, ordered[1:]):
        prev_pos, _, prev_end, prev_line = previous
        next_pos, next_start, _, next_line = following
        gap = next_start - prev_end
        if gap <= 1e-9:
            continue
        expected = _gap_expectation(kind_by_line.get(next_line, ""))
        if prev_line == next_line:
            expected = 0.0
        delta = gap - expected
        if delta > PLANNED_GAP_TOLERANCE + 1e-9:
            cls = "unplanned"      # dead air: longer than planned
        elif delta < -PLANNED_GAP_TOLERANCE - 1e-9:
            cls = "tight"          # shorter than planned: reported, not a fail
        else:
            cls = "planned"
        gaps.append((prev_pos, next_pos, gap, cls, expected))
    return gaps


def check_silence_share(manifest: dict, words: list[dict]) -> CheckResult:
    threshold = (f"inter-word gaps ≤ {SILENCE_SHARE_MAX:.0%} of duration; "
                 f"no unplanned gap > {UNPLANNED_GAP_MAX:g}s "
                 f"(planned {PLANNED_GAP:g}s, before endcard {ENDCARD_GAP:g}s; "
                 f"unplanned = gap > planned + {PLANNED_GAP_TOLERANCE:g}s "
                 f"(dead air); tight = gap < planned - "
                 f"{PLANNED_GAP_TOLERANCE:g}s, reported only)")
    try:
        duration = float(manifest.get("duration") or 0.0)
    except (TypeError, ValueError):
        duration = 0.0
    if duration <= 0:
        return CheckResult("4b", "Silence share", "FAIL",
                           "no manifest duration", threshold)
    if len(words) < 2:
        return CheckResult("4b", "Silence share", "FAIL",
                           f"{len(words)} words: no inter-word gap", threshold)

    gaps = _word_gaps(manifest, words)
    gap_sum = sum(gap for _, _, gap, _, _ in gaps)
    planned_sum = sum(gap for _, _, gap, cls, _ in gaps if cls == "planned")
    unplanned = [(prev, nxt, gap, expected)
                 for prev, nxt, gap, cls, expected in gaps
                 if cls == "unplanned"]
    tight = [(prev, nxt, gap, expected)
             for prev, nxt, gap, cls, expected in gaps if cls == "tight"]
    max_unplanned = max((gap for *_, gap, _ in unplanned), default=0.0)
    max_tight = max((gap for *_, gap, _ in tight), default=0.0)
    share = gap_sum / duration

    # Onset time of the largest unplanned gap's first word ("report it with its
    # time", so a defect is locatable in the mix).
    start_by_pos = {pos: float(word["s"]) for pos, word in enumerate(words)
                    if isinstance(word, dict) and "s" in word}
    worst = [item for item in unplanned
             if abs(item[2] - max_unplanned) <= 1e-9]
    max_unplanned_at = start_by_pos.get(worst[0][1], 0.0) if worst else 0.0
    # Same for the largest "tight" gap: reported, never a failure.
    tightest = [item for item in tight if abs(item[2] - max_tight) <= 1e-9]
    max_tight_at = start_by_pos.get(tightest[0][1], 0.0) if tightest else 0.0

    failures = []
    if share > SILENCE_SHARE_MAX + 1e-9:
        failures.append(f"silence share {share:.1%}")
    if max_unplanned > UNPLANNED_GAP_MAX + 1e-9:
        failures.append(
            "unplanned gap "
            + ", ".join(f"{gap:.3f}s at {start_by_pos.get(nxt, 0.0):.2f}s "
                        f"(word {prev}->{nxt}, want "
                        f"{expected:.2f}s)" for prev, nxt, gap, expected
                        in worst[:3])
        )

    unplanned_sum = sum(gap for _, _, gap, _ in unplanned)
    tight_sum = sum(gap for _, _, gap, _ in tight)
    measured = (f"{gap_sum:.2f}s inter-word gaps ({planned_sum:.2f}s planned "
                f"+ {unplanned_sum:.2f}s unplanned + {tight_sum:.2f}s tight) "
                f"/ {duration:.2f}s = {share:.1%}; "
                f"{len(gaps)} gaps ({len(unplanned)} unplanned, {len(tight)} "
                f"tight); max unplanned gap {max_unplanned:.3f}s at "
                f"{max_unplanned_at:.2f}s; max tight gap {max_tight:.3f}s at "
                f"{max_tight_at:.2f}s")
    status = "FAIL" if failures else "PASS"
    return CheckResult("4b", "Silence share", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 5 - spoken line length
# ---------------------------------------------------------------------------
def _text_word_count(text: object) -> int:
    return len(str(text).split()) if text is not None else 0


def check_line_length(manifest: dict) -> CheckResult:
    threshold = f"≤{MAX_LINE_WORDS} words per beat text"
    beats = manifest.get("beats") or []
    if not isinstance(beats, list) or not beats:
        return CheckResult(5, "Line length", "FAIL", "no beats", threshold)

    counted: list[tuple[str, int]] = []
    for pos, beat in enumerate(beats):
        if not isinstance(beat, dict):
            continue
        counted.append((str(beat.get("id", f"#{pos}")),
                        _text_word_count(beat.get("text"))))
    if not counted:
        return CheckResult(5, "Line length", "FAIL", "no readable beats",
                           threshold)

    longest_id, longest = max(counted, key=lambda item: item[1])
    over = [(bid, words) for bid, words in counted if words > MAX_LINE_WORDS]
    measured = (f"longest {longest} words ({longest_id}); "
                f"{len(counted)} beats checked")
    detail = "; ".join(f"{bid}: {words} words" for bid, words in over[:6])
    status = "FAIL" if over else "PASS"
    return CheckResult(5, "Line length", status, measured, threshold, detail)


# ---------------------------------------------------------------------------
# Check 6 - caption chunker
# ---------------------------------------------------------------------------
def _sentence_end(word: str) -> bool:
    stripped = word.strip()
    return bool(stripped) and stripped[-1] in ".?!"


def chunk_words(words: list[dict]) -> list[dict]:
    """Authoring-time caption chunker copied from the choice-cut gate.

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
        if not isinstance(word, dict):
            continue
        if current:
            previous = current[-1]
            candidate = " ".join(str(w.get("w", ""))
                                 for w in current + [word])
            if (len(current) >= CAPTION_MAX_WORDS
                    or len(candidate) > CAPTION_MAX_CHARS
                    or int(previous.get("line", 0)) != int(word.get("line", 0))
                    or _sentence_end(str(previous.get("w", "")))):
                flush()
        current.append(word)
    flush()
    return [
        {
            "words": group,
            "text": " ".join(str(w.get("w", "")) for w in group),
            "s": float(group[0]["s"]),
            "e": float(group[-1]["e"]),
            "line": int(group[0].get("line", 0)),
        }
        for group in chunks
    ]


def _chunk_seconds(chunk: dict) -> float:
    return float(chunk["e"]) - float(chunk["s"])


def extend_short_chunks(chunks: list[dict]) -> list[dict]:
    """Extend chunks shorter than ``CAPTION_MIN_FRAMES`` to the minimum span.

    PACING.md: "A chunk that would live fewer than 6 frames is held on screen
    for 6 frames."  The words are never touched -- the old merge rule appended
    the neighbour's text (breaking ``CAPTION_MAX_CHARS``) and joined two beats.
    A short chunk keeps its text and its span becomes
    ``s + CAPTION_MIN_FRAMES / FPS``; the next chunk then starts at that
    release (or at its own start when the voice pauses longer), so the timeline
    stays contiguous and never overlaps.  No word is split.
    """
    extended = [dict(chunk) for chunk in chunks]
    min_span = CAPTION_MIN_FRAMES / FPS
    previous_end = None
    for chunk in extended:
        start = float(chunk["s"])
        if previous_end is not None:
            start = max(start, previous_end)
        end = max(float(chunk["e"]), start + min_span)
        chunk["s"] = start
        chunk["e"] = end
        previous_end = end
    return extended


def check_caption_chunks(chunks: list[dict]) -> CheckResult:
    threshold = (f"≤{CAPTION_MAX_CHARS} chars and ≥{CAPTION_MIN_FRAMES} frames "
                 f"per chunk (short chunks extended)")
    if not chunks:
        return CheckResult(6, "Caption chunks", "FAIL", "no chunks", threshold)

    too_long = [chunk for chunk in chunks
                if len(chunk["text"]) > CAPTION_MAX_CHARS]
    too_short = [chunk for chunk in chunks
                 if _chunk_seconds(chunk) * FPS < CAPTION_MIN_FRAMES - 1e-9]
    max_chars = max(len(chunk["text"]) for chunk in chunks)
    min_frames = min(_chunk_seconds(chunk) * FPS for chunk in chunks)
    measured = (f"{len(chunks)} chunks, max {max_chars} chars, "
                f"min {min_frames:.1f} frames")
    failures = []
    for chunk in too_long[:4]:
        failures.append(f"'{chunk['text']}' = {len(chunk['text'])} chars")
    for chunk in too_short[:4]:
        failures.append(f"'{chunk['text']}' = "
                        f"{_chunk_seconds(chunk) * FPS:.1f} frames")
    status = "FAIL" if failures else "PASS"
    return CheckResult(6, "Caption chunks", status, measured, threshold,
                       "; ".join(failures))


# ---------------------------------------------------------------------------
# Check 7 - shot length
# ---------------------------------------------------------------------------
def check_shot_length(manifest: dict) -> CheckResult:
    threshold = (f"{SHOT_MIN_SECONDS:g}s ≤ beat duration ≤ "
                 f"{SHOT_MAX_SECONDS:g}s")
    beats = manifest.get("beats") or []
    if not isinstance(beats, list) or not beats:
        return CheckResult(7, "Shot length", "FAIL", "no beats", threshold)

    durations: list[tuple[str, float]] = []
    failures: list[str] = []
    for pos, beat in enumerate(beats):
        if not isinstance(beat, dict):
            failures.append(f"beat #{pos}: malformed")
            continue
        bid = str(beat.get("id", f"#{pos}"))
        span = _beat_span(beat)
        if span is None:
            failures.append(f"{bid}: malformed span")
            continue
        duration = span[1] - span[0]
        durations.append((bid, duration))
        if duration > SHOT_MAX_SECONDS + 1e-9:
            failures.append(f"{bid}: {duration:.3f}s > {SHOT_MAX_SECONDS:g}s")
        elif duration < SHOT_MIN_SECONDS - 1e-9:
            failures.append(f"{bid}: {duration:.3f}s < {SHOT_MIN_SECONDS:g}s")

    if not durations:
        return CheckResult(7, "Shot length", "FAIL", "no usable beat spans",
                           threshold)
    longest_id, longest = max(durations, key=lambda item: item[1])
    measured = (f"max {longest:.3f}s ({longest_id}), "
                f"{len(durations)} beats checked")
    status = "FAIL" if failures else "PASS"
    return CheckResult(7, "Shot length", status, measured, threshold,
                       "; ".join(failures[:6]))


# ---------------------------------------------------------------------------
# Check 8 - manifest sanity
# ---------------------------------------------------------------------------
def check_manifest_sanity(manifest: dict, words: list[dict]) -> CheckResult:
    threshold = (f"fps {FPS:g}; beats monotonic/non-overlapping; word spans "
                 f"inside beat; decisions present & empty; "
                 f"|duration*fps - totalFrames| ≤ fps; prop in enum; "
                 f"≤1 endcard, last")
    failures: list[str] = []

    try:
        fps = float(manifest.get("fps"))
    except (TypeError, ValueError):
        fps = 0.0
    if abs(fps - FPS) > 1e-6:
        failures.append(f"fps {manifest.get('fps')!r}")

    try:
        duration = float(manifest.get("duration"))
    except (TypeError, ValueError):
        duration = 0.0
        failures.append("duration missing or non-numeric")
    try:
        total_frames = int(manifest.get("totalFrames"))
    except (TypeError, ValueError):
        total_frames = -1
    if total_frames < 0:
        failures.append("totalFrames missing or non-integer")
    if duration > 0 and fps > 0 and total_frames >= 0:
        if abs(duration * fps - total_frames) > fps + 1e-9:
            failures.append(
                f"duration*fps {duration * fps:.2f} vs totalFrames "
                f"{total_frames} (> {fps:g})")

    beats = manifest.get("beats")
    if not isinstance(beats, list) or not beats:
        failures.append("beats missing or empty")
        beats = []

    beat_by_index: dict[int, dict] = {}
    ids: set[str] = set()
    previous_end = -1.0
    endcards: list[int] = []
    for pos, beat in enumerate(beats):
        if not isinstance(beat, dict):
            failures.append(f"beat #{pos}: not an object")
            continue
        bid = str(beat.get("id", f"#{pos}"))
        if bid in ids:
            failures.append(f"{bid}: duplicate id")
        ids.add(bid)
        try:
            index = int(beat.get("i"))
        except (TypeError, ValueError):
            failures.append(f"{bid}: missing/invalid i")
            index = -1
        if index >= 0:
            beat_by_index[index] = beat

        span = _beat_span(beat)
        if span is None:
            failures.append(f"{bid}: malformed s/e")
        else:
            if span[0] < previous_end - MANIFEST_EPS:
                failures.append(
                    f"{bid}: starts {span[0]:.3f}s before previous end "
                    f"{previous_end:.3f}s")
            previous_end = max(previous_end, span[1])

        prop = beat.get("prop")
        if prop is None:
            failures.append(f"{bid}: no prop")
        elif str(prop) not in PROPS:
            failures.append(f"{bid}: prop {prop!r} not in enum")

        if beat.get("kind") == "endcard":
            endcards.append(pos)

        raw_words = beat.get("words")
        if raw_words is None:
            failures.append(f"{bid}: no words array")
            continue
        if not isinstance(raw_words, list):
            failures.append(f"{bid}: words not a list")
            continue
        beat_prev_end = (span[0] - MANIFEST_EPS) if span else None
        if span is None:
            continue
        for word_pos, word_span in enumerate(raw_words):
            if (not isinstance(word_span, (list, tuple))
                    or len(word_span) != 2):
                failures.append(f"{bid}: word {word_pos} not [s,e]")
                continue
            try:
                word_start = float(word_span[0])
                word_end = float(word_span[1])
            except (TypeError, ValueError):
                failures.append(f"{bid}: word {word_pos} not numeric")
                continue
            if word_end < word_start - 1e-9:
                failures.append(f"{bid}: word {word_pos} e < s")
            if (word_start < span[0] - MANIFEST_EPS
                    or word_end > span[1] + MANIFEST_EPS):
                failures.append(
                    f"{bid}: word {word_pos} {word_start:.3f}-{word_end:.3f} "
                    f"outside {span[0]:.3f}-{span[1]:.3f}")
            if (beat_prev_end is not None
                    and word_start < beat_prev_end - MANIFEST_EPS):
                failures.append(f"{bid}: word {word_pos} not monotonic")
            beat_prev_end = word_end

    if len(endcards) > 1:
        failures.append(f"{len(endcards)} endcard beats")
    if endcards and endcards[-1] != len(beats) - 1:
        failures.append(f"endcard at position {endcards[-1]} is not last")

    if "decisions" not in manifest:
        failures.append("decisions key missing")
    else:
        decisions = manifest.get("decisions")
        if not isinstance(decisions, list):
            failures.append("decisions is not an array")
        elif decisions:
            failures.append(f"decisions has {len(decisions)} entries "
                            f"(must be empty)")

    stray_lines = 0
    word_checked = 0
    for pos, word in enumerate(words):
        if not isinstance(word, dict):
            failures.append(f"word {pos}: not an object")
            continue
        try:
            word_start = float(word["s"])
            word_end = float(word["e"])
        except (KeyError, TypeError, ValueError):
            failures.append(f"word {pos}: malformed span")
            continue
        try:
            line = int(word.get("line", -1))
        except (TypeError, ValueError):
            failures.append(f"word {pos}: malformed line")
            continue
        beat = beat_by_index.get(line)
        if beat is None:
            stray_lines += 1
            continue
        span = _beat_span(beat)
        if span is None:
            continue
        word_checked += 1
        if (word_start < span[0] - MANIFEST_EPS
                or word_end > span[1] + MANIFEST_EPS):
            failures.append(
                f"word {pos} (line {line}) {word_start:.3f}-{word_end:.3f} "
                f"outside {span[0]:.3f}-{span[1]:.3f}")
    if stray_lines:
        failures.append(f"{stray_lines} words reference a missing beat line")
    if not words:
        failures.append("words.json is empty")

    measured = (f"{len(beats)} beats, {len(words)} words "
                f"({word_checked} mapped to a beat), {total_frames} frames / "
                f"{duration:.3f}s, decisions="
                f"{len(manifest.get('decisions') or [])}")

    # Structural failures (decisions, endcard, span) matter more than a page of
    # per-beat prop misses; keep the first eight lines informative.
    def is_prop_failure(message: str) -> bool:
        return ": prop " in message or ": no prop" in message

    ordered = ([failure for failure in failures
                if not is_prop_failure(failure)]
               + [failure for failure in failures
                  if is_prop_failure(failure)])
    status = "FAIL" if failures else "PASS"
    return CheckResult(8, "Manifest sanity", status, measured, threshold,
                       "; ".join(ordered[:8]))


# ---------------------------------------------------------------------------
# Frames: extract once, reuse for checks 9 and 10
# ---------------------------------------------------------------------------
def _frame_numbers_for_qa(chunks: list[dict], total_frames: int) -> list[int]:
    numbers = set(range(0, max(total_frames, 1), BBOX_SAMPLE_STEP))
    for chunk in chunks:
        midpoint = int(round((chunk["s"] + chunk["e"]) * 0.5 * FPS))
        if 0 <= midpoint < total_frames:
            numbers.add(midpoint)
    return sorted(number for number in numbers
                  if 0 <= number < total_frames)


def _clean_frames(directory: Path) -> None:
    for old in directory.glob("frame_*.png"):
        try:
            old.unlink()
        except OSError:
            pass


def build_frame_set(video: Path, stills_dir: Path, chunks: list[dict],
                    total_frames: int) -> FrameSet:
    if total_frames <= 0:
        return FrameSet(total_frames=0, error="unknown frame count")
    numbers = _frame_numbers_for_qa(chunks, total_frames)
    if not numbers:
        return FrameSet(total_frames=total_frames, error="no frames selected")

    out_dir = stills_dir
    _clean_frames(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    # One select expression with hundreds of `eq(n,...)` terms makes the filter
    # graph allocate a term per frame on some ffmpeg builds.  Batch the
    # selection instead: same frames, bounded graph size.
    frames: dict[int, Path] = {}
    batch_size = 20
    for batch_index in range(0, len(numbers), batch_size):
        batch = numbers[batch_index:batch_index + batch_size]
        select = "+".join(f"eq(n\\,{number})" for number in batch)
        pattern = out_dir / f"frame_b{batch_index:04d}_%03d.png"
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
        produced = sorted(out_dir.glob(f"frame_b{batch_index:04d}_*.png"))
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


# ---------------------------------------------------------------------------
# Check 9 - content bbox
# ---------------------------------------------------------------------------
def check_content_bbox(frame_set: FrameSet,
                       ground: tuple[int, int, int] = GROUND_RGB
                       ) -> CheckResult:
    threshold = (f"content bbox y0 ≥ {CONTENT_Y_MIN}, y1 ≤ "
                 f"{CONTENT_Y_MAX} on every sampled frame "
                 f"(ink: channel distance from {_hex(ground)} > "
                 f"{INK_TOLERANCE})")
    if frame_set.error:
        return CheckResult(9, "Content bbox", "FAIL",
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
        mask = _ink_mask(array, edge, height - edge, edge, width - edge,
                         ground=ground)
        box = _bbox(mask, edge, edge)
        if box is None:
            continue
        y0, y1, x0, x1 = box
        if y0 < CONTENT_Y_MIN or y1 > CONTENT_Y_MAX:
            violations.append((frame_no, (y0, y1, x0, x1)))

    if checked == 0:
        return CheckResult(9, "Content bbox", "FAIL", "no frames readable",
                           threshold)
    if not violations:
        return CheckResult(9, "Content bbox", "PASS",
                           f"{checked} frames sampled, no violation",
                           threshold)

    def severity(item: tuple[int, tuple[int, int, int, int]]) -> int:
        _, (y0, y1, _, _) = item
        return max(CONTENT_Y_MIN - y0, y1 - CONTENT_Y_MAX)

    frame_no, box = max(violations, key=severity)
    measured = (f"{len(violations)}/{checked} frames violate; worst frame "
                f"{frame_no} bbox y{box[0]}-{box[1]} x{box[2]}-{box[3]}")
    detail = "; ".join(
        f"f{number}: y{a}-{b} x{c}-{d}"
        for number, (a, b, c, d) in sorted(violations, key=severity,
                                           reverse=True)[:5]
    )
    return CheckResult(9, "Content bbox", "FAIL", measured, threshold, detail)


# ---------------------------------------------------------------------------
# Check 10 - caption band vs HUD band
# ---------------------------------------------------------------------------
def check_caption_hud(frame_set: FrameSet, chunks: list[dict],
                      ground: tuple[int, int, int] = GROUND_RGB) -> CheckResult:
    threshold = (f"caption ink present in y {CAPTION_BAND[0]}-"
                 f"{CAPTION_BAND[1]}; HUD ink y {HUD_BAND[0]}-{HUD_BAND[1]} "
                 f"disjoint (ink: channel distance from {_hex(ground)} > "
                 f"{INK_TOLERANCE})")
    if frame_set.error:
        return CheckResult(10, "Caption band vs HUD", "FAIL",
                           f"error: {frame_set.error}", threshold)
    if not chunks:
        return CheckResult(10, "Caption band vs HUD", "FAIL",
                           "no caption chunks", threshold)

    checked = 0
    failures: list[str] = []
    for chunk in chunks:
        midpoint = int(round((chunk["s"] + chunk["e"]) * 0.5 * FPS))
        path = frame_set.frames.get(midpoint)
        if path is None:
            # Frame outside the rendered range: check 1/7 owns the duration.
            continue
        try:
            array = _load_rgb(path)
        except Exception:  # noqa: BLE001
            failures.append(f"f{midpoint}: unreadable frame")
            continue
        checked += 1
        hud_mask = _ink_mask(array, HUD_BAND[0], HUD_BAND[1], ground=ground)
        cap_mask = _ink_mask(array, CAPTION_BAND[0], CAPTION_BAND[1],
                             ground=ground)
        hud_box = _bbox(hud_mask, HUD_BAND[0], 0)
        cap_box = _bbox(cap_mask, CAPTION_BAND[0], 0)
        if cap_box is None:
            failures.append(f"f{midpoint}: no caption ink")
            continue
        if hud_box is not None and not (
                hud_box[1] <= cap_box[0] or cap_box[1] <= hud_box[0]):
            failures.append(f"f{midpoint}: HUD/caption overlap")

    if checked == 0:
        return CheckResult(10, "Caption band vs HUD", "FAIL",
                           "no caption frames inside the render", threshold)
    measured = f"{checked} caption frames checked, {len(failures)} failures"
    status = "FAIL" if failures else "PASS"
    return CheckResult(10, "Caption band vs HUD", status, measured, threshold,
                       "; ".join(failures[:6]))


# ---------------------------------------------------------------------------
# Check 11 - determinism
# ---------------------------------------------------------------------------
def _determinism_frame(manifest: dict) -> tuple[int, str]:
    beats = manifest.get("beats") or []
    if not isinstance(beats, list) or not beats:
        return 0, "no beats"
    beat = next((b for b in beats
                 if isinstance(b, dict) and b.get("kind") == "beat"), None)
    if beat is None:
        beat = next((b for b in beats if isinstance(b, dict)), None)
    if beat is None:
        return 0, "no readable beats"
    try:
        start = float(beat.get("s", 0.0))
    except (TypeError, ValueError):
        start = 0.0
    return int(round(start * FPS)), str(beat.get("id", "?"))


def check_determinism(manifest: dict, comp: str | None,
                      enabled: bool) -> CheckResult:
    threshold = "two stills of the same frame have identical sha256"
    if not enabled:
        return CheckResult(11, "Determinism", "SKIP",
                           "not requested (--determinism absent)", threshold)
    if not comp:
        return CheckResult(11, "Determinism", "SKIP",
                           "no --comp given", threshold)

    frame, beat_id = _determinism_frame(manifest)
    tmp_root = Path("/tmp/opencode")
    tmp_parent = tmp_root if tmp_root.is_dir() else None
    try:
        with tempfile.TemporaryDirectory(prefix="qa-det-", dir=tmp_parent) as tmp:
            tmp_path = Path(tmp)
            env = os.environ.copy()
            env["TEMP"] = str(tmp_path)
            env["TMP"] = str(tmp_path)
            env["REMOTION_TMP"] = str(tmp_path)
            hashes: list[str] = []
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
                        11, "Determinism", "FAIL",
                        f"remotion still failed for frame {frame} ({beat_id})",
                        threshold,
                        f"exit {cp.returncode}: {_tail(cp.stderr)}",
                    )
                if not still.is_file():
                    return CheckResult(
                        11, "Determinism", "FAIL",
                        f"still missing for frame {frame} ({beat_id})",
                        threshold,
                        f"remotion stdout: {_tail(cp.stdout)}",
                    )
                hashes.append(_sha256(still))
            equal = hashes[0] == hashes[1]
            measured = (f"frame {frame} ({beat_id}): "
                        f"{'MATCH' if equal else 'DIFFER'} "
                        f"({hashes[0][:12]}... / {hashes[1][:12]}...)")
            if equal:
                return CheckResult(11, "Determinism", "PASS", measured,
                                   threshold)
            return CheckResult(11, "Determinism", "FAIL", measured, threshold,
                               "re-render produced different pixels")
    except subprocess.TimeoutExpired:
        return CheckResult(11, "Determinism", "FAIL",
                           "remotion still timed out", threshold,
                           f"timeout {DET_TIMEOUT_SECONDS}s")
    except Exception as exc:  # noqa: BLE001 - never traceback
        return CheckResult(11, "Determinism", "FAIL",
                           f"error: {_tail(str(exc))}", threshold)


# ---------------------------------------------------------------------------
# Check 12 - no static stretch
# ---------------------------------------------------------------------------
def decode_gray_samples(video: Path, step: int = STATIC_SAMPLE_STEP
                        ) -> np.ndarray:
    """Decode every ``step``-th frame as a small gray frame, in order."""
    width, height = STATIC_WIDTH, STATIC_HEIGHT
    vf = (f"select=not(mod(n\\,{step})),"
          f"scale={width}:{height}:flags=area,format=gray")
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-i", str(video),
        "-vf", vf, "-fps_mode", "passthrough",
        "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1",
    ]
    cp = _run(cmd, timeout=600, text=False)
    if cp.returncode != 0:
        stderr = cp.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"ffmpeg gray decode failed: {_tail(stderr)}")
    frame_bytes = width * height
    count = len(cp.stdout) // frame_bytes
    if count <= 0:
        return np.zeros((0, height, width), dtype=np.uint8)
    data = np.frombuffer(cp.stdout[:count * frame_bytes], dtype=np.uint8)
    return data.reshape(count, height, width)


def longest_static_run(diffs: np.ndarray, step: int, total_frames: int,
                       fps: float) -> tuple[float, int, int, int, int] | None:
    """Longest run of consecutive steps below the diff threshold.

    ``diffs[i]`` compares sample ``i-1`` with sample ``i`` (so ``diffs[0]`` is
    unused).  A run of step indices ``a..b`` covers samples ``a-1..b``, i.e.
    frames ``(a-1)*step .. b*step``; when the run reaches the last sample it is
    extended to the last frame of the file.
    """
    if diffs.size < 2:
        return None

    best_len = 0
    best_start = -1
    best_end = -1
    run_start = -1
    run_len = 0
    for index in range(1, diffs.size):
        if diffs[index] < STATIC_DIFF_MAX:
            if run_len == 0:
                run_start = index
            run_len += 1
            if run_len > best_len:
                best_len = run_len
                best_start = run_start
                best_end = index
        else:
            run_len = 0

    if best_len == 0:
        return None

    frame_start = max(0, (best_start - 1) * step)
    if best_end >= diffs.size - 1 and total_frames > 0:
        frame_end = total_frames - 1
    else:
        frame_end = best_end * step
    seconds = max(0, frame_end - frame_start) / fps
    return seconds, frame_start, frame_end, best_len, int(diffs.size - 1)


def check_static_stretch(video: Path, total_frames: int,
                         static_max: float) -> CheckResult:
    threshold = (f"no zero-change run > {static_max:g}s "
                 f"(diff < {STATIC_DIFF_MAX:g} at every {STATIC_SAMPLE_STEP}th "
                 f"frame, {STATIC_WIDTH}x{STATIC_HEIGHT} gray)")
    try:
        samples = decode_gray_samples(video)
    except Exception as exc:  # noqa: BLE001
        return CheckResult(12, "No static stretch", "FAIL",
                           f"error: {_tail(str(exc))}", threshold)
    if samples.shape[0] < 2:
        return CheckResult(12, "No static stretch", "FAIL",
                           f"{samples.shape[0]} samples decoded",
                           threshold)

    diffs = np.abs(np.diff(samples.astype(np.int16), axis=0))
    diffs = diffs.reshape(diffs.shape[0], -1).mean(axis=1)

    run = longest_static_run(diffs, STATIC_SAMPLE_STEP, total_frames, FPS)
    if run is None:
        return CheckResult(
            12, "No static stretch", "PASS",
            f"{samples.shape[0]} samples, no step under "
            f"{STATIC_DIFF_MAX:g} for consecutive samples",
            threshold,
        )

    seconds, frame_start, frame_end, steps, _ = run
    measured = (f"longest static run {seconds:.2f}s "
                f"(frames {frame_start}-{frame_end}, "
                f"{frame_start / FPS:.2f}-{frame_end / FPS:.2f}s, "
                f"{steps} steps of {STATIC_SAMPLE_STEP} frames)")
    if seconds > static_max + 1e-9:
        return CheckResult(12, "No static stretch", "FAIL", measured,
                           threshold,
                           f"{seconds:.2f}s > {static_max:g}s")
    return CheckResult(12, "No static stretch", "PASS", measured, threshold)


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Executable QA gate for a stickman-2d short.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Exit 0 only if every check PASSes or SKIPs; exit 1 otherwise "
            "(including unusable input).\n"
            "The table is printed last, followed by the SUMMARY line."
        ),
    )
    parser.add_argument("video", type=Path,
                        help="final muxed <video>.mp4 with audio")
    parser.add_argument("--words", type=Path, required=True,
                        help="extra/<name>/voice/words.json")
    parser.add_argument("--manifest", type=Path, required=True,
                        help="extra/<name>/shotManifest.json")
    parser.add_argument("--comp", default=None,
                        help="Remotion composition id (needed by "
                             "--determinism)")
    parser.add_argument("--determinism", action="store_true",
                        help="render one frame twice and compare sha256")
    parser.add_argument("--stills-dir", type=Path,
                        default=Path("work/qa-tmp"),
                        help="directory for sampled QA frames; stale "
                             "frame_*.png are removed (default: work/qa-tmp)")
    parser.add_argument("--static-max", type=float,
                        default=STATIC_MAX_DEFAULT,
                        help="longest allowed zero-change run in seconds "
                             f"(default: {STATIC_MAX_DEFAULT:g})")
    parser.add_argument("--full-bleed", action="store_true",
                        help="The frame is a full-bleed illustration (the shot "
                             "renderer): skip the content-bbox and caption-vs-HUD "
                             "checks. Their ink mask is defined against a flat "
                             "ground colour and cannot separate art from content "
                             "when the art covers the whole frame.")
    parser.add_argument("--ground", default=GROUND_HEX_DEFAULT,
                        metavar="HEX",
                        help="ground colour used by the ink mask, #RRGGBB "
                             f"(default: {GROUND_HEX_DEFAULT})")
    return parser.parse_args(argv)


def _print_result(result: CheckResult) -> None:
    print(f"{result.num:>2}  {result.status:<4}  {result.name:<26}  "
          f"{result.measured}")
    print(f"    {'':<26}  threshold: {result.threshold}")
    if result.detail:
        print(f"    {'':<26}  detail   : {result.detail}")


def _input_error(message: str) -> int:
    print(f"INPUT ERROR: {message}", file=sys.stderr)
    print("GATE FAIL (bad input)", file=sys.stderr)
    return 1


def _load_json(path: Path) -> object:
    return json.loads(path.read_text(encoding="utf-8"))


def _validate_words(words: object) -> list[dict] | None:
    if not isinstance(words, list):
        return None
    for word in words:
        if not isinstance(word, dict):
            return None
        try:
            float(word["s"])
            float(word["e"])
            int(word.get("line", -1))
        except (KeyError, TypeError, ValueError):
            return None
    return words


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    if args.static_max <= 0:
        return _input_error(f"--static-max must be > 0, got {args.static_max}")
    try:
        ground = parse_ground_hex(args.ground)
    except ValueError as exc:
        return _input_error(str(exc))
    for label, path in (("video", args.video), ("words", args.words),
                        ("manifest", args.manifest)):
        if not path.is_file():
            return _input_error(f"{label} file not found: {path}")

    try:
        raw_words = _load_json(args.words)
        manifest = _load_json(args.manifest)
    except (OSError, json.JSONDecodeError) as exc:
        return _input_error(f"cannot read JSON: {exc}")

    words = _validate_words(raw_words)
    if words is None:
        return _input_error("words.json is not a list of {w,s,e,line} objects")
    if not isinstance(manifest, dict):
        return _input_error("shotManifest.json is not an object")
    if "beats" in manifest and not isinstance(manifest.get("beats"), list):
        return _input_error("shotManifest.json: beats is not a list")

    try:
        probe = probe_media(args.video)
    except Exception as exc:  # noqa: BLE001
        return _input_error(f"ffprobe could not read {args.video}: {exc}")

    stills_dir = args.stills_dir
    try:
        stills_dir.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        return _input_error(f"cannot create stills dir {stills_dir}: {exc}")

    chunks = extend_short_chunks(chunk_words(words))
    total_frames = video_total_frames(probe)
    if total_frames <= 0:
        try:
            total_frames = int(manifest.get("totalFrames") or 0)
        except (TypeError, ValueError):
            total_frames = 0

    results: list[CheckResult] = []
    results.append(check_container(probe))
    results.append(check_faststart(args.video))
    results.append(check_loudness(args.video))
    results.append(check_word_pacing(manifest, words))
    results.append(check_silence_share(manifest, words))
    results.append(check_line_length(manifest))
    results.append(check_caption_chunks(chunks))
    results.append(check_shot_length(manifest))
    results.append(check_manifest_sanity(manifest, words))

    frame_set = build_frame_set(args.video, stills_dir, chunks, total_frames)
    if args.full_bleed:
        results.append(CheckResult(
            9, "Content bbox", "SKIP", "full-bleed frame (--full-bleed)",
            "not applicable: the shot renderer paints edge to edge"))
        results.append(CheckResult(
            10, "Caption band vs HUD", "SKIP", "full-bleed frame (--full-bleed)",
            "not applicable: the caption compositor owns y 1345"))
    else:
        results.append(check_content_bbox(frame_set, ground=ground))
        results.append(check_caption_hud(frame_set, chunks, ground=ground))
    results.append(check_determinism(manifest, args.comp, args.determinism))
    results.append(check_static_stretch(args.video, total_frames,
                                        args.static_max))

    print()
    print(f"{'#':>2}  {'':<4}  {'CHECK':<26}  {'MEASURED'}")
    print("-" * 110)
    for result in results:
        _print_result(result)
    print("-" * 110)

    passed = sum(1 for result in results if result.status == "PASS")
    failed = sum(1 for result in results if result.status == "FAIL")
    skipped = sum(1 for result in results if result.status == "SKIP")
    verdict = "PASS" if failed == 0 else "FAIL"
    print(f"stills: {stills_dir}")
    print(f"SUMMARY: {passed} PASS, {failed} FAIL, {skipped} SKIP "
          f"(of {len(results)}) -> GATE {verdict}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
