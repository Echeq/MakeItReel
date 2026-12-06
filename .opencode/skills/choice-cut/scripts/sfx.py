#!/usr/bin/env python3
"""Synthesize the three dry SFX cues of the flat 2D "choice" reel.

The cues belong to a graphic choice shot: a cursor commits to one of two
doors (``commit_tick``), the loser is punished (``lose_thud``) and the tally
increments (``tally_ping``).  Everything is deliberately small and dry: no
reverb, no music, no clipping.

Output is 48 kHz mono 16-bit PCM WAV written through the standard-library
``wave`` module.  Noise sources use fixed-seed ``numpy.random.default_rng``
generators, so repeated runs are byte-identical.

Usage:
    python sfx.py --out <dir>       # write the three WAVs into <dir>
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


def _fade_out(x: np.ndarray, seconds: float = 0.010) -> np.ndarray:
    """Raised-cosine release so the file never ends on a hard discontinuity."""
    n = min(_n(seconds), x.size)
    if n <= 1:
        return x
    ramp = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, n)))
    y = x.copy()
    y[-n:] *= ramp
    return y


# --------------------------------------------------------------------------
# Cue synthesis (float arrays; peak normalization happens when writing)
# --------------------------------------------------------------------------
def build_commit_tick() -> np.ndarray:
    """Hard, tiny click: band-limited noise burst + short 1.5 kHz transient."""
    dur = 0.060
    t = _t(dur)
    r = _rng(0x0C0117)

    # Band-limited noise burst around 2.6-7 kHz with a ~5 ms exponential decay.
    noise = _hp(r.standard_normal(t.size), 2600.0)
    noise = _lp(noise, 7000.0)
    noise *= np.exp(-t / 0.0045)

    # Initial click transient in the 1-2 kHz range, very fast decay.
    click = np.sin(TWO_PI * 1550.0 * t) * np.exp(-t / 0.0018)

    x = 0.55 * noise + 0.95 * click
    return _fade_out(x, 0.008)


def build_lose_thud() -> np.ndarray:
    """Low dry impact: 120 -> 55 Hz sine sweep + filtered noise body."""
    dur = 0.350
    t = _t(dur)
    r = _rng(0x7A0D55)

    # Fast exponential pitch drop.  Phase is the integral of the frequency.
    f_start, f_end, drop_tau = 120.0, 55.0, 0.045
    span = f_start - f_end
    phase = TWO_PI * (f_end * t + span * drop_tau * (1.0 - np.exp(-t / drop_tau)))
    tone = np.sin(phase) * np.exp(-t / 0.090)

    # Filtered noise body: remove rumble, keep a short low-mid "thump".
    body = _hp(r.standard_normal(t.size), 35.0)
    body = _lp(body, 260.0)
    body *= np.exp(-t / 0.080)

    attack = np.minimum(t / 0.003, 1.0)
    x = (tone + 0.60 * body) * attack
    return _fade_out(x, 0.015)


def build_tally_ping() -> np.ndarray:
    """Bright short ping: two partials, 2 ms attack, ~120 ms exponential decay."""
    dur = 0.250
    t = _t(dur)

    f1 = 1568.0
    f2 = 2093.0 * 1.005  # slightly sharp against the root partial
    attack = np.minimum(t / 0.002, 1.0)
    decay = np.exp(-t / 0.120)

    x = (np.sin(TWO_PI * f1 * t) + 0.45 * np.sin(TWO_PI * f2 * t)) * attack * decay
    return _fade_out(x, 0.012)


CUES = (
    {
        "name": "commit_tick",
        "build": build_commit_tick,
        "target_peak_db": -6.0,
        "min_dur": 0.010,
        "max_dur": 0.080,
    },
    {
        "name": "lose_thud",
        "build": build_lose_thud,
        "target_peak_db": -6.0,
        "min_dur": 0.100,
        "max_dur": 0.400,
    },
    {
        "name": "tally_ping",
        "build": build_tally_ping,
        "target_peak_db": -8.0,
        "min_dur": 0.100,
        "max_dur": 0.300,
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
    return {
        "channels": channels,
        "sampwidth": sampwidth,
        "sample_rate": rate,
        "nframes": nframes,
        "comptype": comptype,
        "duration": nframes / float(rate),
        "peak": peak,
        "peak_db": peak_db,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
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
        print(f"{'cue':<12} {'duration_s':>10} {'peak_dBFS':>10} {'sha256':>12}  path")
    else:
        print(f"{'cue':<12} {'duration_s':>10} {'peak_dBFS':>10}  path")
    for row in rows:
        line = f"{row['name']:<12} {row['duration']:>10.3f} {row['peak_db']:>10.2f}"
        if show_hash:
            line += f" {row['sha256'][:12]:>12}"
        print(f"{line}  {row['path']}")


# --------------------------------------------------------------------------
# Self-test
# --------------------------------------------------------------------------
def run_self_test() -> int:
    failures = []

    def check(ok: bool, message: str) -> None:
        if not ok:
            failures.append(message)

    with tempfile.TemporaryDirectory(prefix="choice-cut-sfx-a-") as tmp_a, \
            tempfile.TemporaryDirectory(prefix="choice-cut-sfx-b-") as tmp_b:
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
            check(row["nframes"] > 0, f"{name}: empty file")

            check(
                cue["min_dur"] <= row["duration"] < cue["max_dur"],
                f"{name}: duration {row['duration']:.3f}s outside "
                f"[{cue['min_dur']:.3f}, {cue['max_dur']:.3f})",
            )
            check(
                abs(row["peak_db"] - cue["target_peak_db"]) <= 0.75,
                f"{name}: peak {row['peak_db']:.2f} dBFS not within 0.75 dB "
                f"of {cue['target_peak_db']:.2f}",
            )
            check(row["peak_db"] < -0.1, f"{name}: peak {row['peak_db']:.2f} dBFS is at/over full scale")

            check(
                row["sha256"] == other["sha256"],
                f"{name}: non-deterministic output ({row['sha256'][:12]} vs {other['sha256'][:12]})",
            )

        _print_table(rows_a, show_hash=True)

        if failures:
            print("", file=sys.stderr)
            for failure in failures:
                print(f"FAIL: {failure}", file=sys.stderr)
            print(f"self-test: FAILED ({len(failures)} issue(s))", file=sys.stderr)
            return 1

        print("determinism: OK (all three WAVs byte-identical across two runs)")
        print("self-test: OK")
        return 0


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------
def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Synthesize commit_tick, lose_thud and tally_ping as 48 kHz mono "
            "16-bit PCM WAVs with fixed-seed numpy noise."
        )
    )
    parser.add_argument(
        "--out",
        metavar="DIR",
        help="Output directory for the three WAV files (required unless --self-test).",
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
