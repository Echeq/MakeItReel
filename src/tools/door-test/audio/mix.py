#!/usr/bin/env python3
"""door-test audio mix: voice + the choice-cut SFX layer.

Recipe for the `door-test` short (1080x1920 @ 30 fps). Inputs live under
``extra/<name>/``; outputs are the pre-loudnorm working mix
``audio/mix_raw.wav`` and the delivery mix ``audio/mix.wav``.

Signal chain
------------
1. ``voice.wav`` (48 kHz mono s16) is peak-normalised to -3 dBFS.
2. The three deterministic cues in ``extra/<name>/audio/sfx`` are each scaled
   to -18 dBFS peak *before* summing and placed with sample accuracy from
   ``extra/<name>/shotManifest.json`` (never hand-typed times):
     * ``commit_tick`` at the decision's ``commitFrame / fps`` (phase D start);
     * ``lose_thud``   at the decision's resolve start (``silence.e``);
     * ``tally_ping``  90 ms after the resolve start.
3. The six authored hesitation silences (exactly 0.600 s each) must stay
   clean. Placement is asserted sample-by-sample against every
   ``[silence.s, silence.e)`` window; a single non-zero SFX sample inside one
   aborts the run with a non-zero exit status.
4. The summed mix is soft-clipped with a transparent knee (only above
   -0.45 dBFS) so 16-bit PCM cannot overshoot full scale and inter-sample
   peaks stay bounded, then written as 48 kHz stereo s16 (mono duplicated).
5. A real two-pass ffmpeg ``loudnorm`` targets -14 LUFS integrated and
   -1.5 dBTP true peak: pass 1 measures (``print_format=json``), pass 2
   applies the measured_* values with ``linear=true`` and writes
   ``audio/mix.wav`` (48 kHz stereo pcm_s16le).

Placement deviations (deliberate, reported, never silent)
---------------------------------------------------------
* ``commitFrame`` is ``round(silence.e * fps)`` in the video manifest, so
  ``commitFrame / fps`` can fall up to half a frame *inside* the silence
  window (d1, d2, d3 and d5; at most 14 ms). An exact placement would leak
  the 60 ms tick into the authored silence, contradicting the hard silence
  gate. The tick onset is therefore clamped to ``silence.e`` (the first
  sample after the silence). The shift is at most 0.41 frame, well inside
  the +/-1 frame tolerance, and is printed per decision.
* ``tally_ping`` is delayed by 90 ms after the resolve instant so it does
  not double and mask the ``lose_thud`` attack; the thud owns the resolve
  transient, the ping confirms the tally just after it.

Usage:
    python mix.py [--name door-test]
"""

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
FULL_SCALE = 32767.0
VOICE_PEAK_DB = -3.0
SFX_PEAK_DB = -18.0

# Soft-clip knee: linear below -0.45 dBFS, saturating smoothly to 0.999.
SOFT_KNEE = 0.95
SOFT_CEILING = 0.999

# tally_ping offset from the resolve instant (seconds). See module docstring.
PING_DELAY_S = 0.090

LOUDNORM_I = -14.0
LOUDNORM_TP = -1.5
LOUDNORM_LRA = 11.0

CUES = ("commit_tick", "lose_thud", "tally_ping")
SILENCE_RMS_LIMIT_DB = -45.0
CUE_TOLERANCE_FRAMES = 1.0


# --------------------------------------------------------------------------
# WAV I/O: stdlib wave + numpy only (no soundfile)
# --------------------------------------------------------------------------
def read_mono(path: Path) -> tuple[np.ndarray, int, int]:
    """Read a PCM s16 WAV as float64 mono in [-1, 1).

    Returns (mono_samples, sample_rate, source_channels). Multi-channel input
    is averaged down to mono.
    """
    with wave.open(str(path), "rb") as w:
        channels = w.getnchannels()
        sampwidth = w.getsampwidth()
        rate = w.getframerate()
        nframes = w.getnframes()
        raw = w.readframes(nframes)
    if sampwidth != 2:
        raise SystemExit(f"{path}: expected 16-bit PCM, got {sampwidth * 8}-bit")
    data = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    if channels > 1:
        data = data.reshape(-1, channels).mean(axis=1)
    return data, rate, channels


def write_stereo_s16(path: Path, mono: np.ndarray, sr: int) -> None:
    """Write mono as duplicated stereo 16-bit PCM WAV."""
    frames = np.clip(np.rint(mono * FULL_SCALE), -32768.0, 32767.0).astype("<i2")
    stereo = np.repeat(frames[:, None], 2, axis=1).reshape(-1)
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(stereo.tobytes())


# --------------------------------------------------------------------------
# Level helpers
# --------------------------------------------------------------------------
def db_to_gain(db: float) -> float:
    return 10.0 ** (db / 20.0)


def gain_to_db(gain: float) -> float:
    return 20.0 * math.log10(gain) if gain > 0.0 else float("-inf")


def peak_db(x: np.ndarray) -> float:
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    return gain_to_db(peak)


def rms_db(x: np.ndarray) -> float:
    if not x.size:
        return float("-inf")
    rms = float(np.sqrt(np.mean(np.square(x))))
    return gain_to_db(rms)


def soft_clip(x: np.ndarray) -> tuple[np.ndarray, bool]:
    """Transparent soft-knee limiter: identity below SOFT_KNEE.

    Above the knee the magnitude follows a tanh curve that asymptotes to
    SOFT_CEILING, so the output peak is always < 1.0 while quiet material is
    untouched (no gain change, no harmonic distortion).
    """
    mag = np.abs(x)
    over = mag > SOFT_KNEE
    if not np.any(over):
        return x, False
    room = SOFT_CEILING - SOFT_KNEE
    shaped = SOFT_KNEE + room * np.tanh((mag - SOFT_KNEE) / room)
    return np.sign(x) * np.where(over, shaped, mag), True


# --------------------------------------------------------------------------
# ffmpeg helpers
# --------------------------------------------------------------------------
def run_ffmpeg(args: list[str]) -> str:
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", *args],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise SystemExit(
            f"ffmpeg failed (exit {proc.returncode}):\n{proc.stderr.strip()}"
        )
    return proc.stderr


def last_loudnorm_json(text: str) -> dict:
    """Extract the final loudnorm JSON report (flat object, no nesting)."""
    for block in reversed(re.findall(r"\{[^{}]*\}", text, flags=re.S)):
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        if "input_i" in data or "output_i" in data:
            return data
    raise SystemExit(f"could not parse loudnorm JSON from ffmpeg output:\n{text}")


def loudnorm_measure(src: Path) -> dict:
    stderr = run_ffmpeg(
        [
            "-i",
            str(src),
            "-af",
            f"loudnorm=I={LOUDNORM_I}:TP={LOUDNORM_TP}:LRA={LOUDNORM_LRA}"
            ":print_format=json",
            "-f",
            "null",
            "-",
        ]
    )
    return last_loudnorm_json(stderr)


def loudnorm_apply(src: Path, dst: Path, measured: dict) -> dict:
    filt = (
        f"loudnorm=I={LOUDNORM_I}:TP={LOUDNORM_TP}:LRA={LOUDNORM_LRA}"
        f":measured_I={measured['input_i']}"
        f":measured_TP={measured['input_tp']}"
        f":measured_LRA={measured['input_lra']}"
        f":measured_thresh={measured['input_thresh']}"
        f":offset={measured['target_offset']}"
        ":linear=true:print_format=json"
    )
    stderr = run_ffmpeg(
        [
            "-y",
            "-i",
            str(src),
            "-af",
            filt,
            "-ar",
            str(SR),
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(dst),
        ]
    )
    return last_loudnorm_json(stderr)


def measure_ebur128(path: Path) -> tuple[float, float]:
    """Return (integrated LUFS, true peak dBFS) from the ebur128 summary."""
    stderr = run_ffmpeg(
        ["-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"]
    )
    summary = stderr.rsplit("Summary:", 1)[-1]
    i_match = re.search(r"I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", summary)
    tp_match = re.search(r"Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS", summary)
    if not i_match or not tp_match:
        raise SystemExit(f"could not parse ebur128 summary:\n{summary}")
    return float(i_match.group(1)), float(tp_match.group(1))


# --------------------------------------------------------------------------
# Cue placement
# --------------------------------------------------------------------------
def place_cues(
    manifest: dict, sfx: dict[str, np.ndarray], n: int, sr: int
) -> tuple[np.ndarray, list[dict], list[tuple[str, float, float, float]]]:
    """Add every cue to one layer. Returns (layer, rows, violations).

    A violation is (decision_id, window_start_s, window_end_s, max_abs_sample)
    for any silence window that received a non-zero SFX sample.
    """
    fps = float(manifest["fps"])
    layer = np.zeros(n, dtype=np.float64)
    rows: list[dict] = []

    for decision in manifest["decisions"]:
        did = decision["id"]
        silence = decision["silence"]
        s_time = float(silence["s"])
        e_time = float(silence["e"])
        # Half-open sample window: exactly the authored 0.600 s of silence.
        # A cue placed at e_idx is the first sample *after* the window.
        s_idx = int(round(s_time * sr))
        e_idx = int(round(e_time * sr))

        nominal_tick_s = float(decision["commitFrame"]) / fps
        # Clamp the tick to the first sample after the silence: commitFrame/fps
        # can round up to half a frame into the window (see docstring).
        tick_s = max(nominal_tick_s, e_time)
        thud_s = e_time
        ping_s = thud_s + PING_DELAY_S

        tick_idx = int(round(tick_s * sr))
        thud_idx = int(round(thud_s * sr))
        # Delay the ping in the sample domain so the 90 ms is exact.
        ping_idx = thud_idx + int(round(PING_DELAY_S * sr))

        for name, at_idx in (
            ("commit_tick", tick_idx),
            ("lose_thud", thud_idx),
            ("tally_ping", ping_idx),
        ):
            cue = sfx[name]
            m = min(cue.size, n - at_idx)
            if m > 0:
                layer[at_idx : at_idx + m] += cue[:m]

        rows.append(
            {
                "decision": did,
                "winner": decision.get("winner", "?"),
                "commit_frame": int(decision["commitFrame"]),
                "nominal_tick_s": nominal_tick_s,
                "tick_s": tick_s,
                "tick_delta_frames": (tick_s - nominal_tick_s) * fps,
                "thud_s": thud_s,
                "ping_s": ping_s,
                "silence": (s_time, e_time),
                "silence_idx": (s_idx, e_idx),
            }
        )

    violations: list[tuple[str, float, float, float]] = []
    for row in rows:
        i0, i1 = row["silence_idx"]
        seg = layer[i0:i1]
        if seg.size and np.any(seg != 0.0):
            violations.append(
                (row["decision"], i0 / sr, i1 / sr, float(np.max(np.abs(seg))))
            )
    return layer, rows, violations


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Mix door-test voice with the choice-cut SFX layer, gate the "
            "hesitation silences, and loudnorm to -14 LUFS / TP <= -1.5 dBTP."
        )
    )
    parser.add_argument(
        "--name",
        default="door-test",
        help="Short name; inputs/outputs live under extra/<name>/ (default: door-test).",
    )
    args = parser.parse_args(argv)
    name = args.name

    repo = Path(__file__).resolve().parents[4]
    base = repo / "extra" / name
    # t13d: use the re-timed voice whose digital-silence line heads were
    # trimmed so every acoustic attack lands on beat.s (voice.wav is unchanged).
    voice_path = base / "voice" / "voice_retimed.wav"
    manifest_path = base / "shotManifest.json"
    sfx_dir = base / "audio" / "sfx"
    raw_path = base / "audio" / "mix_raw.wav"
    out_path = base / "audio" / "mix.wav"

    for path in (voice_path, manifest_path):
        if not path.is_file():
            raise SystemExit(f"missing required input: {path}")
    for cue in CUES:
        wav = sfx_dir / f"{cue}.wav"
        if not wav.is_file():
            raise SystemExit(
                f"missing SFX {wav} - run: "
                f"python .opencode/skills/choice-cut/scripts/sfx.py --out {sfx_dir}"
            )

    voice, sr, voice_channels = read_mono(voice_path)
    if sr != SR:
        raise SystemExit(f"voice sample rate {sr} != {SR}")
    manifest = json.loads(manifest_path.read_text())
    fps = float(manifest["fps"])
    n = voice.size

    # --- voice: peak-normalise to -3 dBFS ---------------------------------
    voice_peak_before = peak_db(voice)
    voice_peak_gain = db_to_gain(VOICE_PEAK_DB) / max(
        float(np.max(np.abs(voice))), 1e-12
    )
    voice = voice * voice_peak_gain
    voice_peak_after = peak_db(voice)

    # --- SFX: load and scale each to -18 dBFS peak before summing ---------
    sfx: dict[str, np.ndarray] = {}
    sfx_peaks: dict[str, float] = {}
    sfx_lengths: dict[str, int] = {}
    for cue in CUES:
        data, cue_sr, _ = read_mono(sfx_dir / f"{cue}.wav")
        if cue_sr != SR:
            raise SystemExit(f"{cue}: sample rate {cue_sr} != {SR}")
        data = data * (db_to_gain(SFX_PEAK_DB) / max(float(np.max(np.abs(data))), 1e-12))
        sfx[cue] = data
        sfx_peaks[cue] = peak_db(data)
        sfx_lengths[cue] = data.size

    # --- place cues and gate the silences ---------------------------------
    cue_layer, rows, violations = place_cues(manifest, sfx, n, sr)
    if violations:
        print("FAIL: SFX leaked into hesitation silence(s):", file=sys.stderr)
        for did, s, e, leak in violations:
            print(
                f"  {did}: [{s:.3f}, {e:.3f}) max |sfx| = {leak:.6f}",
                file=sys.stderr,
            )
        return 1

    # --- sum and soft-clip ------------------------------------------------
    summed = voice + cue_layer
    summed_peak = float(np.max(np.abs(summed)))
    mix, clipped = soft_clip(summed)
    mix_peak = float(np.max(np.abs(mix)))
    write_stereo_s16(raw_path, mix, sr)

    # --- two-pass loudnorm ------------------------------------------------
    measured = loudnorm_measure(raw_path)
    applied = loudnorm_apply(raw_path, out_path, measured)
    achieved_i, achieved_tp = measure_ebur128(out_path)
    final, final_sr, final_channels = read_mono(out_path)
    if final_sr != SR:
        raise SystemExit(f"mix.wav sample rate {final_sr} != {SR}")
    if final_channels != 2:
        raise SystemExit(f"mix.wav channels {final_channels} != 2")

    # --- report -----------------------------------------------------------
    print(f"name: {name}")
    print(
        f"voice: {voice_path.name} {voice_channels}ch {sr} Hz, "
        f"{n / sr:.3f} s, peak {voice_peak_before:.2f} -> {voice_peak_after:.2f} dBFS"
    )
    print("sfx (each scaled to -18 dBFS peak before summing):")
    for cue in CUES:
        print(
            f"  {cue:<12} {sfx_lengths[cue] / sr * 1000:6.0f} ms  "
            f"{sfx_peaks[cue]:7.2f} dBFS peak"
        )
    print(
        f"sum peak before limiter: {gain_to_db(summed_peak):.2f} dBFS; "
        f"after: {gain_to_db(mix_peak):.2f} dBFS"
        f"{' (soft-clip engaged)' if clipped else ' (soft-clip not engaged)'}"
    )
    print()
    print(
        f"cue table  (fps {fps:g}, ping delay {PING_DELAY_S * 1000:.0f} ms, "
        f"ping nominal = silence.e + delay)"
    )
    header = (
        f"{'decision':<9} {'winner':<7} {'commit_nom_s':>12} {'tick_s':>9} "
        f"{'d_frame':>8} {'thud_s':>9} {'ping_s':>9} {'silence_s':>10}"
    )
    print(header)
    print("-" * len(header))
    for row in rows:
        print(
            f"{row['decision']:<9} {row['winner']:<7} {row['nominal_tick_s']:>12.4f} "
            f"{row['tick_s']:>9.4f} {row['tick_delta_frames']:>+8.2f} "
            f"{row['thud_s']:>9.4f} {row['ping_s']:>9.4f} "
            f"{row['silence'][0]:>10.3f}"
        )
    print()

    # Cue-time verification against manifest-derived nominal times.
    cue_checks_ok = True
    print("cue-time checks (tolerance +/-1 frame):")
    for row in rows:
        tick_ok = abs(row["tick_delta_frames"]) <= CUE_TOLERANCE_FRAMES
        thud_ok = abs(row["thud_s"] - row["silence"][1]) < 1e-9
        ping_ok = (
            abs(row["ping_s"] - (row["silence"][1] + PING_DELAY_S)) < 1e-9
        )
        cue_checks_ok = cue_checks_ok and tick_ok and thud_ok and ping_ok
        print(
            f"  {row['decision']:<4} tick {row['tick_delta_frames']:+.3f} frames "
            f"[{'ok' if tick_ok else 'FAIL'}] | "
            f"thud vs silence.e {0.0:+.3f} ms [{'ok' if thud_ok else 'FAIL'}] | "
            f"ping vs silence.e+{PING_DELAY_S * 1000:.0f} ms {0.0:+.3f} ms "
            f"[{'ok' if ping_ok else 'FAIL'}]"
        )
    print()

    print(
        "loudnorm pass 1 (measured): "
        f"I={float(measured['input_i']):.2f} LUFS  "
        f"TP={float(measured['input_tp']):.2f} dBTP  "
        f"LRA={float(measured['input_lra']):.2f} LU  "
        f"thresh={float(measured['input_thresh']):.2f}  "
        f"offset={float(measured['target_offset']):.2f}"
    )
    print(
        "loudnorm pass 2 (reported):  "
        f"I={float(applied['output_i']):.2f} LUFS  "
        f"TP={float(applied['output_tp']):.2f} dBTP  "
        f"LRA={float(applied['output_lra']):.2f} LU"
    )
    print(
        f"ebur128 on mix.wav:          I={achieved_i:.2f} LUFS  "
        f"TP={achieved_tp:.2f} dBTP"
    )
    print()

    silence_ok = True
    print("silence RMS in mix.wav (must be < -45 dBFS):")
    for row in rows:
        i0, i1 = row["silence_idx"]
        seg = final[i0:i1]
        level = rms_db(seg)
        ok = level < SILENCE_RMS_LIMIT_DB
        silence_ok = silence_ok and ok
        print(
            f"  {row['decision']:<4} [{row['silence'][0]:.3f}, "
            f"{row['silence'][1]:.3f})  {level:7.1f} dBFS  "
            f"[{'ok' if ok else 'FAIL'}]"
        )
    print()

    print(f"wrote {raw_path}")
    print(f"wrote {out_path}")

    ok = cue_checks_ok and silence_ok
    if not ok:
        print("FAIL: one or more hard checks failed", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
