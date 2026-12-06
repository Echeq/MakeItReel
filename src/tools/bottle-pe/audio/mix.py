#!/usr/bin/env python3
"""bottle-pe audio mix: voice + the stickman-2d SFX layer.

Recipe for the `bottle-pe` short (1080x1920 @ 30 fps).  Inputs live under
``extra/bottle-pe/``; outputs are the pre-loudnorm working mix
``audio/mix_raw.wav`` and the delivery mix ``audio/mix.wav``.

Signal chain
------------
1. ``voice.wav`` (48 kHz mono s16) is peak-normalised to -3 dBFS.
2. The six deterministic cues built by
   ``.opencode/skills/stickman-2d/scripts/sfx.py`` are each scaled to
   -20 dBFS peak *before* summing and placed from
   ``extra/bottle-pe/shotManifest.json`` values only (never hand-typed times).
   The cue map is keyed by the beat's ``prop``:

   ==========  ==============  ==================================
   prop        sound           offset from beat.s
   ==========  ==============  ==================================
   door        door_thud       +0.05
   fountain    drip            +0.30 and +0.75 (two drops)
   machine     machine_clunk   +0.35
   bus         bus_pull        +0.10
   gate        chain_rattle    +0.20
   bottle      water_pour      +0.40, last bottle beat only
   label       water_pour      mapped, never fires (see below)
   bench       water_pour      mapped, never fires (see below)
   light       -               silent beat
   ==========  ==============  ==================================

   ``label`` and ``bench`` belong to the same water family as ``bottle`` but
   the pour is a single event: it fires only on the last beat whose ``prop``
   is ``bottle`` (b10, the drinking beat).  Firing it on the endcard too would
   put 1.2 s of pouring noise under the closing line.
3. Word gate: no cue may *start* inside ``[word.s - 0.05, word.e + 0.05]`` of
   any word of its own beat.  Every beat's speech here is near-continuous, so
   the nominal offsets land on a word; such a cue is shifted +0.15 s at a
   time until it clears, and every shift is printed.  A cue is also nudged
   +0.15 s when it would land within 100 ms of another cue of the same beat
   (two stacked drips would simply be one 6 dB louder drip).

   Consequence for this manifest: in every beat the first word starts exactly
   at ``beat.s`` and the inter-word gaps (25-50 ms) are narrower than the
   +/-50 ms pad, so no word-free start exists anywhere inside a beat.  Each of
   the 11 cues therefore clears the beat's speech and lands in the pause that
   follows its line, 1.5-2.7 s after the nominal offset.  That is the only
   placement the gate admits; the table prints the exact shift per cue, and
   the tail notes list the long cues (bus_pull, water_pour) whose audio still
   runs a little under the next line.
4. The mix is soft-clipped with a transparent knee (only above -0.45 dBFS) so
   16-bit PCM cannot overshoot full scale, then written as 48 kHz stereo s16
   (mono duplicated).
5. A real two-pass ffmpeg ``loudnorm`` targets -14 LUFS integrated and
   -1.5 dBTP: pass 1 measures (``print_format=json``), pass 2 applies the
   measured_* values with ``linear=true`` and writes ``audio/mix.wav``
   (48 kHz stereo pcm_s16le).  The result is re-measured with
   ``ebur128=peak=true`` and probed with ``ffprobe`` before the script
   reports success.

No music bed, no reverb, no third-party audio library (numpy + stdlib + ffmpeg).

Usage:
    python src/tools/bottle-pe/audio/mix.py [--name bottle-pe]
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
SFX_PEAK_DB = -20.0

# Soft-clip knee: linear below -0.45 dBFS, saturating smoothly to 0.999.
SOFT_KNEE = 0.95
SOFT_CEILING = 0.999

LOUDNORM_I = -14.0
LOUDNORM_TP = -1.5
LOUDNORM_LRA = 11.0
# Verbatim filter chain for both passes; the measured_* values of pass 1 are
# appended to this string for pass 2.
LOUDNORM_FILTER = "loudnorm=I=-14:TP=-1.5:LRA=11"

# Word gate: a cue start must clear every word window of its own beat.
WORD_PAD_S = 0.05
SHIFT_STEP_S = 0.15
# Two cues of one beat must not start closer than this (avoids doubled SFX).
CUE_SEPARATION_S = 0.10
MAX_SHIFTS = 200

# prop -> (sound, offsets from beat.s).  Order inside a beat is preserved.
CUE_MAP = {
    "door": ("door_thud", (0.05,)),
    "fountain": ("drip", (0.30, 0.75)),
    "machine": ("machine_clunk", (0.35,)),
    "bus": ("bus_pull", (0.10,)),
    "gate": ("chain_rattle", (0.20,)),
    "bottle": ("water_pour", (0.40,)),
    "label": ("water_pour", (0.40,)),
    "bench": ("water_pour", (0.40,)),
    "light": (None, ()),
}

SFX_NAMES = (
    "door_thud",
    "drip",
    "machine_clunk",
    "bus_pull",
    "chain_rattle",
    "water_pour",
)


# --------------------------------------------------------------------------
# WAV I/O: stdlib wave + numpy only (no soundfile)
# --------------------------------------------------------------------------
def read_mono(path: Path) -> tuple[np.ndarray, int, int]:
    """Read a PCM s16 WAV as float64 mono in [-1, 1).

    Returns (mono_samples, sample_rate, source_channels).  Multi-channel input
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
# ffmpeg / ffprobe helpers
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
            f"{LOUDNORM_FILTER}:print_format=json",
            "-f",
            "null",
            "-",
        ]
    )
    return last_loudnorm_json(stderr)


def loudnorm_apply(src: Path, dst: Path, measured: dict) -> dict:
    filt = (
        LOUDNORM_FILTER
        + f":measured_I={measured['input_i']}"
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
    """Return (integrated LUFS, true peak dBTP) from the ebur128 summary."""
    stderr = run_ffmpeg(
        ["-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"]
    )
    summary = stderr.rsplit("Summary:", 1)[-1]
    i_match = re.search(r"I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", summary)
    tp_match = re.search(r"Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS", summary)
    if not i_match or not tp_match:
        raise SystemExit(f"could not parse ebur128 summary:\n{summary}")
    return float(i_match.group(1)), float(tp_match.group(1))


def probe_audio(path: Path) -> dict:
    """ffprobe the delivery file and return the fields the spec pins."""
    proc = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name,sample_rate,channels,duration",
            "-of",
            "default=noprint_wrappers=1",
            str(path),
        ],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise SystemExit(f"ffprobe failed on {path}:\n{proc.stderr.strip()}")
    data = {}
    for line in proc.stdout.splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            data[key.strip()] = value.strip()
    stream = data
    return {
        "codec_name": stream.get("codec_name", ""),
        "sample_rate": int(stream.get("sample_rate", "0")),
        "channels": int(stream.get("channels", "0")),
        "duration": float(stream.get("duration", "0")),
    }


# --------------------------------------------------------------------------
# Manifest helpers
# --------------------------------------------------------------------------
def word_spans(beat: dict) -> list[tuple[float, float]]:
    """Word [s, e] pairs of a beat (manifest lists, or dicts if retimed)."""
    spans = []
    for word in beat.get("words", []):
        if isinstance(word, dict):
            spans.append((float(word["s"]), float(word["e"])))
        else:
            spans.append((float(word[0]), float(word[1])))
    return spans


def word_windows(beat: dict) -> list[tuple[float, float]]:
    """Padded word windows a cue start must stay out of."""
    return [(s - WORD_PAD_S, e + WORD_PAD_S) for s, e in word_spans(beat)]


def in_windows(t: float, windows: list[tuple[float, float]]) -> bool:
    return any(lo <= t <= hi for lo, hi in windows)


# --------------------------------------------------------------------------
# Cue placement
# --------------------------------------------------------------------------
def plan_cues(manifest: dict, sfx_durations: dict) -> list[dict]:
    """Build the cue list from manifest values only (no hand-typed times)."""
    beats = manifest["beats"]
    bottle_beats = [b for b in beats if b["prop"] == "bottle"]
    last_bottle_id = bottle_beats[-1]["id"] if bottle_beats else None

    rows: list[dict] = []
    for beat in beats:
        prop = beat["prop"]
        sound, offsets = CUE_MAP.get(prop, (None, ()))
        if sound is None:
            continue
        # Water family: one pour, on the last bottle beat only.
        if sound == "water_pour" and beat["id"] != last_bottle_id:
            continue

        windows = word_windows(beat)
        placed_here: list[float] = []

        for offset in offsets:
            nominal = float(beat["s"]) + offset
            t = nominal
            word_shifts = 0
            dedup_shifts = 0

            while True:
                if in_windows(t, windows):
                    t += SHIFT_STEP_S
                    word_shifts += 1
                    if word_shifts + dedup_shifts > MAX_SHIFTS:
                        raise SystemExit(
                            f"{beat['id']}/{sound}: no word-free start within "
                            f"{MAX_SHIFTS} shifts"
                        )
                    continue
                if any(abs(t - other) < CUE_SEPARATION_S for other in placed_here):
                    t += SHIFT_STEP_S
                    dedup_shifts += 1
                    if word_shifts + dedup_shifts > MAX_SHIFTS:
                        raise SystemExit(
                            f"{beat['id']}/{sound}: no free start within "
                            f"{MAX_SHIFTS} shifts"
                        )
                    continue
                break

            placed_here.append(t)
            rows.append(
                {
                    "beat": beat["id"],
                    "index": beat["i"],
                    "prop": prop,
                    "sound": sound,
                    "nominal": nominal,
                    "time": t,
                    "word_shifts": word_shifts,
                    "dedup_shifts": dedup_shifts,
                    "shifts": word_shifts + dedup_shifts,
                    "shift_total": t - nominal,
                    "duration": sfx_durations[sound],
                    "words": word_spans(beat),
                }
            )
    return rows


def cue_layer(rows: list[dict], sfx: dict[str, np.ndarray], n: int) -> np.ndarray:
    layer = np.zeros(n, dtype=np.float64)
    for row in rows:
        at = int(round(row["time"] * SR))
        if at < 0 or at >= n:
            raise SystemExit(
                f"{row['beat']}/{row['sound']}: cue at {row['time']:.3f}s is "
                f"outside the voice ({n / SR:.3f}s)"
            )
        cue = sfx[row["sound"]]
        m = min(cue.size, n - at)
        layer[at : at + m] += cue[:m]
    return layer


def tail_notes(rows: list[dict], manifest: dict) -> list[str]:
    """Informational: cue tails that run under another beat's words."""
    notes = []
    for row in rows:
        start = row["time"]
        end = start + row["duration"]
        for beat in manifest["beats"]:
            if beat["id"] == row["beat"]:
                continue
            for lo, hi in word_spans(beat):
                if start < hi and end > lo:
                    notes.append(
                        f"{row['beat']}/{row['sound']} tail "
                        f"[{start:.3f}, {end:.3f}) runs under {beat['id']} "
                        f"word [{lo:.3f}, {hi:.3f})"
                    )
                    break
            else:
                continue
            break
    return notes


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Mix bottle-pe voice with the stickman-2d SFX layer, enforce the "
            "word gate, and loudnorm to -14 LUFS / TP <= -1.5 dBTP."
        )
    )
    parser.add_argument(
        "--name",
        default="bottle-pe",
        help="Short name; inputs/outputs live under extra/<name>/ (default: bottle-pe).",
    )
    args = parser.parse_args(argv)
    name = args.name

    repo = Path(__file__).resolve().parents[4]
    base = repo / "extra" / name
    voice_path = base / "voice" / "voice.wav"
    manifest_path = base / "shotManifest.json"
    sfx_dir = base / "audio" / "sfx"
    raw_path = base / "audio" / "mix_raw.wav"
    out_path = base / "audio" / "mix.wav"

    for path in (voice_path, manifest_path):
        if not path.is_file():
            raise SystemExit(f"missing required input: {path}")
    for cue in SFX_NAMES:
        wav = sfx_dir / f"{cue}.wav"
        if not wav.is_file():
            raise SystemExit(
                f"missing SFX {wav} - run: "
                f"python .opencode/skills/stickman-2d/scripts/sfx.py --out {sfx_dir}"
            )

    voice, sr, voice_channels = read_mono(voice_path)
    if sr != SR:
        raise SystemExit(f"voice sample rate {sr} != {SR}")
    manifest = json.loads(manifest_path.read_text())
    beats = manifest["beats"]
    n = voice.size

    # --- voice: peak-normalise to -3 dBFS ---------------------------------
    voice_peak_before = peak_db(voice)
    voice = voice * (db_to_gain(VOICE_PEAK_DB) / max(float(np.max(np.abs(voice))), 1e-12))
    voice_peak_after = peak_db(voice)

    # --- SFX: load and scale each to -20 dBFS peak before summing ---------
    sfx: dict[str, np.ndarray] = {}
    sfx_peaks: dict[str, float] = {}
    sfx_durations: dict[str, float] = {}
    for cue in SFX_NAMES:
        data, cue_sr, _ = read_mono(sfx_dir / f"{cue}.wav")
        if cue_sr != SR:
            raise SystemExit(f"{cue}: sample rate {cue_sr} != {SR}")
        data = data * (db_to_gain(SFX_PEAK_DB) / max(float(np.max(np.abs(data))), 1e-12))
        sfx[cue] = data
        sfx_peaks[cue] = peak_db(data)
        sfx_durations[cue] = data.size / SR

    # --- plan cues from the manifest and enforce the word gate ------------
    rows = plan_cues(manifest, sfx_durations)
    if not rows:
        raise SystemExit("no cues planned - check CUE_MAP against the manifest")

    gate_failures = []
    for row in rows:
        windows = [(s - WORD_PAD_S, e + WORD_PAD_S) for s, e in row["words"]]
        if in_windows(row["time"], windows):
            gate_failures.append(row)
    if gate_failures:
        for row in gate_failures:
            print(
                f"FAIL: {row['beat']}/{row['sound']} starts at "
                f"{row['time']:.3f}s inside a word window",
                file=sys.stderr,
            )
        return 1

    layer = cue_layer(rows, sfx, n)

    # --- sum and soft-clip ------------------------------------------------
    summed = voice + layer
    summed_peak = float(np.max(np.abs(summed)))
    mix, clipped = soft_clip(summed)
    mix_peak = float(np.max(np.abs(mix)))
    write_stereo_s16(raw_path, mix, sr)

    # --- two-pass loudnorm ------------------------------------------------
    measured = loudnorm_measure(raw_path)
    applied = loudnorm_apply(raw_path, out_path, measured)
    achieved_i, achieved_tp = measure_ebur128(out_path)
    probed = probe_audio(out_path)
    if probed["sample_rate"] != SR or probed["channels"] != 2:
        raise SystemExit(f"mix.wav stream mismatch: {probed}")

    # --- report -----------------------------------------------------------
    print(f"name: {name}")
    print(
        f"voice: {voice_path.name} {voice_channels}ch {sr} Hz, "
        f"{n / sr:.3f} s, peak {voice_peak_before:.2f} -> {voice_peak_after:.2f} dBFS"
    )
    print("sfx (each scaled to -20 dBFS peak before summing):")
    for cue in SFX_NAMES:
        print(
            f"  {cue:<14} {sfx_durations[cue] * 1000:6.0f} ms  "
            f"{sfx_peaks[cue]:7.2f} dBFS peak"
        )
    print(
        f"sum peak before limiter: {gain_to_db(summed_peak):.2f} dBFS; "
        f"after: {gain_to_db(mix_peak):.2f} dBFS"
        f"{' (soft-clip engaged)' if clipped else ' (soft-clip not engaged)'}"
    )
    print()

    print(
        f"cue table  (fps {manifest['fps']:g}, word pad +/-{WORD_PAD_S * 1000:.0f} ms, "
        f"shift step {SHIFT_STEP_S * 1000:.0f} ms)"
    )
    header = (
        f"{'beat':<5} {'prop':<9} {'sound':<14} {'nominal_s':>10} "
        f"{'time_s':>9} {'shift_s':>8} {'n':>3} {'tail_s':>8}  status"
    )
    print(header)
    print("-" * len(header))
    for row in rows:
        status = "ok"
        if row["word_shifts"] or row["dedup_shifts"]:
            parts = []
            if row["word_shifts"]:
                parts.append(f"{row['word_shifts']}x word")
            if row["dedup_shifts"]:
                parts.append(f"{row['dedup_shifts']}x dedup")
            status = "SHIFTED " + ", ".join(parts)
        print(
            f"{row['beat']:<5} {row['prop']:<9} {row['sound']:<14} "
            f"{row['nominal']:>10.3f} {row['time']:>9.3f} "
            f"{row['shift_total']:>+8.2f} {row['shifts']:>3d} "
            f"{row['time'] + row['duration']:>8.3f}  {status}"
        )
    print()

    shifted = [row for row in rows if row["shifts"]]
    print(f"word-gate: {len(rows)} cue(s) checked, {len(shifted)} shifted")
    for row in shifted:
        print(
            f"  {row['beat']:<4} {row['sound']:<14} {row['nominal']:.3f} -> "
            f"{row['time']:.3f} s  (+{row['shift_total']:.2f} s, "
            f"{row['shifts']} x {SHIFT_STEP_S:.2f} s)"
        )
    if len(shifted) == len(rows):
        print(
            "  note: every beat's speech is continuous (beat.s == first word, "
            "inter-word gaps < pad), so no word-free start exists inside a "
            "beat; each cue lands in the pause after its line by construction"
        )
    print()

    notes = tail_notes(rows, manifest)
    if notes:
        print("tail notes (informational, cue audio under another beat's words):")
        for note in notes:
            print(f"  {note}")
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
    print(
        f"ffprobe: {probed['codec_name']} {probed['sample_rate']} Hz "
        f"{probed['channels']} ch {probed['duration']:.3f} s"
    )
    print()
    print(f"wrote {raw_path}")
    print(f"wrote {out_path}")

    ok = True
    checks = (
        (abs(achieved_i - LOUDNORM_I) <= 0.5, f"I {achieved_i:.2f} LUFS outside -14 +/-0.5"),
        (achieved_tp <= LOUDNORM_TP + 0.05, f"TP {achieved_tp:.2f} dBTP above -1.5"),
        (probed["codec_name"] == "pcm_s16le", f"codec {probed['codec_name']} != pcm_s16le"),
        (abs(probed["duration"] - float(manifest["duration"])) <= 0.05,
         f"duration {probed['duration']:.3f}s does not match manifest duration "
         f"{float(manifest['duration']):.3f}s"),
    )
    for passed, message in checks:
        if not passed:
            print(f"FAIL: {message}", file=sys.stderr)
            ok = False
    if not ok:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
