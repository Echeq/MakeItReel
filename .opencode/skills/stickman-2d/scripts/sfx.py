#!/usr/bin/env python3
"""Synthesize the six dry SFX cues of the stickman-2d shorts.

The cues are small, dry, single-purpose transients: a door shuts, water drips,
a vending machine refuses, a bus pulls out, a chain rattles, water pours.
Everything is deliberately dry: no reverb, no music, no third-party audio
library - plain numpy DSP and the standard-library ``wave`` writer.

Output is 48 kHz mono 16-bit PCM WAV.  Noise sources use fixed-seed
``numpy.random.default_rng`` generators and no ``random`` module is touched, so
repeated runs are byte-identical (verified by ``--self-test``, md5 per file).

Usage:
    python sfx.py --out <dir>       # write the six WAVs into <dir>
    python sfx.py --self-test       # synth twice into temp dirs and verify
"""

from __future__ import annotations

import argparse
import hashlib
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 48000
FULL_SCALE = 32767.0
TWO_PI = 2.0 * np.pi


# --------------------------------------------------------------------------
# Small numpy-only DSP helpers (no scipy, no third-party audio libraries)
# --------------------------------------------------------------------------
def _n(dur: float) -> int:
    """Sample count for a duration in seconds."""
    return int(round(dur * SR))


def _t(dur: float) -> np.ndarray:
    """Time axis in seconds for a duration."""
    return np.arange(_n(dur), dtype=np.float64) / SR


def _db_to_gain(db: float) -> float:
    return 10.0 ** (db / 20.0)


def _rng(seed: int) -> np.random.Generator:
    return np.random.default_rng(seed)


def _biquad(x: np.ndarray, b: tuple, a: tuple) -> np.ndarray:
    """Direct-form I biquad; ``a[0]`` is assumed to be 1."""
    y = np.empty_like(x)
    x1 = x2 = y1 = y2 = 0.0
    b0, b1, b2 = b
    _, a1, a2 = a
    for i in range(x.size):
        xi = x[i]
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        y[i] = yi
        x2, x1 = x1, xi
        y2, y1 = y1, yi
    return y


def _lowpass_coeffs(f0: float, q: float = 0.7071067811865476) -> tuple:
    w0 = TWO_PI * f0 / SR
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / (2.0 * q)
    a0 = 1.0 + alpha
    b = ((1.0 - cw) / 2.0, 1.0 - cw, (1.0 - cw) / 2.0)
    a = (1.0, -2.0 * cw, 1.0 - alpha)
    return (b[0] / a0, b[1] / a0, b[2] / a0), (1.0, a[1] / a0, a[2] / a0)


def _highpass_coeffs(f0: float, q: float = 0.7071067811865476) -> tuple:
    w0 = TWO_PI * f0 / SR
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / (2.0 * q)
    a0 = 1.0 + alpha
    b = ((1.0 + cw) / 2.0, -(1.0 + cw), (1.0 + cw) / 2.0)
    a = (1.0, -2.0 * cw, 1.0 - alpha)
    return (b[0] / a0, b[1] / a0, b[2] / a0), (1.0, a[1] / a0, a[2] / a0)


def _lp(x: np.ndarray, f0: float, q: float = 0.7071067811865476) -> np.ndarray:
    b, a = _lowpass_coeffs(f0, q)
    return _biquad(x, b, a)


def _hp(x: np.ndarray, f0: float, q: float = 0.7071067811865476) -> np.ndarray:
    b, a = _highpass_coeffs(f0, q)
    return _biquad(x, b, a)


def _bandpass(x: np.ndarray, f_lo: float, f_hi: float) -> np.ndarray:
    """Two-pole high-pass then two-pole low-pass: a gentle 300-1200 Hz band."""
    return _lp(_hp(x, f_lo), f_hi)


def _fade_out(x: np.ndarray, seconds: float = 0.010) -> np.ndarray:
    """Raised-cosine release so the file never ends on a hard discontinuity."""
    n = min(_n(seconds), x.size)
    if n <= 1:
        return x
    ramp = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, n)))
    y = x.copy()
    y[-n:] *= ramp
    return y


def _fade_in(x: np.ndarray, seconds: float = 0.002) -> np.ndarray:
    n = min(_n(seconds), x.size)
    if n <= 1:
        return x
    ramp = 0.5 * (1.0 - np.cos(np.linspace(0.0, np.pi, n)))
    y = x.copy()
    y[:n] *= ramp
    return y


# --------------------------------------------------------------------------
# Cue synthesis (float arrays; peak normalization happens when writing)
# --------------------------------------------------------------------------
def build_door_thud() -> np.ndarray:
    """Dry door slam: 70 Hz thump with a fast decay plus a 5 ms click."""
    dur = 0.180
    t = _t(dur)
    r = _rng(0xD0017)

    # Low body: fixed 70 Hz, ~20 ms time constant so the thump dies fast.
    tone = np.sin(TWO_PI * 70.0 * t) * np.exp(-t / 0.045)
    # A touch of 140 Hz gives the slam some wood, still very short.
    tone += 0.30 * np.sin(TWO_PI * 140.0 * t) * np.exp(-t / 0.025)

    # 5 ms click: short band-limited noise burst, tapered to zero at 5 ms.
    noise = _hp(r.standard_normal(t.size), 1800.0)
    noise = _lp(noise, 6500.0)
    click = noise * np.exp(-t / 0.0015)
    click *= np.clip((0.005 - t) / 0.001, 0.0, 1.0)

    attack = np.minimum(t / 0.002, 1.0)
    x = (0.95 * tone + 0.35 * click) * attack
    return _fade_out(x, 0.010)


def build_drip() -> np.ndarray:
    """Water drip: 900 -> 400 Hz pitch chirp in 90 ms with an exponential decay."""
    dur = 0.090
    t = _t(dur)

    f_start, f_end, glide_tau = 900.0, 400.0, 0.020
    # Phase is the integral of an exponentially gliding frequency.
    span = f_start - f_end
    phase = TWO_PI * (f_end * t + span * glide_tau * (1.0 - np.exp(-t / glide_tau)))

    amp = np.minimum(t / 0.002, 1.0) * np.exp(-t / 0.030)
    x = np.sin(phase) * amp
    # A quiet octave shimmer keeps the drop from sounding like a pure beep.
    x += 0.12 * np.sin(2.0 * phase) * amp
    return _fade_out(x, 0.006)


def build_machine_clunk() -> np.ndarray:
    """Vending machine refusal: two square-ish 180 Hz bursts, 20 ms apart."""
    dur = 0.220
    t = _t(dur)
    r = _rng(0x1A0C4)

    # Square-ish tone: odd harmonics with 1/n weights (band-limited, no aliasing).
    sq = np.zeros_like(t)
    for h in (1, 3, 5, 7, 9):
        sq += np.sin(TWO_PI * 180.0 * h * t) / h
    sq /= 1.30  # keep the summed peak comfortably below 1.0

    # Burst 1 at 0 ms, burst 2 at 20 ms, each with a 2 ms attack, 40 ms decay.
    env_a = np.minimum(t / 0.002, 1.0) * np.exp(-t / 0.040)
    u = np.maximum(t - 0.020, 0.0)
    env_b = np.where(t >= 0.020, np.minimum(u / 0.002, 1.0) * np.exp(-u / 0.040), 0.0)

    # Metallic ring on each onset.
    ring = (np.sin(TWO_PI * 540.0 * t) + 0.6 * np.sin(TWO_PI * 810.0 * t))
    ring *= np.exp(-t / 0.025)

    # Hard 1 ms click at each burst onset.
    click = _hp(r.standard_normal(t.size), 3000.0)
    click *= np.exp(-t / 0.0010)
    click_b = np.zeros_like(t)
    m = t.size - _n(0.020)
    click_b[_n(0.020):] = click[:m]

    x = sq * (env_a + 0.80 * env_b) + 0.22 * ring + 0.30 * (click + 0.8 * click_b)
    return _fade_out(x, 0.012)


def build_bus_pull() -> np.ndarray:
    """Bus pulling away: 55 Hz body, slow 2 Hz ripple, then a fade."""
    dur = 0.900
    t = _t(dur)

    body = np.sin(TWO_PI * 55.0 * t) + 0.35 * np.sin(TWO_PI * 110.0 * t + 0.4)
    body += 0.12 * np.sin(TWO_PI * 165.0 * t + 1.1)

    # 2 Hz amplitude ripple starting low and opening up.
    ripple = 0.55 + 0.45 * (0.5 * (1.0 + np.sin(TWO_PI * 2.0 * t - np.pi / 2.0)))

    attack = np.minimum(t / 0.030, 1.0)
    # Release over the last 300 ms: raised cosine, zero exactly at the end.
    u = np.clip((t - (dur - 0.300)) / 0.300, 0.0, 1.0)
    release = 0.5 * (1.0 + np.cos(np.pi * u))

    x = body * ripple * attack * release
    return _fade_out(x, 0.005)


def build_chain_rattle() -> np.ndarray:
    """Chain rattle: five short noise bursts, 40-70 ms apart, each at -18 dBFS."""
    dur = 0.400
    t = _t(dur)
    r = _rng(0xC4A11)
    target = _db_to_gain(-18.0)

    # Onsets chosen so consecutive spacing is 55, 50, 45 and 65 ms.
    onsets = (0.000, 0.055, 0.105, 0.150, 0.215)
    layer = np.zeros_like(t)
    for onset in onsets:
        u = np.maximum(t - onset, 0.0)
        active = t >= onset
        noise = _hp(r.standard_normal(t.size), 2500.0)
        noise = _lp(noise, 9000.0)
        burst = noise * np.exp(-u / 0.006) * np.minimum(u / 0.0008, 1.0)
        burst = np.where(active, burst, 0.0)
        peak = float(np.max(np.abs(burst)))
        if peak > 0.0:
            burst = burst * (target / peak)
        layer += burst

    return _fade_out(layer, 0.010)


def build_water_pour() -> np.ndarray:
    """Water pour: 300-1200 Hz filtered noise, slow attack and release."""
    dur = 1.200
    t = _t(dur)
    r = _rng(0x7A7E4)

    noise = _bandpass(r.standard_normal(t.size), 300.0, 1200.0)
    # Second pass steepens the band edges without inventing a filter library.
    noise = _bandpass(noise, 300.0, 1200.0)
    noise /= max(float(np.max(np.abs(noise))), 1e-12)

    # Slow 250 ms attack.
    attack = 0.5 * (1.0 - np.cos(np.pi * np.clip(t / 0.250, 0.0, 1.0)))
    # Gentle pour texture: 1.7 Hz swell, never below 80 % of full level.
    texture = 0.90 + 0.10 * np.sin(TWO_PI * 1.7 * t)
    # 550 ms release, zero exactly at the end of the cue.
    u = np.clip((t - (dur - 0.550)) / 0.550, 0.0, 1.0)
    release = 0.5 * (1.0 + np.cos(np.pi * u))

    x = noise * attack * texture * release
    return _fade_out(x, 0.005)


CUES = (
    {
        "name": "door_thud",
        "build": build_door_thud,
        "duration": 0.180,
        "target_peak_db": -6.0,
    },
    {
        "name": "drip",
        "build": build_drip,
        "duration": 0.090,
        "target_peak_db": -14.0,
    },
    {
        "name": "machine_clunk",
        "build": build_machine_clunk,
        "duration": 0.220,
        "target_peak_db": -8.0,
    },
    {
        "name": "bus_pull",
        "build": build_bus_pull,
        "duration": 0.900,
        "target_peak_db": -6.0,
    },
    {
        "name": "chain_rattle",
        "build": build_chain_rattle,
        "duration": 0.400,
        "target_peak_db": -18.0,
    },
    {
        "name": "water_pour",
        "build": build_water_pour,
        "duration": 1.200,
        "target_peak_db": -12.0,
    },
)


# --------------------------------------------------------------------------
# WAV writing / reading
# --------------------------------------------------------------------------
def _write_wav(path: Path, x: np.ndarray, peak_db: float) -> None:
    peak = float(np.max(np.abs(x)))
    if not np.isfinite(peak) or peak <= 0.0:
        raise RuntimeError(f"{path.name}: empty or invalid signal")
    x = x * (_db_to_gain(peak_db) / peak)
    frames = np.clip(np.rint(x * FULL_SCALE), -32768.0, 32767.0).astype("<i2")

    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(frames.tobytes())


def _wav_stats(path: Path) -> dict:
    with wave.open(str(path), "rb") as w:
        channels = w.getnchannels()
        sampwidth = w.getsampwidth()
        rate = w.getframerate()
        nframes = w.getnframes()
        comptype = w.getcomptype()
        raw = w.readframes(nframes)

    data = np.frombuffer(raw, dtype="<i2").astype(np.float64)
    peak = float(np.max(np.abs(data))) / 32768.0 if data.size else 0.0
    peak_db = float(20.0 * np.log10(peak)) if peak > 0.0 else float("-inf")
    payload = path.read_bytes()
    return {
        "channels": channels,
        "sampwidth": sampwidth,
        "sample_rate": rate,
        "nframes": nframes,
        "comptype": comptype,
        "duration": nframes / float(rate),
        "peak": peak,
        "peak_db": peak_db,
        "md5": hashlib.md5(payload).hexdigest(),
        "sha256": hashlib.sha256(payload).hexdigest(),
    }


def synth_all(out_dir: Path) -> list:
    """Render every cue into ``out_dir`` and return per-cue stats."""
    out_dir.mkdir(parents=True, exist_ok=True)
    rows = []
    for cue in CUES:
        path = out_dir / f"{cue['name']}.wav"
        _write_wav(path, cue["build"](), cue["target_peak_db"])
        rows.append({"name": cue["name"], "path": path, **_wav_stats(path)})
    return rows


# --------------------------------------------------------------------------
# Reporting
# --------------------------------------------------------------------------
def _print_table(rows: list, show_hash: bool = False) -> None:
    if show_hash:
        print(
            f"{'cue':<14} {'duration_s':>10} {'frames':>7} {'peak_dBFS':>10} "
            f"{'md5':>32}  path"
        )
    else:
        print(f"{'cue':<14} {'duration_s':>10} {'frames':>7} {'peak_dBFS':>10}  path")
    for row in rows:
        line = (
            f"{row['name']:<14} {row['duration']:>10.3f} {row['nframes']:>7} "
            f"{row['peak_db']:>10.2f}"
        )
        if show_hash:
            line += f" {row['md5']:>32}"
        print(f"{line}  {row['path']}")


# --------------------------------------------------------------------------
# Self-test
# --------------------------------------------------------------------------
def run_self_test() -> int:
    failures = []

    def check(ok: bool, message: str) -> None:
        if not ok:
            failures.append(message)

    with tempfile.TemporaryDirectory(prefix="stickman2d-sfx-a-") as tmp_a, \
            tempfile.TemporaryDirectory(prefix="stickman2d-sfx-b-") as tmp_b:
        rows_a = synth_all(Path(tmp_a))
        rows_b = synth_all(Path(tmp_b))
        by_name_b = {row["name"]: row for row in rows_b}

        for cue, row in zip(CUES, rows_a):
            name = cue["name"]
            other = by_name_b[name]

            check(row["channels"] == 1, f"{name}: channels {row['channels']} != 1")
            check(row["sampwidth"] == 2, f"{name}: sample width {row['sampwidth']} bytes != 2")
            check(row["sample_rate"] == SR, f"{name}: sample rate {row['sample_rate']} != {SR}")
            check(row["comptype"] == "NONE", f"{name}: compression {row['comptype']!r} != PCM")
            check(row["nframes"] == _n(cue["duration"]),
                  f"{name}: {row['nframes']} frames != {_n(cue['duration'])}")
            check(row["peak_db"] < -0.1, f"{name}: peak at/over full scale")
            check(
                abs(row["peak_db"] - cue["target_peak_db"]) <= 0.75,
                f"{name}: peak {row['peak_db']:.2f} dBFS not within 0.75 dB "
                f"of {cue['target_peak_db']:.2f}",
            )
            check(
                row["md5"] == other["md5"],
                f"{name}: non-deterministic output ({row['md5']} vs {other['md5']})",
            )

        _print_table(rows_a, show_hash=True)

        if failures:
            print("", file=sys.stderr)
            for failure in failures:
                print(f"FAIL: {failure}", file=sys.stderr)
            print(f"self-test: FAILED ({len(failures)} issue(s))", file=sys.stderr)
            return 1

        print("determinism: OK (all six WAVs byte-identical across two runs, md5)")
        print(f"format: OK ({SR} Hz, mono, 16-bit PCM for all six cues)")
        print("self-test: OK")
        return 0


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------
def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Synthesize door_thud, drip, machine_clunk, bus_pull, chain_rattle "
            "and water_pour as 48 kHz mono 16-bit PCM WAVs with fixed-seed "
            "numpy noise."
        )
    )
    parser.add_argument(
        "--out",
        metavar="DIR",
        help="Output directory for the six WAV files (required unless --self-test).",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Synthesize twice into temp dirs, verify specs and determinism, print a table.",
    )
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_test()

    if not args.out:
        parser.error("--out DIR is required (or pass --self-test)")

    rows = synth_all(Path(args.out))
    _print_table(rows)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
