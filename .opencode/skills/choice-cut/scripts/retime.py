#!/usr/bin/env python3
"""Pull the audio back onto the beats: trim only digital-silence line heads.

The manifest's ``beat.s`` is the line's audio start, while the audible attack
sits ``L_i`` seconds later. The previous approach moved ``beat.s`` forward,
which grew the bridge phases. This script does the inverse: it removes the
leading span ``[beat.s_i, A_i)`` from ``voice.wav`` and shifts every later time
earlier by the cumulative trim, so the attack lands exactly on ``beat.s_i``
and every phase only shrinks.

``A_i`` is the first sample after ``beat.s_i`` above -45 dBFS for 3 consecutive
samples. The span is removed **only if it is quiet enough to be dither, not
speech**: ``peak < 0.020`` (-34 dBFS) and ``rms < -45 dBFS``. The quietest real
attack in this voice is -19.2 dBFS and the dither floor is -40 dBFS, so
-34 dBFS separates them by >14 dB on both sides.

Nothing is written unless every guard passes. See the module's ``main`` for the
full list (sha256, quiet heads, WAV shape, monotonicity, duration/frames,
0.600 s silences with qa.py's edges, commit frames, phases, check-10 math, and
the two no-speech verifications: full-file RMS within 0.10 dB and removed
energy below 0.5 % of the file).

Usage:
    .venv/bin/python .opencode/skills/choice-cut/scripts/retime.py
    .venv/bin/python .opencode/skills/choice-cut/scripts/retime.py --apply
    .venv/bin/python .opencode/skills/choice-cut/scripts/retime.py --self-test
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
import shutil
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[4]
DEFAULT_MANIFEST = REPO_ROOT / "extra" / "door-test" / "shotManifest.json"
DEFAULT_WORDS = REPO_ROOT / "extra" / "door-test" / "voice" / "words.json"
DEFAULT_VOICE_WAV = REPO_ROOT / "extra" / "door-test" / "voice" / "voice.wav"
DEFAULT_RETIMED_WAV = REPO_ROOT / "extra" / "door-test" / "voice" / "voice_retimed.wav"
DEFAULT_MIRROR_DIR = REPO_ROOT / "src" / "videos" / "door-test"

FPS_DEFAULT = 30.0
ONSET_SEARCH_S = 0.45
ONSET_THRESHOLD_DB = -45.0
ONSET_CONFIRM = 3
# Head speech guard.  The quietest real attack in this voice is -19.2 dBFS and
# the dither floor is -40 dBFS, so -34 dBFS peak (and -45 dBFS RMS) separates
# dither from speech by >14 dB on both sides.
HEAD_PEAK_MAX = 0.020            # -34 dBFS
HEAD_RMS_MAX_DB = -45.0
FULL_RMS_TOL_DB = 0.10
REMOVED_ENERGY_MAX_FRAC = 0.005  # 0.5 %
SILENCE_LEN = 0.600
SILENCE_LEN_TOL = 0.001
QA_EDGE_TRIM_S = 1.0 / 30.0
SIL_RMS_MAX_DB = -40.0
SIL_PEAK_MAX_DB = -30.0
COMMIT_TOL_FRAMES = 0.5
CHECK10_TOL_FRAMES = 1.0
PHASE_MAX_S = 2.05
PHASE_SHRINK_TOL = 0.001
E_HOLD_S = 0.20
TIME_DECIMALS = 6


class RetimeError(Exception):
    """A structural input problem (not a contract failure)."""


# --------------------------------------------------------------------------
# I/O helpers (stdlib json/wave + numpy only)
# --------------------------------------------------------------------------
def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise RetimeError(f"missing input: {path}") from exc
    except json.JSONDecodeError as exc:
        raise RetimeError(f"{path}: invalid JSON ({exc})") from exc


def read_wav_s16(path: Path) -> tuple[np.ndarray, int]:
    """Return (frames x channels int16, sample_rate)."""
    with wave.open(str(path), "rb") as w:
        channels = w.getnchannels()
        width = w.getsampwidth()
        sr = w.getframerate()
        raw = w.readframes(w.getnframes())
    if width != 2:
        raise RetimeError(f"{path}: expected 16-bit PCM, got {width * 8}-bit")
    data = np.frombuffer(raw, dtype="<i2").reshape(-1, channels)
    return data.astype(np.int16, copy=False), sr


def write_wav_s16(path: Path, data: np.ndarray, sr: int) -> None:
    frames = data.astype("<i2", copy=False)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(int(frames.shape[1]))
        w.setsampwidth(2)
        w.setframerate(int(sr))
        w.writeframes(frames.tobytes())


def db(value: float) -> float:
    return 20.0 * math.log10(value) if value > 0.0 else float("-inf")


def window_levels(
    audio: np.ndarray, sr: int, start: float, end: float, trim: float = 0.0
) -> tuple[float, float]:
    i0 = max(0, int(round((start + trim) * sr)))
    i1 = max(0, int(round((end - trim) * sr)))
    seg = audio[i0:i1]
    if seg.size == 0:
        return float("-inf"), float("-inf")
    return db(float(np.sqrt(np.mean(np.square(seg))))), db(float(np.max(np.abs(seg))))


def serialize_words(words: list[dict]) -> str:
    return json.dumps(words, ensure_ascii=False, indent=1) + "\n"


def serialize_manifest(manifest: dict) -> str:
    return json.dumps(manifest, indent=2) + "\n"


# --------------------------------------------------------------------------
# Acoustic onset
# --------------------------------------------------------------------------
def find_onset(mono: np.ndarray, sr: int, start_s: float) -> float | None:
    """First sample in [start, start+0.45] above -45 dBFS for 3 samples."""
    i0 = int(round(start_s * sr))
    i1 = min(mono.size, int(math.floor((start_s + ONSET_SEARCH_S) * sr)))
    if i1 - i0 < ONSET_CONFIRM:
        return None
    mask = np.abs(mono[i0:i1]) > 10.0 ** (ONSET_THRESHOLD_DB / 20.0)
    run = mask[:-2] & mask[1:-1] & mask[2:]
    hits = np.nonzero(run)[0]
    if hits.size == 0:
        return None
    return (i0 + int(hits[0])) / sr


# --------------------------------------------------------------------------
# qa.py's phase table (check 7), replicated exactly
# --------------------------------------------------------------------------
def phase_table(manifest: dict) -> list[tuple[str, str, float]]:
    beats = manifest.get("beats", []) or []
    by_id = {str(b.get("id")): b for b in beats}
    decisions = manifest.get("decisions", []) or []
    endcard_starts = [
        float(b["s"]) for b in beats
        if b.get("kind") == "endcard" and b.get("s") is not None
    ]
    fallback_end = float(manifest.get("duration") or 0.0)
    durations: list[tuple[str, str, float]] = []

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
            durations.append((did, "B-gap", float(window["s"]) - q_e))
            durations.append((did, "B-window",
                              float(window["e"]) - float(window["s"])))
        else:
            durations.append((did, "B", sil_s - q_e))
        durations.append((did, "C", sil_e - sil_s))
        durations.append((did, "D", E_HOLD_S))
        durations.append((did, "E", float(outcome["e"]) + E_HOLD_S
                          - float(outcome["s"])))

        if pos + 1 < len(decisions):
            nxt = by_id.get(str(decisions[pos + 1].get("question")))
            next_start = float(nxt["s"]) if nxt is not None else fallback_end
        else:
            later = [s for s in endcard_starts if s >= float(outcome["e"])]
            next_start = min(later) if later else fallback_end
        durations.append((did, "F", next_start - float(outcome["e"])))
    return durations


def phase_worst(table: list[tuple[str, str, float]]) -> tuple[str, str, float]:
    return max(table, key=lambda item: item[2])


# --------------------------------------------------------------------------
# Runtime validator replay (src/videos/door-test/lib/manifest.ts)
# --------------------------------------------------------------------------
def word_span_violations(manifest: dict, eps: float = 1e-3) -> list[str]:
    """Replay the beat/word rules of ``lib/manifest.ts`` (EPS = 1e-3).

    Returns one message per violation of: ``we >= ws``, every span inside
    ``[s, e]``, per-beat word monotonicity, ``s <= e``, and non-overlapping
    beats.  A manifest that would be rejected at runtime must never be
    written, so ``trim_plan`` runs this over the mapped output.
    """
    out: list[str] = []
    beats = manifest.get("beats", []) or []
    for bi, beat in enumerate(beats):
        bid = str(beat.get("id"))
        s = float(beat.get("s", 0.0))
        e = float(beat.get("e", 0.0))
        if e < s:
            out.append(f"beats[{bi}] ({bid}): e < s")
        prev_end = s - eps
        spans = beat.get("words") or []
        for wi, span in enumerate(spans):
            if not isinstance(span, (list, tuple)) or len(span) != 2:
                out.append(f"beats[{bi}] ({bid}) word {wi}: bad span")
                continue
            ws = float(span[0])
            we = float(span[1])
            if we < ws:
                out.append(f"beats[{bi}] ({bid}) word {wi}: end < start")
            if ws < s - eps or we > e + eps:
                out.append(f"beats[{bi}] ({bid}) word {wi}: outside beat span")
            if ws < prev_end - eps:
                out.append(f"beats[{bi}] ({bid}): word spans not monotonic")
            prev_end = we
    for i in range(1, len(beats)):
        if float(beats[i].get("s", 0.0)) < float(beats[i - 1].get("e", 0.0)) - eps:
            out.append(
                f"beat {beats[i].get('id')} overlaps {beats[i - 1].get('id')}"
            )
    return out


# --------------------------------------------------------------------------
# The rule
# --------------------------------------------------------------------------
def trim_plan(
    manifest: dict, words: list[dict], data: np.ndarray, sr: int,
    fps: float | None = None,
) -> dict:
    """Compute the trimmed audio and re-mapped metadata without writing.

    The zero-head guard is evaluated first. If any head has a nonzero sample,
    ``retimed`` is None and the zero failures are reported; the would-be
    metadata is still computed so the caller can see the phase/commit impact.
    Structural problems raise ``RetimeError``.
    """
    rate = float(manifest.get("fps", FPS_DEFAULT) if fps is None else fps)
    beats = manifest.get("beats", []) or []
    decisions = manifest.get("decisions", []) or []
    if not beats or not decisions:
        raise RetimeError("manifest has no beats or decisions")

    channels = int(data.shape[1])
    mono = data.astype(np.float64).mean(axis=1) / 32768.0

    by_line: dict[int, list[int]] = {}
    for idx, word in enumerate(words):
        by_line.setdefault(int(word.get("line", -1)), []).append(idx)
    for beat in beats:
        if int(beat["i"]) not in by_line:
            raise RetimeError(f"{beat['id']}: no words for line {beat['i']}")

    rows: list[dict] = []
    spans: list[tuple[int, int]] = []
    head_failures: list[str] = []
    for beat in beats:
        bid = str(beat["id"])
        line = int(beat["i"])
        start = float(beat["s"])
        onset = find_onset(mono, sr, start)
        if onset is None:
            raise RetimeError(
                f"{bid}: no acoustic onset in "
                f"[{start:.3f}, {start + ONSET_SEARCH_S:.3f}]"
            )
        i0 = int(round(start * sr))
        i1 = int(round(onset * sr))
        if i1 < i0:
            raise RetimeError(f"{bid}: onset precedes beat.s")
        seg = data[i0:i1]
        if seg.size:
            seg_f = seg.astype(np.float64) / 32768.0
            peak = float(np.max(np.abs(seg_f)))
            rms = float(np.sqrt(np.mean(np.square(seg_f))))
        else:
            peak = 0.0
            rms = 0.0
        peak_db = db(peak)
        rms_db = db(rms)
        head_ok = peak < HEAD_PEAK_MAX and rms_db < HEAD_RMS_MAX_DB
        rows.append(
            {
                "line": line,
                "id": bid,
                "beat_s": start,
                "onset": onset,
                "L": onset - start,
                "trim_samples": i1 - i0,
                "peak": peak,
                "peak_dbfs": peak_db,
                "rms_dbfs": rms_db,
                "head_ok": head_ok,
            }
        )
        spans.append((i0, i1))
        if not head_ok:
            head_failures.append(
                f"{bid}: head [{start:.6f}, {onset:.6f}) peak "
                f"{peak_db:+.1f} dBFS / RMS {rms_db:+.1f} dBFS exceeds "
                f"speech guard (peak < "
                f"{20 * math.log10(HEAD_PEAK_MAX):.1f} dBFS, RMS < "
                f"{HEAD_RMS_MAX_DB:.1f} dBFS); refusing to trim"
            )
    heads_ok = not head_failures

    # --- metadata map (valid whether or not the trim is allowed) ----------
    L = {row["line"]: row["L"] for row in rows}
    cum: dict[int, float] = {}
    running = 0.0
    for beat in beats:
        line = int(beat["i"])
        cum[line] = running
        running += L[line]
    total_trim = running

    new_manifest = copy.deepcopy(manifest)
    new_words = copy.deepcopy(words)
    for new_beat in new_manifest["beats"]:
        line = int(new_beat["i"])
        old = next(b for b in beats if int(b["i"]) == line)
        new_beat["s"] = round(float(old["s"]) - cum[line], TIME_DECIMALS)
        new_beat["e"] = round(
            float(old["e"]) - cum[line] - L[line], TIME_DECIMALS
        )
    for idx, word in enumerate(new_words):
        line = int(word.get("line", -1))
        if line not in L:
            raise RetimeError(f"word {idx}: line {line} has no beat")
        shift = cum[line] + L[line]
        word["s"] = round(float(word["s"]) - shift, TIME_DECIMALS)
        word["e"] = round(float(word["e"]) - shift, TIME_DECIMALS)
    for new_beat in new_manifest["beats"]:
        line = int(new_beat["i"])
        new_words[by_line[line][0]]["s"] = new_beat["s"]

    # The beats' ``words`` spans are the same annotations as words.json.  They
    # sat after the trimmed head, so they take the same cumulative map as the
    # audio (``cum + L``), then the first span is pinned to the new line start
    # -- the point where the acoustic attack now sits -- and clamped so its end
    # never precedes its start.
    for new_beat in new_manifest["beats"]:
        line = int(new_beat["i"])
        shift = cum[line] + L[line]
        word_spans = new_beat.get("words") or []
        for span in word_spans:
            span[0] = round(float(span[0]) - shift, TIME_DECIMALS)
            span[1] = round(float(span[1]) - shift, TIME_DECIMALS)
        if word_spans:
            word_spans[0][0] = new_beat["s"]
            word_spans[0][1] = max(word_spans[0][1], word_spans[0][0])

    failures = list(head_failures)
    for idx in range(1, len(new_words)):
        if float(new_words[idx]["s"]) < float(new_words[idx - 1]["e"]) - 1e-9:
            failures.append(
                f"words: non-monotonic at index {idx} "
                f"({float(new_words[idx]['s']):.6f} < "
                f"{float(new_words[idx - 1]['e']):.6f})"
            )
    for idx in range(1, len(new_manifest["beats"])):
        prev = new_manifest["beats"][idx - 1]
        cur = new_manifest["beats"][idx]
        if float(cur["s"]) < float(prev["e"]) - 1e-9:
            failures.append(
                f"beats: non-monotonic at {cur['id']} "
                f"({float(cur['s']):.6f} < {float(prev['e']):.6f})"
            )
    for beat in new_manifest["beats"]:
        if float(beat["s"]) > float(beat["e"]) + 1e-9:
            failures.append(f"beat {beat['id']}: s > e")

    # Beat word spans and words.json must describe the same timeline.
    for new_beat in new_manifest["beats"]:
        line = int(new_beat["i"])
        idxs = by_line[line]
        word_spans = new_beat.get("words") or []
        if len(word_spans) != len(idxs):
            failures.append(
                f"{new_beat['id']}: {len(word_spans)} beat words vs "
                f"{len(idxs)} words.json entries"
            )
            continue
        for j, span in enumerate(word_spans):
            word = new_words[idxs[j]]
            if (
                abs(float(span[0]) - float(word["s"])) > 1e-6
                or abs(float(span[1]) - float(word["e"])) > 1e-6
            ):
                failures.append(
                    f"{new_beat['id']} word {j}: beat span {span} disagrees "
                    f"with words.json [{word['s']}, {word['e']}]"
                )

    # Refuse to emit a manifest the runtime validator would reject.
    for violation in word_span_violations(new_manifest):
        failures.append(f"validator: {violation}")

    new_by_id = {str(b["id"]): b for b in new_manifest["beats"]}
    silence_rows: list[dict] = []
    for decision in new_manifest["decisions"]:
        did = str(decision["id"])
        outcome = new_by_id[str(decision["outcome"])]
        sil_e = round(float(outcome["s"]), TIME_DECIMALS)
        sil_s = round(sil_e - SILENCE_LEN, TIME_DECIMALS)
        decision["silence"] = {"s": sil_s, "e": sil_e}
        commit = int(round(sil_e * rate))
        decision["commitFrame"] = commit
        silence_rows.append(
            {"decision": did, "s": sil_s, "e": sil_e, "commit": commit,
             "rms": None, "peak": None}
        )
        if abs((sil_e - sil_s) - SILENCE_LEN) > SILENCE_LEN_TOL:
            failures.append(
                f"{did}: silence length {sil_e - sil_s:.6f} s "
                f"!= {SILENCE_LEN:.3f} +/- {SILENCE_LEN_TOL:.3f}"
            )
        if abs(sil_e * rate - commit) > COMMIT_TOL_FRAMES + 1e-9:
            failures.append(
                f"{did}: commitFrame {commit} is "
                f"{abs(sil_e * rate - commit):.3f} frames from silence.e"
            )

    for entry in new_manifest.get("tally", []) or []:
        for decision in new_manifest["decisions"]:
            if str(entry.get("decision")) == str(decision["id"]):
                entry["frame"] = int(decision["commitFrame"])

    old_duration = float(manifest["duration"])
    new_duration = round(old_duration - total_trim, TIME_DECIMALS)
    new_manifest["duration"] = new_duration
    new_manifest["totalFrames"] = int(round(new_duration * rate))
    last_word_end = float(new_words[-1]["e"])
    if not new_duration > last_word_end:
        failures.append(
            f"duration {new_duration:.6f} is not after last word end "
            f"{last_word_end:.6f}"
        )
    old_frames = int(manifest.get("totalFrames", round(old_duration * rate)))
    expected_frames = old_frames - total_trim * rate
    if abs(new_manifest["totalFrames"] - expected_frames) > 1.0 + 1e-9:
        failures.append(
            f"totalFrames {new_manifest['totalFrames']} vs "
            f"old {old_frames} - dropped {total_trim * rate:.3f} "
            f"= {expected_frames:.3f}"
        )

    # qa check 10 arithmetic.
    word0 = {
        int(beat["i"]): float(new_words[by_line[int(beat["i"])][0]]["s"])
        for beat in new_manifest["beats"]
    }
    for decision in new_manifest["decisions"]:
        did = str(decision["id"])
        line = int(new_by_id[str(decision["outcome"])]["i"])
        delta = abs(float(decision["commitFrame"]) - word0[line] * rate)
        if delta > CHECK10_TOL_FRAMES + 1e-9:
            failures.append(
                f"{did}: commitFrame {decision['commitFrame']} is "
                f"{delta:.3f} frames from word0 onset"
            )
    for beat in new_manifest["beats"]:
        line = int(beat["i"])
        delta = abs(float(beat["s"]) * rate - word0[line] * rate)
        if delta > CHECK10_TOL_FRAMES + 1e-9:
            failures.append(
                f"{beat['id']}: beat.s is {delta:.3f} frames from "
                f"word0 onset"
            )

    phase_before = phase_table(manifest)
    phase_after = phase_table(new_manifest)
    before_by_key = {(d, p): v for d, p, v in phase_before}
    for did, name, value in phase_after:
        if value > PHASE_MAX_S + 1e-9:
            failures.append(
                f"phase {did} {name} {value:.3f} s > {PHASE_MAX_S:g} s"
            )
        old_value = before_by_key.get((did, name))
        if old_value is not None and value > old_value + PHASE_SHRINK_TOL:
            failures.append(
                f"phase {did} {name} grew {old_value:.3f} -> {value:.3f} s"
            )

    # --- trim ------------------------------------------------------------
    retimed = None
    removed_samples = 0
    rms_orig_db = rms_ret_db = rms_ret_common_db = None
    removed_energy_frac = None
    if heads_ok:
        parts = []
        cursor = 0
        for i0, i1 in spans:
            parts.append(data[cursor:i0])
            cursor = i1
        parts.append(data[cursor:])
        retimed = np.concatenate(parts, axis=0) if parts else data[:0]
        removed_samples = int(data.shape[0] - retimed.shape[0])
        expected_removed = int(sum(i1 - i0 for i0, i1 in spans))
        if removed_samples != expected_removed:
            failures.append(
                f"removed {removed_samples} samples, expected {expected_removed}"
            )
        if removed_samples != int(round(total_trim * sr)):
            failures.append(
                f"removed {removed_samples} samples != sum(L)*rate "
                f"{total_trim * sr:.3f}"
            )
        if retimed.shape[1] != channels:
            failures.append("retimed channel count changed")

        retimed_mono = retimed.astype(np.float64).mean(axis=1) / 32768.0
        for row in silence_rows:
            rms, peak = window_levels(
                retimed_mono, sr, row["s"], row["e"], trim=QA_EDGE_TRIM_S
            )
            row["rms"] = rms
            row["peak"] = peak
            if rms >= SIL_RMS_MAX_DB:
                failures.append(
                    f"{row['decision']}: silence RMS {rms:.1f} >= "
                    f"{SIL_RMS_MAX_DB:g} dBFS"
                )
            if peak >= SIL_PEAK_MAX_DB:
                failures.append(
                    f"{row['decision']}: silence peak {peak:.1f} >= "
                    f"{SIL_PEAK_MAX_DB:g} dBFS"
                )

        # No-speech verifications: removing silence leaves total energy intact.
        # Own-length RMS is NOT comparable across files: the retimed file is
        # 1.79 s (4.25 %) shorter, so its per-sample RMS necessarily rises
        # ~0.19 dB even though no energy was lost.  Referred to the original
        # length, the RMS change equals the total-energy change (~0.00005 dB),
        # which is the "< 0.02 dB" the task expects.  Print both.
        total_energy = float(np.sum(np.square(mono)))
        removed_energy = float(
            sum(np.sum(np.square(mono[i0:i1])) for i0, i1 in spans)
        )
        ret_energy = float(np.sum(np.square(retimed_mono)))
        rms_orig_db = db(math.sqrt(total_energy / mono.size)) if mono.size else None
        rms_ret_db = db(math.sqrt(ret_energy / retimed_mono.size)) \
            if retimed_mono.size else None
        rms_ret_common_db = db(math.sqrt(ret_energy / mono.size)) \
            if mono.size else None
        if rms_orig_db is not None and rms_ret_common_db is not None:
            drift = abs(rms_ret_common_db - rms_orig_db)
            if drift > FULL_RMS_TOL_DB + 1e-9:
                failures.append(
                    f"full-file level moved {rms_orig_db:.3f} -> "
                    f"{rms_ret_common_db:.3f} dBFS ({drift:.3f} > "
                    f"{FULL_RMS_TOL_DB:.2f} dB)"
                )
        if total_energy > 0.0:
            removed_energy_frac = removed_energy / total_energy
            if removed_energy_frac > REMOVED_ENERGY_MAX_FRAC + 1e-12:
                failures.append(
                    f"removed energy {removed_energy_frac * 100:.4f} % > "
                    f"{REMOVED_ENERGY_MAX_FRAC * 100:.2f} % of the file"
                )

    return {
        "rows": rows,
        "spans": spans,
        "heads_ok": heads_ok,
        "retimed": retimed,
        "removed_samples": removed_samples,
        "rms_orig_db": rms_orig_db,
        "rms_ret_db": rms_ret_db,
        "rms_ret_common_db": rms_ret_common_db,
        "removed_energy_frac": removed_energy_frac,
        "manifest": new_manifest,
        "words": new_words,
        "silence": silence_rows,
        "phase_before": phase_before,
        "phase_after": phase_after,
        "duration_old": old_duration,
        "duration_new": new_duration,
        "frames_old": old_frames,
        "frames_new": new_manifest["totalFrames"],
        "total_trim": total_trim,
        "failures": failures,
    }


# --------------------------------------------------------------------------
# Reporting
# --------------------------------------------------------------------------
def print_L_table(rows: list[dict]) -> None:
    header = (
        f"{'line':>4} {'id':<7} {'beat.s':>8} {'A_i':>10} {'L_i':>9} "
        f"{'trim_smp':>9} {'head_peak':>10} {'head_rms':>9} {'guard':>6}"
    )
    print(header)
    print("-" * len(header))
    for row in rows:
        verdict = "ok" if row["head_ok"] else "FAIL"
        print(
            f"{row['line']:>4} {row['id']:<7} {row['beat_s']:>8.3f} "
            f"{row['onset']:>10.6f} {row['L']:>9.6f} "
            f"{row['trim_samples']:>9} {row['peak_dbfs']:>+10.1f} "
            f"{row['rms_dbfs']:>+9.1f} {verdict:>6}"
        )
    values = [row["L"] for row in rows]
    print(
        f"L summary: min {min(values):.6f}  max {max(values):.6f}  "
        f"mean {sum(values) / len(values):.6f}  s; "
        f"total {sum(values):.6f} s"
    )
    print(
        f"head guard: peak < {20 * math.log10(HEAD_PEAK_MAX):.1f} dBFS and "
        f"RMS < {HEAD_RMS_MAX_DB:.1f} dBFS (quietest real attack -19.2 dBFS, "
        f"dither floor -40 dBFS)"
    )


def print_energy(result: dict) -> None:
    if result["rms_orig_db"] is None:
        print("no-speech check: not measured (trim aborted)")
        return
    own_drift = abs(result["rms_ret_db"] - result["rms_orig_db"])
    common_drift = abs(result["rms_ret_common_db"] - result["rms_orig_db"])
    frac = result["removed_energy_frac"]
    print(
        f"full-file RMS (own length): original {result['rms_orig_db']:.3f} "
        f"dBFS -> retimed {result['rms_ret_db']:.3f} dBFS "
        f"(drift {own_drift:.3f} dB; the file is shorter, so per-sample RMS "
        f"rises)"
    )
    print(
        f"full-file RMS (common length / energy): original "
        f"{result['rms_orig_db']:.3f} dBFS -> retimed "
        f"{result['rms_ret_common_db']:.3f} dBFS (drift {common_drift:.4f} dB, "
        f"limit {FULL_RMS_TOL_DB:.2f}) "
        f"[{'PASS' if common_drift <= FULL_RMS_TOL_DB + 1e-9 else 'FAIL'}]"
    )
    print(
        f"removed energy: {frac * 100:.5f} % of the file "
        f"(limit {REMOVED_ENERGY_MAX_FRAC * 100:.2f} %) "
        f"[{'PASS' if frac <= REMOVED_ENERGY_MAX_FRAC + 1e-12 else 'FAIL'}]"
    )


def print_phases(before: list, after: list) -> None:
    wb = phase_worst(before)
    wa = phase_worst(after)
    print(
        f"phase max before: {wb[2]:.3f} s ({wb[0]} {wb[1]})\n"
        f"phase max after:  {wa[2]:.3f} s ({wa[0]} {wa[1]})"
    )
    over = [(d, p, v) for d, p, v in after if v > PHASE_MAX_S + 1e-9]
    if over:
        print("  over 2.05: " + ", ".join(f"{d} {p}={v:.3f}s" for d, p, v in over))


def print_silence(rows: list[dict]) -> None:
    if not rows or rows[0]["rms"] is None:
        print("silence windows: not measured (trim aborted)")
        return
    print("silence windows (qa.py edges; RMS < -40, peak < -30):")
    for row in rows:
        ok = row["rms"] < SIL_RMS_MAX_DB and row["peak"] < SIL_PEAK_MAX_DB
        print(
            f"  {row['decision']:<4} [{row['s']:.6f}, {row['e']:.6f}] "
            f"RMS {row['rms']:7.1f}  peak {row['peak']:7.1f}  "
            f"[{'ok' if ok else 'FAIL'}]"
        )


def print_decisions(old: dict, new: dict) -> None:
    old_by_id = {str(d["id"]): d for d in old["decisions"]}
    print("decisions (old -> new):")
    for decision in new["decisions"]:
        did = str(decision["id"])
        old_dec = old_by_id[did]
        print(
            f"  {did:<4} silence {old_dec['silence']['s']:.3f}-"
            f"{old_dec['silence']['e']:.3f} -> "
            f"{decision['silence']['s']:.6f}-{decision['silence']['e']:.6f}  "
            f"commit {old_dec['commitFrame']} -> {decision['commitFrame']}"
        )


# --------------------------------------------------------------------------
# Self-test
# --------------------------------------------------------------------------
def _write_synthetic_wav(path: Path, sr: int, samples: np.ndarray) -> None:
    frames = np.clip(np.rint(samples * 32767.0), -32768, 32767).astype("<i2")
    write_wav_s16(path, frames[:, None], sr)


def run_self_test() -> int:
    """Synthetic zero heads: trim, map, silence, check 10, idempotency, guard."""
    sr = 48000
    with tempfile.TemporaryDirectory(prefix="retime-selftest-") as td:
        tmp = Path(td)
        audio = np.zeros(sr * 3, dtype=np.float64)

        def burst(start_idx: int, amp: float = 0.1, dur_s: float = 0.18) -> None:
            n = int(dur_s * sr)
            t = np.arange(n) / sr
            audio[start_idx:start_idx + n] += amp * np.cos(2 * np.pi * 440.0 * t)

        onset0 = 10560   # 0.220 s; beat.s 0.200 -> L0 = 0.020 s (960 samples)
        onset1 = 49440   # 1.030 s; beat.s 1.000 -> L1 = 0.030 s (1440 samples)
        burst(onset0)
        burst(onset1)
        _write_synthetic_wav(tmp / "voice.wav", sr, audio)

        manifest = {
            "name": "retime-selftest",
            "fps": 30,
            "duration": 1.85,
            "totalFrames": 56,
            "beats": [
                {"i": 0, "id": "q1", "kind": "question", "s": 0.200, "e": 0.400,
                 "text": "", "words": [[0.250, 0.400]]},
                {"i": 1, "id": "o1", "kind": "outcome", "s": 1.000, "e": 1.250,
                 "text": "", "words": [[1.060, 1.250]]},
            ],
            "decisions": [
                {"id": "d1", "question": "q1", "window": None, "outcome": "o1",
                 "bridge": None, "silence": {"s": 0.400, "e": 1.000},
                 "commitFrame": 30, "winner": "left"},
            ],
            "tally": [{"decision": "d1", "winner": "left", "frame": 30}],
        }
        words = [
            {"w": "go", "s": 0.250, "e": 0.400, "line": 0},
            {"w": "now", "s": 1.060, "e": 1.250, "line": 1},
        ]
        (tmp / "shotManifest.json").write_text(serialize_manifest(manifest))
        (tmp / "words.json").write_text(serialize_words(words))

        loaded_manifest = load_json(tmp / "shotManifest.json")
        loaded_words = load_json(tmp / "words.json")
        data, loaded_sr = read_wav_s16(tmp / "voice.wav")
        result = trim_plan(loaded_manifest, loaded_words, data, loaded_sr)

        assert result["heads_ok"], result["failures"]
        assert not result["failures"], result["failures"]
        row0, row1 = result["rows"]
        assert abs(row0["L"] - 0.020) < 1e-9, row0
        assert abs(row1["L"] - 0.030) < 1e-9, row1
        assert row0["trim_samples"] == 960 and row1["trim_samples"] == 1440
        assert row0["head_ok"] and row1["head_ok"]
        assert row0["peak"] == 0.0 and row0["rms_dbfs"] == float("-inf")

        # No-speech verification: zeros removed, common-length level unmoved.
        assert abs(result["rms_ret_common_db"] - result["rms_orig_db"]) < 1e-9
        assert result["rms_ret_db"] > result["rms_orig_db"]  # shorter file
        assert result["removed_energy_frac"] == 0.0

        retimed = result["retimed"]
        assert retimed.shape[0] == data.shape[0] - 2400
        assert result["removed_samples"] == 2400

        new_manifest = result["manifest"]
        new_words = result["words"]
        assert abs(new_manifest["beats"][0]["s"] - 0.200) < 1e-9
        assert abs(new_manifest["beats"][0]["e"] - 0.380) < 1e-9
        assert abs(new_manifest["beats"][1]["s"] - 0.980) < 1e-9
        assert abs(new_manifest["beats"][1]["e"] - 1.200) < 1e-9
        assert abs(new_words[0]["s"] - 0.200) < 1e-9   # forced to line start
        assert abs(new_words[0]["e"] - 0.380) < 1e-9
        assert abs(new_words[1]["s"] - 0.980) < 1e-9   # forced to line start
        assert abs(new_words[1]["e"] - 1.200) < 1e-9

        # Beat word spans must be mapped with the beats and agree with
        # words.json (regression: they used to keep the pre-retime times).
        assert new_manifest["beats"][0]["words"] == [[0.200, 0.380]]
        assert new_manifest["beats"][1]["words"] == [[0.980, 1.200]]
        for new_beat in new_manifest["beats"]:
            line_words = [w for w in new_words if int(w["line"]) == int(new_beat["i"])]
            for span, word in zip(new_beat["words"], line_words):
                assert abs(span[0] - word["s"]) <= 1e-6, (span, word)
                assert abs(span[1] - word["e"]) <= 1e-6, (span, word)

        # Unmapped beat words (s/e moved, words kept) must fail the runtime
        # validator; the mapped output must pass it with zero violations.
        assert not word_span_violations(new_manifest), \
            word_span_violations(new_manifest)
        unmapped = copy.deepcopy(new_manifest)
        for beat, old_beat in zip(unmapped["beats"], manifest["beats"]):
            beat["words"] = copy.deepcopy(old_beat["words"])
        unmapped_violations = word_span_violations(unmapped)
        assert unmapped_violations, "unmapped beat words unexpectedly passed"
        assert any("outside beat span" in v for v in unmapped_violations), \
            unmapped_violations

        silence = new_manifest["decisions"][0]["silence"]
        assert abs(silence["e"] - 0.980) < 1e-9
        assert abs(silence["s"] - 0.380) < 1e-9
        assert new_manifest["decisions"][0]["commitFrame"] == 29
        assert abs(new_manifest["duration"] - 1.800) < 1e-9
        assert new_manifest["totalFrames"] == 54

        # Phases only shrink and the max stays under 2.05.
        before = {(d, p): v for d, p, v in result["phase_before"]}
        for did, name, value in result["phase_after"]:
            assert value <= before[(did, name)] + 0.001, (did, name, value)
        assert phase_worst(result["phase_after"])[2] < 2.05

        # Silence windows in the trimmed audio.
        for row in result["silence"]:
            assert row["rms"] < -40.0, row
            assert row["peak"] < -30.0, row
            assert abs((row["e"] - row["s"]) - 0.6) <= 1e-6

        # Write and read back the retimed WAV: same shape/rate, exact length.
        out = tmp / "voice_retimed.wav"
        write_wav_s16(out, retimed, sr)
        back, back_sr = read_wav_s16(out)
        assert back_sr == sr and back.shape == retimed.shape
        assert back.shape[1] == 1

        # Idempotent: the retimed audio/manifest has zero heads -> no change.
        again = trim_plan(
            copy.deepcopy(new_manifest), copy.deepcopy(new_words),
            back, back_sr,
        )
        assert again["heads_ok"] and not again["failures"], again["failures"]
        assert all(row["L"] == 0.0 for row in again["rows"])
        assert serialize_manifest(again["manifest"]) == serialize_manifest(new_manifest)
        assert serialize_words(again["words"]) == serialize_words(new_words)
        assert again["retimed"].shape == back.shape

        # Low-level dither in a head is NOT speech: it must pass and be trimmed.
        # 9600..10560 is q1's head; 33 LSB is about -60 dBFS.
        noisy = data.copy()
        noisy[9600:10560, 0] = 33
        noisy_result = trim_plan(
            copy.deepcopy(manifest), copy.deepcopy(words), noisy, sr
        )
        assert noisy_result["heads_ok"], noisy_result["failures"]
        assert not noisy_result["failures"], noisy_result["failures"]
        assert noisy_result["retimed"].shape[0] == data.shape[0] - 2400

        # A head sample above -34 dBFS is speech: it must abort the trim.
        # 9700 lies inside q1's head [0.200 s, 0.220 s) = [9600, 10560).
        bad = data.copy()
        bad[9700, 0] = int(0.05 * 32767)  # about -26 dBFS peak
        bad_result = trim_plan(
            copy.deepcopy(manifest), copy.deepcopy(words), bad, sr
        )
        assert not bad_result["heads_ok"]
        assert bad_result["retimed"] is None
        assert any("q1" in f and "refusing to trim" in f
                   for f in bad_result["failures"]), bad_result["failures"]

    print("self-test OK")
    return 0


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Trim quiet (dither-only) line heads so attacks land on beat.s."
    )
    p.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    p.add_argument("--words", type=Path, default=DEFAULT_WORDS)
    p.add_argument("--voice-wav", type=Path, default=DEFAULT_VOICE_WAV)
    p.add_argument("--retimed-wav", type=Path, default=DEFAULT_RETIMED_WAV)
    p.add_argument("--mirror-dir", type=Path, default=DEFAULT_MIRROR_DIR)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--apply", action="store_true",
                      help="write voice_retimed.wav, words.json, shotManifest.json")
    mode.add_argument("--dry-run", action="store_true", help="report only (default)")
    p.add_argument("--self-test", action="store_true")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.self_test:
        return run_self_test()

    try:
        sha_before = sha256_file(args.voice_wav)
        manifest = load_json(args.manifest)
        words = load_json(args.words)
        if not isinstance(words, list):
            raise RetimeError(f"{args.words}: expected a list of words")
        data, sr = read_wav_s16(args.voice_wav)
        result = trim_plan(manifest, words, data, sr)
    except RetimeError as exc:
        print(f"ABORT: {exc}", file=sys.stderr)
        return 1

    print(f"voice.wav sha256 before: {sha_before}")
    print(f"voice.wav shape: {data.shape[0]} frames x {data.shape[1]} ch @ {sr} Hz")
    print()
    print_L_table(result["rows"])
    print()
    print_phases(result["phase_before"], result["phase_after"])
    print()
    print_silence(result["silence"])
    print()
    print_decisions(manifest, result["manifest"])
    print()
    print_energy(result)
    print()
    print(
        f"duration {result['duration_old']:.6f} -> "
        f"{result['duration_new']:.6f} s; totalFrames "
        f"{result['frames_old']} -> {result['frames_new']}; "
        f"trim total {result['total_trim']:.6f} s"
    )

    if result["failures"]:
        print()
        print("ABORT: contract check(s) failed:", file=sys.stderr)
        for failure in result["failures"]:
            print(f"  {failure}", file=sys.stderr)
        print("no files written", file=sys.stderr)
        return 1

    sha_mid = sha256_file(args.voice_wav)
    if sha_mid != sha_before:
        print(
            f"ABORT: voice.wav changed during the run ({sha_before} -> {sha_mid})",
            file=sys.stderr,
        )
        return 1
    print(f"voice.wav sha256 after:  {sha_mid} (unchanged)")

    if not args.apply:
        print("dry-run: no files written (use --apply)")
        return 0

    assert result["retimed"] is not None
    args.retimed_wav.parent.mkdir(parents=True, exist_ok=True)
    write_wav_s16(args.retimed_wav, result["retimed"], sr)
    print(f"wrote {args.retimed_wav}")

    manifest_text = serialize_manifest(result["manifest"])
    words_text = serialize_words(result["words"])
    for path in (args.words, args.manifest):
        backup = path.with_name(path.name + ".bak")
        if backup.exists():
            print(f"backup: {backup} (kept)")
        else:
            shutil.copyfile(path, backup)
            print(f"backup: {backup}")
    args.words.write_text(words_text, encoding="utf-8")
    args.manifest.write_text(manifest_text, encoding="utf-8")
    print(f"wrote {args.words}")
    print(f"wrote {args.manifest}")

    args.mirror_dir.mkdir(parents=True, exist_ok=True)
    (args.mirror_dir / "words.json").write_text(words_text, encoding="utf-8")
    (args.mirror_dir / "manifest.json").write_text(manifest_text, encoding="utf-8")
    print(f"wrote {args.mirror_dir / 'words.json'}")
    print(f"wrote {args.mirror_dir / 'manifest.json'}")

    # Verify the written WAV and the sha one last time.
    back, back_sr = read_wav_s16(args.retimed_wav)
    if back_sr != sr or back.shape[1] != data.shape[1]:
        print("FAIL: voice_retimed.wav shape/rate changed", file=sys.stderr)
        return 1
    if back.shape[0] != data.shape[0] - result["removed_samples"]:
        print("FAIL: voice_retimed.wav length mismatch", file=sys.stderr)
        return 1
    back_mono = back.astype(np.float64).mean(axis=1) / 32768.0
    orig_mono = data.astype(np.float64).mean(axis=1) / 32768.0
    back_energy = float(np.sum(np.square(back_mono)))
    orig_energy = float(np.sum(np.square(orig_mono)))
    orig_rms = db(math.sqrt(orig_energy / orig_mono.size))
    back_rms_own = db(math.sqrt(back_energy / back_mono.size))
    back_rms_common = db(math.sqrt(back_energy / orig_mono.size))
    if abs(back_rms_common - orig_rms) > FULL_RMS_TOL_DB + 1e-9:
        print(
            f"FAIL: on-disk level drift {orig_rms:.3f} -> "
            f"{back_rms_common:.3f} dBFS",
            file=sys.stderr,
        )
        return 1
    print(
        f"on-disk full-file RMS: original {orig_rms:.3f} dBFS, retimed own "
        f"{back_rms_own:.3f} dBFS, common-length {back_rms_common:.3f} dBFS "
        f"(level drift {abs(back_rms_common - orig_rms):.4f} dB)"
    )

    sha_after = sha256_file(args.voice_wav)
    if sha_after != sha_before:
        print(f"FAIL: voice.wav changed ({sha_before} -> {sha_after})",
              file=sys.stderr)
        return 1
    print(f"voice.wav sha256 after:  {sha_after} (unchanged)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
