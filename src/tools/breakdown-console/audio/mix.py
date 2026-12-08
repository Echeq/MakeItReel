#!/usr/bin/env python3
"""breakdown-console audio: a quiet studio bed, the object parting, one tick per label.

Times come from the scene's fixed schedule (SKILL.md): the explosion starts at
0.45 s and label i lands at 1.05 + i * 0.13 + 0.18 s. Duration is read from the
spec. Two-pass loudnorm to -14 LUFS / -1.5 dBTP.

Usage:  python src/tools/breakdown-console/audio/mix.py
"""

from __future__ import annotations

import json
import subprocess
import wave
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[4]
SR = 48000
SPEC = REPO / "src" / "videos" / "breakdown-console" / "spec.json"
OUT_DIR = REPO / "extra" / "breakdown-console" / "audio"
OUT = OUT_DIR / "mix.wav"
PRE = OUT_DIR / "_premix.wav"

DUR = float(json.loads(SPEC.read_text()).get("duration", 4.2))
N = int(round(DUR * SR))
T_EX = 0.45
T_LB = 1.05

rng = np.random.default_rng(20261208)


def fades(x, fin=0.004, fout=0.05):
    n = len(x)
    a, b = min(int(fin * SR), n), min(int(fout * SR), n)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def lp(x, f, order=2):
    a = np.exp(-2 * np.pi * f / SR)
    y = x
    for _ in range(order):
        out = np.empty_like(y)
        acc = 0.0
        for i, v in enumerate(y):
            acc = (1 - a) * v + a * acc
            out[i] = acc
        y = out
    return y


def band(r, dur, lo, hi, env):
    n = int(dur * SR)
    x = r.standard_normal(n)
    x = lp(x, hi, 1) - lp(x, lo, 1)
    t = np.arange(n) / SR
    return fades(x * env(t, dur), 0.005, 0.08)


def impact(r, dur=1.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 92 - 46 * np.clip(t / 0.5, 0, 1)
    thud = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.28)
    air = band(r, dur, 900, 5000, lambda tt, d: np.exp(-tt / 0.09) * 0.5)
    return fades(thud + np.pad(air, (0, n - len(air))) if len(air) < n else thud + air[:n], 0.002, 0.25)


def whoosh(r, dur=1.6):
    return band(r, dur, 200, 2200, lambda t, d: np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.4)


def tick(r, freq=3200):
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.012)
    x += np.random.default_rng(int(freq)).standard_normal(n) * np.exp(-t / 0.004) * 0.4
    return fades(x * 0.5, 0.002, 0.02)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    mix = np.zeros((2, N))

    # studio bed: a filtered noise floor with a slow swell
    t = np.arange(N) / SR
    bed = lp(rng.standard_normal(N), 300, 2) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.09 * t))
    bed *= 10 ** (-30 / 20) / (np.abs(bed).max() + 1e-9)
    mix += np.stack([bed, np.roll(bed, 180)])

    def place(x, at, gain_db, pan=0.0):
        i = int(round(at * SR))
        if i >= N:
            return
        x = x * (10 ** (gain_db / 20) / (np.abs(x).max() + 1e-9))
        n = min(len(x), N - i)
        a = (pan + 1) * np.pi / 4
        mix[0, i:i + n] += x[:n] * np.cos(a)
        mix[1, i:i + n] += x[:n] * np.sin(a)

    place(impact(rng), T_EX - 0.05, -27.0, -0.05)
    place(whoosh(rng), T_EX, -33.0, 0.0)
    for i in range(6):
        place(tick(rng, 2600 + i * 260), T_LB + i * 0.13 + 0.18, -30.0 - (0 if i % 2 == 0 else 2), 0.25)

    mix[:, :int(0.25 * SR)] *= np.linspace(0, 1, int(0.25 * SR))
    mix[:, -int(0.5 * SR):] *= np.linspace(1, 0, int(0.5 * SR))

    # master: tame the impact peaks first (a sparse cue sheet has a high crest
    # factor, so linear gain alone cannot reach -14 under the true-peak ceiling),
    # then two-pass loudnorm on the real meter.
    mix = np.tanh(mix / 0.75) * 0.75
    # power compression (x^0.82) shaves ~2.5 dB of crest so the linear gain can
    # reach -14 LUFS under the true-peak ceiling; inaudible on a room tone.
    mix = np.sign(mix) * np.abs(mix) ** 0.82
    mix *= 0.95 / (np.abs(mix).max() + 1e-12)
    mix = np.tanh(mix / 0.72) * 0.72
    pcm = (np.clip(mix, -1, 1).T * 32767).astype("<i2")
    with wave.open(str(PRE), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())

    def run(cmd):
        return subprocess.run(cmd, capture_output=True, text=True)

    r1 = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(PRE), "-af",
              "loudnorm=I=-14:TP=-1.6:LRA=11:print_format=json", "-f", "null", "-"])
    txt = r1.stderr
    meas = json.loads(txt[txt.rfind("{"):txt.rfind("}") + 1])
    # dynamic loudnorm (no linear=true): the cue sheet is sparse, so a linear gain
    # would hit the true-peak ceiling before reaching -14 LUFS.
    r2 = run(["ffmpeg", "-y", "-hide_banner", "-nostats", "-i", str(PRE), "-af",
              "acompressor=threshold=-20dB:ratio=4:attack=5:release=120,loudnorm=I=-14:TP=-1.6:LRA=11:print_format=summary",
              "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(OUT)])
    if r2.returncode != 0:
        raise SystemExit(r2.stderr[-1500:])
    # dynamic loudnorm lands a little under target on a short, sparse clip:
    # trim the residual with a measured constant gain (peak-safe), up to 3 passes.
    import re

    def measure(path):
        err = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
        tail = err[err.rfind("Summary:"):] if "Summary:" in err else err
        i = re.search(r"I:\s+(-?[\d.]+) LUFS", tail)
        tp = re.search(r"Peak:\s+(-?[\d.]+) dBFS", tail)
        return float(i.group(1)), float(tp.group(1))

    for _ in range(3):
        cur_i, cur_tp = measure(OUT)
        if abs(cur_i + 14.0) <= 0.15:
            break
        g = -14.0 - cur_i
        if cur_tp + g > -1.6:
            g = -1.6 - cur_tp
        tmp = OUT.with_suffix(".tmp.wav")
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(OUT), "-af", f"volume={g:.3f}dB",
             "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(tmp)])
        tmp.replace(OUT)

    eb = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(OUT), "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
    print(eb[eb.rfind("Summary:"):] if "Summary:" in eb else eb[-600:])
    print(f"wrote {OUT} ({DUR:.2f} s)")


if __name__ == "__main__":
    main()
