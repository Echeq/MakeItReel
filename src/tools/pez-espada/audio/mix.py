#!/usr/bin/env python3
"""pez-espada audio mix: voice + word-keyed sea cues + a low surf bed.

Every event time is derived from extra/pez-espada/voice/words.json (the line
index of each word), never hand-typed. Cue plan:

  line 1  "Hablemos"   a sea swell under the hook
  line 2  "espada"     an underwater whoosh as the bill fills the frame
  line 3  "golpea"     a slash: a fast broadband swoosh
  line 4  "bancos"     a bubble burst (the school scattering)
  line 5  "Calienta"   a warm shimmer (the eye's glow)
  line 6  "Por eso"    a soft sub drop (the dark)
  line 7  "flota"      a small splash
  line 8  "sol"        two gull cries
  line 9  "más largo"  a tape-measure tick
  line 10 "barcos"     a boat horn
  line 11 "quitan"     a knife chop on the slab
  line 12 "plancha"    a sizzle
  line 13 (endcard)    a closing swell

The bed is a low-passed surf loop, ducked -12 dB under speech. Two-pass ffmpeg
loudnorm to -14 LUFS / -1.5 dBTP. numpy + stdlib + ffmpeg only.

Usage:  python src/tools/pez-espada/audio/mix.py
"""

from __future__ import annotations

import json
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
SR = 48000

VOICE = os.path.join(ROOT, "extra", "pez-espada", "voice", "voice.wav")
WORDS_PATH = os.path.join(ROOT, "extra", "pez-espada", "voice", "words.json")
OUT_DIR = os.path.join(ROOT, "extra", "pez-espada", "audio")
OUT = os.path.join(OUT_DIR, "mix.wav")
PRE = os.path.join(OUT_DIR, "_premix.wav")
CUES = os.path.join(OUT_DIR, "cues.md")
os.makedirs(OUT_DIR, exist_ok=True)

VOICE_PEAK_DB = -3.0
SFX_PEAK_DB = -17.0
BED_LUFS = -34.0
DUCK_DB = -12.0
PRE_LUFS = -16.5
PRE_TP = -2.0
TARGET_I, TARGET_TP = -14.0, -1.6


def ns(t: float) -> int:
    return int(round(t * SR))


def dbg(db: float) -> float:
    return 10.0 ** (db / 20.0)


def rng(seed: int):
    return np.random.default_rng(seed)


def lp(x, f, order=2):
    """one-pole low-pass, `order` passes"""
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


def hp(x, f, order=2):
    return x - lp(x, f, order)


def bp(x, lo, hi, order=2):
    return lp(hp(x, lo, order), hi, order)


def fades(x, fin=0.004, fout=0.05):
    n = len(x)
    a, b = min(ns(fin), n), min(ns(fout), n)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def read_wav_mono(path):
    import wave

    with wave.open(path, "rb") as w:
        ch, sw, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        raw = w.readframes(n)
    assert sw == 2, "expect 16-bit PCM"
    data = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    if ch > 1:
        data = data.reshape(-1, ch).mean(axis=1)
    return data, sr


def write_wav16(path, stereo):
    import wave

    x = np.clip(stereo, -1.0, 1.0)
    pcm = (x.T * 32767.0).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def pan(x, p: float):
    """mono -> stereo, constant power pan, p in [-1, 1]"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)])


def place(buf, x, t):
    i = ns(t)
    if i >= buf.shape[1]:
        return
    n = min(x.shape[1], buf.shape[1] - i)
    buf[:, i:i + n] += x[:, :n]


def integrated_lufs(x):
    # simple K-weighted-ish integrated measure (good enough for the premix target)
    y = bp(x, 60, 12000, 1)
    p = np.mean(y ** 2)
    return -0.691 + 10 * np.log10(p + 1e-12)


# ---------------------------------------------------------------- voice
voice, sr = read_wav_mono(VOICE)
assert sr == SR, f"voice must be 48 kHz, got {sr}"
N = len(voice)
DUR = N / SR
words = json.load(open(WORDS_PATH, encoding="utf-8"))
lines = {}
for w in words:
    lines.setdefault(int(w["line"]), []).append(w)
for k in lines:
    lines[k].sort(key=lambda w: float(w["s"]))


def line_start(i1: int) -> float:
    return float(lines[i1 - 1][0]["s"])


def line_end(i1: int) -> float:
    return float(lines[i1 - 1][-1]["e"])


v = voice * (dbg(VOICE_PEAK_DB) / (np.abs(voice).max() + 1e-12))
vst = np.stack([v, v])

# ---------------------------------------------------------------- generators
R = rng(20261208)


def swell(dur, r, bright=900.0, level=1.0):
    n = ns(dur)
    t = np.arange(n) / SR
    base = lp(r.standard_normal(n), bright, 2)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.4
    return fades(base * env * level, 0.05, 0.2)


def whoosh(dur, r, f0=240, f1=1800):
    n = ns(dur)
    t = np.arange(n) / SR
    noise = r.standard_normal(n)
    lo = lp(noise, f1, 1) - lp(noise, f0, 1)
    env = np.clip(t / (dur * 0.35), 0, 1) * np.clip((dur - t) / (dur * 0.55), 0, 1)
    return fades(lo * env, 0.01, 0.12)


def splash(r, dur=0.5):
    n = ns(dur)
    t = np.arange(n) / SR
    body = hp(r.standard_normal(n), 400, 1) * np.exp(-t / 0.09)
    foam = bp(r.standard_normal(n), 1200, 6000, 1) * np.exp(-t / 0.18) * 0.6
    return fades(body + foam, 0.002, 0.12)


def bubbles(dur, r, count=9):
    n = ns(dur)
    out = np.zeros(n)
    for _ in range(count):
        i = int(r.integers(0, max(1, n - ns(0.12))))
        L = ns(0.06 + r.random() * 0.06)
        f0 = 400 + r.random() * 500
        tt = np.arange(L) / SR
        f = f0 * (1 + 3.0 * tt / (L / SR))
        out[i:i + L] += np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.03) * 0.6
    return fades(out, 0.005, 0.08)


def shimmer(dur, r):
    n = ns(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, a in ((523.25, 1.0), (659.25, 0.7), (783.99, 0.5), (1046.5, 0.3)):
        y += a * np.sin(2 * np.pi * f * t + r.random() * 3)
    y *= 0.6 + 0.4 * np.sin(2 * np.pi * 4.5 * t)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2
    return fades(y * env * 0.25, 0.03, 0.25)


def subdrop(r, dur=0.9):
    n = ns(dur)
    t = np.arange(n) / SR
    f = 70 - 34 * np.clip(t / dur, 0, 1)
    return fades(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.35), 0.005, 0.2)


def gull(r, dur=0.34):
    n = ns(dur)
    t = np.arange(n) / SR
    f = 1500 - 500 * np.clip(t / dur, 0, 1)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)
    y += bp(r.standard_normal(n), 1200, 3000, 1) * 0.15 * np.exp(-t / 0.1)
    return fades(y * 0.5, 0.005, 0.06)


def tick(r):
    n = ns(0.05)
    t = np.arange(n) / SR
    return fades(hp(r.standard_normal(n), 2600, 1) * np.exp(-t / 0.006) * 0.7, 0.001, 0.01)


def horn(r, dur=1.1):
    n = ns(dur)
    t = np.arange(n) / SR
    f = 98.0
    y = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2 * t) + 0.25 * np.sin(2 * np.pi * f * 3 * t)
    env = np.clip(t / 0.12, 0, 1) * np.clip((dur - t) / 0.45, 0, 1)
    return fades(lp(y * env, 700, 2) * 0.6, 0.01, 0.1)


def chop(r):
    n = ns(0.4)
    t = np.arange(n) / SR
    thud = np.sin(2 * np.pi * np.cumsum(90 - 40 * np.clip(t / 0.15, 0, 1)) / SR) * np.exp(-t / 0.06)
    blade = hp(r.standard_normal(n), 1800, 1) * np.exp(-t / 0.03) * 0.5
    return fades(thud + blade, 0.002, 0.08)


def sizzle(r, dur=1.0):
    n = ns(dur)
    t = np.arange(n) / SR
    y = bp(r.standard_normal(n), 2800, 9000, 1) * (0.35 + 0.65 * np.abs(np.sin(2 * np.pi * 13 * t)))
    env = np.clip(t / 0.1, 0, 1) * np.clip((dur - t) / 0.3, 0, 1)
    return fades(y * env * 0.5, 0.01, 0.1)


# ---------------------------------------------------------------- cues
sfx = np.zeros((2, N))
rows = []
CUE_PEAK = {
    "swell": -27.0, "whoosh": -24.0, "slash": -20.0, "bubbles": -26.0,
    "shimmer": -27.0, "subdrop": -23.0, "splash": -24.0, "gull": -28.0,
    "tick": -30.0, "horn": -24.0, "chop": -19.0, "sizzle": -27.0,
}


def add(name, x, t, what, src, p=0.0, trim=0.0):
    t = max(0.0, float(t))
    peak = CUE_PEAK[name] + trim
    x = np.asarray(x, dtype=np.float64)
    x = x * (dbg(peak) / (np.abs(x).max() + 1e-12))
    place(sfx, pan(x, p), t)
    rows.append((float(t), name, what, src, peak))


add("swell", swell(2.6, R, 700, 1.0), line_start(1) - 0.15, "a swell under the hook", 'line 1 "Hablemos"', -0.1)
add("whoosh", whoosh(1.2, R, 200, 1500), line_start(2) - 0.05, "underwater whoosh as the bill fills frame", 'line 2 "espada"', 0.15)
add("slash", whoosh(0.5, R, 600, 4200), line_start(3) + 0.1, "the slash: a fast broadband swoosh", 'line 3 "golpea"', -0.1)
add("bubbles", bubbles(1.1, R, 10), line_start(4), "bubble burst (the school scattering)", 'line 4 "bancos"', 0.2)
add("shimmer", shimmer(1.3, R), line_start(5), "warm shimmer (the eye's glow)", 'line 5 "Calienta"', 0.0)
add("subdrop", subdrop(R), line_start(6), "a soft sub drop (the dark)", 'line 6 "Por eso"', -0.05)
add("splash", splash(R), line_start(7), "a small splash", 'line 7 "flota"', 0.12)
add("gull", gull(R), line_start(8), "a gull cry", 'line 8 "sol"', -0.3)
add("gull", gull(R), line_start(8) + 0.35, "a second gull cry", 'line 8 "sol"', 0.35, trim=-4.0)
add("tick", tick(R), line_start(9) + 0.25, "a tape-measure tick", 'line 9 "más largo"', 0.1)
add("horn", horn(R), line_start(10), "a boat horn", 'line 10 "barcos"', -0.15)
add("chop", chop(R), line_start(11), "a knife chop on the slab", 'line 11 "quitan"', 0.18)
add("sizzle", sizzle(R), line_start(12) + 0.1, "the griddle", 'line 12 "plancha"', 0.0)
add("swell", swell(2.8, R, 650, 1.0), line_start(13) - 0.1, "a closing swell", 'line 13 endcard', 0.08)

sfx *= dbg(SFX_PEAK_DB) / (np.abs(sfx).max() + 1e-12)

# ---------------------------------------------------------------- surf bed
bed_mono = lp(R.standard_normal(N), 480, 2) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.11 * np.arange(N) / SR))
bed_mono *= dbg(BED_LUFS - integrated_lufs(bed_mono))
bed = np.stack([bed_mono, np.roll(bed_mono, 240)])

# duck the bed under speech
speech = []
for w in sorted(words, key=lambda w: float(w["s"])):
    s, e = float(w["s"]), float(w["e"])
    if speech and s - speech[-1][1] < 0.22:
        speech[-1][1] = max(speech[-1][1], e)
    else:
        speech.append([s, e])
ctrl = 1000
nc = int(DUR * ctrl) + 2
va = np.zeros(nc)
for s, e in speech:
    va[max(0, int((s - 0.06) * ctrl)): int((e + 0.16) * ctrl)] = 1.0
ka, kr = 1 - np.exp(-1 / (0.12 * ctrl)), 1 - np.exp(-1 / (0.45 * ctrl))
env = np.zeros(nc)
e0 = 0.0
for i in range(nc):
    e0 += (va[i] - e0) * (ka if va[i] > e0 else kr)
    env[i] = e0
duck = np.interp(np.arange(N) / SR, np.arange(nc) / ctrl, DUCK_DB * env)
bed = bed * dbg(duck)
bed[:, : ns(0.6)] *= np.linspace(0, 1, ns(0.6))
bed[:, -ns(1.6):] *= np.linspace(1, 0, ns(1.6))

# ---------------------------------------------------------------- mix + master
mix = vst + sfx + bed
mix[:, -ns(0.06):] *= np.linspace(1, 0, ns(0.06))


def soft_clamp(x, knee=0.72):
    a = np.abs(x)
    out = x.copy()
    over = a > knee
    out[over] = np.sign(x[over]) * (knee + (1 - knee) * np.tanh((a[over] - knee) / (1 - knee)))
    return out


mix = soft_clamp(mix)
g = PRE_LUFS - integrated_lufs(mix)
mix *= dbg(g)
peaks = np.abs(mix).max()
if peaks > 0.999:
    mix *= 0.999 / peaks
write_wav16(PRE, mix)


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


r1 = run(["ffmpeg", "-hide_banner", "-nostats", "-i", PRE, "-af",
          f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11:print_format=json", "-f", "null", "-"])
txt = r1.stderr
meas = json.loads(txt[txt.rfind("{"):txt.rfind("}") + 1])
r2 = run(["ffmpeg", "-y", "-hide_banner", "-nostats", "-i", PRE, "-af",
          (f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11"
           f":measured_I={meas['input_i']}:measured_LRA={meas['input_lra']}"
           f":measured_TP={meas['input_tp']}:measured_thresh={meas['input_thresh']}"
           f":offset={meas['target_offset']}:linear=true:print_format=summary"),
          "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", OUT])
if r2.returncode != 0:
    raise SystemExit("loudnorm failed:\n" + r2.stderr[-2000:])

eb = run(["ffmpeg", "-hide_banner", "-nostats", "-i", OUT, "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
summary = eb[eb.rfind("Summary:"):] if "Summary:" in eb else eb[-800:]

L = ["# pez-espada - audio cue sheet", "",
     f"Voice `extra/pez-espada/voice/voice.wav` (48 kHz mono, {DUR:.3f} s) + word-keyed sea cues + a low surf bed.",
     "Every time below is computed from `extra/pez-espada/voice/words.json`.", "",
     "## Cues", "", "| # | time s | frame | cue | peak dBFS | what | derived from |", "|---|---|---|---|---|---|---|"]
for i, (t, name, what, src, pk) in enumerate(sorted(rows), 1):
    L.append(f"| {i} | {t:.3f} | {int(round(t * 30))} | {name} | {pk:.1f} | {what} | {src} |")
L += ["", "## Delivery", f"- target: {TARGET_I} LUFS integrated, true peak <= {TARGET_TP} dBTP", "", "```", summary.strip(), "```", ""]
open(CUES, "w").write("\n".join(L))
print(f"mix.wav {DUR:.3f}s | {len(rows)} cues")
print(summary.strip()[-400:])
print(f"cues -> {CUES}")
