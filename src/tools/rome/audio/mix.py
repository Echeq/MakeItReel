# Rome audio mix v1: voice (40.176 s take) + a sparse stone-and-empire score + word-keyed SFX,
# 40.176 s @ 48 kHz stereo / pcm_s16le. Every event time is derived from
# extra/rome/voice/words.json (1-based line numbers as used in work/rome/SCRIPT.md) - nothing is hand-typed.
#
# Cue plan (all positions computed from the word timings):
#   boots on stone        lines 2, 5, 10    one footfall per 0.60 s cadence grid anchored on the line's first word
#   standard planted      line 3, "standard"  one metallic clank (shaft + hobnail tick)
#   the wall rises        line 4, "rises"     one low stone settle (sub drop + gravel grind)
#   the edict             line 7, "edict"     one parchment/scroll rustle
#   the empire splits     line 8, line start  low rumble; line 8, "splits" a soft low gong hit
#   the west              line 9, line start  distant crowd murmur (5 far voices, low-passed + hall)
#
# The music bed is built from the pack's instruments.py (pad + timpani) as two low chords (D minor -> Bb major,
# the change exactly on "Then the empire splits") with a slow 50 BPM pulse, no melody. A -12 dB voice-envelope
# duck (keyed from words.json) keeps it out of the way of speech. Mix targets, pre-master: voice peak -3 dBFS,
# SFX peak -18 dBFS (per-cue balance below), bed peak -24 dBFS; then a soft clamp and a two-pass ffmpeg
# loudnorm to -14 LUFS / -1.5 dBTP.
import json
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
PACK = os.path.join(ROOT, ".opencode", "skills", "stickman-2d3d", "templates", "audio")
sys.path.insert(0, PACK)  # read-only reuse of the pack DSP kit / instruments / SFX generators

from dsp import (SR, ns, tt, dbg, rng, lp, hp, bp, pan, st, place, fades, modal, make_ir, convolve_st,
                 integrated, momentary, true_peak, read_wav, write_wav)
import instruments as I
import sfx_gen as G

VOICE = os.path.join(ROOT, "extra", "rome", "voice", "voice.wav")
WORDS_PATH = os.path.join(ROOT, "extra", "rome", "voice", "words.json")
OUT_DIR = os.path.join(ROOT, "extra", "rome", "audio")
OUT = os.path.join(OUT_DIR, "mix.wav")
PRE = os.path.join(OUT_DIR, "_premix.wav")
CUES = os.path.join(OUT_DIR, "cues.md")
os.makedirs(OUT_DIR, exist_ok=True)

VOICE_PEAK_DB = -3.0    # voice stem peak
SFX_PEAK_DB = -18.0     # SFX stem peak (the gong is the loudest event)
BED_LUFS = -30.0        # music bed integrated loudness, unducked (its peak lands near -19 dBFS)
DUCK_DB = -12.0         # bed duck under speech (smoothed voice-envelope sidechain)
PRE_LUFS = -16.5        # premix integrated target handed to loudnorm
PRE_TP = -2.0           # premix true-peak ceiling handed to loudnorm
TARGET_I, TARGET_TP = -14.0, -1.6

# per-cue peak levels (dBFS, pre-master): the gong tops the SFX stem at -18, the rest sits under it
CUE_PEAK = {
    "boot": -24.0, "standard_clank": -25.0, "stone_settle": -23.0,
    "parchment": -27.0, "rumble": -20.0, "gong": SFX_PEAK_DB, "crowd_murmur": -31.0,
}


# ---------------------------------------------------------------- voice + words
def load_voice():
    x, sr = read_wav(VOICE)
    assert sr == SR, f"voice.wav must be 48 kHz, got {sr}"
    v = x[0] if x.shape[0] == 1 else x.mean(0)
    return v.astype(np.float64)


voice_mono = load_voice()
DUR = len(voice_mono) / SR
N = ns(DUR)
T = np.arange(N) / SR

WORDS = json.load(open(WORDS_PATH, encoding="utf-8"))
LINES = {}
for w in WORDS:
    LINES.setdefault(int(w["line"]), []).append(w)
for k in LINES:
    LINES[k].sort(key=lambda w: float(w["s"]))


def line(no1):
    """words of a 1-based script line"""
    return LINES[no1 - 1]


def word_at(no1, *cands):
    """(start, end, token) of the first of `cands` found in line no1 (1-based)"""
    for w in line(no1):
        tok = w["w"].strip(".,!?;:\"'").lower()
        for c in cands:
            if tok == c.lower():
                return float(w["s"]), float(w["e"]), w["w"]
    raise KeyError(f"{cands} not in line {no1}: {[w['w'] for w in line(no1)]}")


def line_start(no1):
    return float(line(no1)[0]["s"]), float(line(no1)[0]["e"]), line(no1)[0]["w"]


def line_end(no1):
    return float(line(no1)[-1]["e"])


def march_steps(no1, cadence=0.60):
    """footfalls on a steady cadence grid that starts on the line's first word onset"""
    t0 = line_start(no1)[0]
    t1 = line_end(no1)
    ts = []
    k = 0
    while t0 + k * cadence <= t1 + 0.02:
        ts.append(t0 + k * cadence)
        k += 1
    return ts


words_sorted = sorted(WORDS, key=lambda w: float(w["s"]))
speech = []
for w in words_sorted:
    s, e = float(w["s"]), float(w["e"])
    if speech and s - speech[-1][1] < 0.22:
        speech[-1][1] = max(speech[-1][1], e)
    else:
        speech.append([s, e])

# the voice stem, peak-normalised to -3 dBFS
voice = st(voice_mono) * (dbg(VOICE_PEAK_DB) / (np.abs(voice_mono).max() + 1e-12))
if voice.shape[1] < N:
    voice = np.pad(voice, ((0, 0), (0, N - voice.shape[1])))


# ---------------------------------------------------------------- SFX voices
def stone_step(r):
    """hobnailed sole on a worn paving stone: low body, gritty stone, hard click"""
    dur = 0.24
    t = tt(dur)
    f = r.uniform(92, 128)
    body = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.22 * np.exp(-t / 0.012))) / SR) * np.exp(-t / r.uniform(0.030, 0.048))
    grit = bp(r.standard_normal(len(t)), 850, 4000, 2) * np.exp(-t / 0.022) * 0.65
    click = hp(r.standard_normal(len(t)), 3300) * np.exp(-t / 0.0016) * 0.30
    scuff = bp(r.standard_normal(len(t)), 180, 850, 1) * np.exp(-t / 0.055) * 0.22
    return fades(body * 0.95 + grit + click + scuff, 0.001, 0.05)


def standard_clank(r):
    """the standard's iron butt and shaft rings biting into stone"""
    dur = 1.0
    t = tt(dur)
    ring = np.zeros(len(t))
    for f, a, d in [(412.0, 1.0, 0.30), (1090.0, 0.55, 0.17), (1830.0, 0.30, 0.10), (2650.0, 0.16, 0.06)]:
        ring += a * np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-t / d)
    thud = np.sin(2 * np.pi * np.cumsum(110 - 40 * np.clip(t / 0.25, 0, 1)) / SR) * np.exp(-t / 0.055)
    tick = hp(r.standard_normal(len(t)), 2600) * np.exp(-t / 0.002) * 0.45
    return fades(ring * 0.75 + thud * 0.8 + tick, 0.001, 0.18)


def stone_settle(r):
    """the wall rising: a sub drop, a gravel grind and stone dragging on stone"""
    dur = 2.4
    t = tt(dur)
    sub = np.sin(2 * np.pi * np.cumsum(54 - 18 * np.clip(t / dur, 0, 1)) / SR) * np.exp(-t / 0.55)
    grind = bp(r.standard_normal(len(t)), 120, 900, 2) * (0.5 + 0.5 * np.sin(2 * np.pi * 3.3 * t + 0.7))
    grind *= np.clip(t / 0.25, 0, 1) * np.clip((dur - t) / 0.9, 0, 1)
    gravel = np.zeros(len(t))
    for _ in range(26):                     # grains of stone seating into the course
        k = ns(r.uniform(0.0, 1.1))
        m = min(len(t), k + ns(0.03))
        g = r.standard_normal(m - k) * np.exp(-np.arange(m - k) / (0.004 * SR))
        gravel[k:m] += bp(g, 700, 3600, 1) * r.uniform(0.15, 0.5)
    return fades(sub * 0.9 + grind * 0.35 + gravel * 0.7, 0.002, 0.4)


def parchment(r):
    """unrolling a waxed edict: dry crinkle, papery swish, a small snap of the roll"""
    dur = 1.0
    n = ns(dur)
    t = np.arange(n) / SR
    swish = bp(r.standard_normal(n), 1500, 7200, 1)
    grain = np.abs(bp(r.standard_normal(n), 25, 160, 1))
    grain = grain / (grain.max() + 1e-12)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.55 * (0.45 + 0.55 * grain)
    snap = np.zeros(n)
    k = ns(r.uniform(0.35, 0.5))
    snap[k:] = hp(r.standard_normal(n - k), 1800) * np.exp(-np.arange(n - k) / (0.005 * SR)) * 0.35
    return fades(swish * env * 0.8 + snap, 0.004, 0.12)


def low_rumble(r, dur=3.4):
    n = ns(dur)
    t = np.arange(n) / SR
    z = lp(r.standard_normal(n), 85, 2) + 0.65 * lp(r.standard_normal(n), 38, 2)
    env = np.clip(t / 0.9, 0, 1) ** 1.4 * np.clip((dur - t) / 1.1, 0, 1)
    return fades(z * env, 0.05, 0.5)


def gong(r, f0=96.0, dur=3.2):
    """soft low gong: inharmonic modes, long decay, a muffled strike"""
    modes = [(f0, 1.0, 2.4), (f0 * 1.50, 0.52, 1.7), (f0 * 2.03, 0.40, 1.3),
             (f0 * 2.74, 0.24, 0.9), (f0 * 3.41, 0.14, 0.6)]
    y = modal(dur, modes, r, glide=0.008, glide_tau=0.08)
    strike = lp(r.standard_normal(ns(dur)), 900, 2) * np.exp(-np.arange(ns(dur)) / (0.02 * SR)) * 0.5
    y[: len(strike)] += strike
    return fades(y, 0.004, 0.5)


def crowd_murmur(dur):
    """distant voices beyond the frontier: five low-passed babbles, small and far"""
    r = rng(90210)
    out = np.zeros((2, ns(dur)))
    for _ in range(5):
        base = r.uniform(95, 320)
        scale = r.uniform(0.95, 1.35)
        y = G.babble(dur, r, base, scale, r.uniform(3.6, 4.8), r.uniform(0.5, 0.75), fmax=3000)
        y = lp(y, r.uniform(650, 1100), 1) * r.uniform(0.35, 1.0)
        out += pan(y, r.uniform(-0.85, 0.85))
    return fades(out, 0.55, 0.75)


# ---------------------------------------------------------------- place the SFX cues
sfx = np.zeros((2, N))
cue_rows = []     # (time, name, what, derived from, peak dBFS)
R = rng(20261206)


def add_ev(name, x, t, what, src, peak_db=None, p=0.0, trim=0.0):
    """normalise one event to its cue level, pan it, place it, and log it"""
    peak_db = CUE_PEAK[name] if peak_db is None else peak_db
    x = np.asarray(x, float)
    y = pan(x, p) if x.ndim == 1 else x
    y = y * (dbg(peak_db + trim) / (np.abs(y).max() + 1e-12))
    place(sfx, y, t, 1.0)
    cue_rows.append((float(t), name, what, src, peak_db + trim))


# boots on stone under the marching lines (2, 5, 10)
for ln in (2, 5, 10):
    for i, ts in enumerate(march_steps(ln)):
        foot = i % 2
        add_ev("boot", stone_step(R), ts,
               f"hobnailed boot on stone ({'L' if foot == 0 else 'R'})", f"line {ln} cadence grid",
               trim=0.0 if foot == 0 else -1.5, p=0.10 if foot == 0 else -0.10)

# the standard planted (line 3)
t, e, tok = word_at(3, "standard")
add_ev("standard_clank", standard_clank(R), t, "iron butt + shaft rings plant in the stone",
       f'line 3 "{tok}"', p=-0.08)

# the wall rises (line 4)
t, e, tok = word_at(4, "rises")
add_ev("stone_settle", stone_settle(R), t, "low stone settle: sub drop + gravel grind", f'line 4 "{tok}"', p=0.12)

# the edict (line 7)
t, e, tok = word_at(7, "edict")
add_ev("parchment", parchment(R), t, "edict scroll unrolled (crinkle + swish + snap)", f'line 7 "{tok}"', p=-0.14)

# the split (line 8): rumble from the line start, gong on "splits"
t0, e0, tok0 = line_start(8)
add_ev("rumble", low_rumble(R), t0, "low rumble under the empire dividing", f'line 8 "{tok0}"')
t, e, tok = word_at(8, "splits")
add_ev("gong", gong(R), t, "soft low gong hit on the split", f'line 8 "{tok}"')

# the west (line 9): distant crowd murmur for the length of the line
t0, e0, tok0 = line_start(9)
murmur_dur = line_end(9) - t0
add_ev("crowd_murmur", crowd_murmur(murmur_dur), t0,
       f"distant crowd muttering ({murmur_dur:.2f} s, low-passed)", f'line 9 "{tok0}"')

# one small stone hall for the whole SFX bus (keeps the events in the same room as the road)
ir = make_ir(2.0, 7717, pre=0.025, hf=1.25, early=[(0.011, 0.35, -0.5), (0.023, 0.28, 0.6)])
sfx = sfx * 0.88 + 0.12 * convolve_st(sfx, ir)
sfx *= dbg(SFX_PEAK_DB) / (np.abs(sfx).max() + 1e-12)


# ---------------------------------------------------------------- music bed
# two low chords, no melody: D minor until the empire splits, Bb major after it; a 50 BPM pulse underneath
CH_DM = [73.42, 110.00, 146.83, 174.61]     # D2 A2 D3 F3
CH_BB = [58.27, 87.31, 116.54, 146.83]      # Bb1 F2 Bb2 D3
split_t = line_start(8)[0]

pad = np.zeros((2, N))
pad_a = I.pad(CH_DM, split_t + 1.6, vel=0.55, r=rng(11), att=2.6, rel=2.0, warm=620.0, detune=5.0)
pad_b = I.pad(CH_BB, DUR - split_t + 0.4, vel=0.55, r=rng(12), att=2.0, rel=2.2, warm=620.0, detune=5.0)
place(pad, pad_a, 0.0, 1.0)
place(pad, pad_b, split_t, 1.0)
# the bed is levelled by loudness (a pad has a ~14 dB crest; peak-normalising it to -24 dBFS puts it
# ~20 LU under the voice and every -12 dB duck would bury it, so the bed is set by its unducked integrated level)
pad *= dbg(BED_LUFS - integrated(pad))

BEAT = 60.0 / 50.0
pulse = np.zeros((2, N))
k = 0
while 0.6 + k * 2 * BEAT < DUR - 0.4:
    tp = 0.6 + k * 2 * BEAT
    root = CH_DM[0] if tp < split_t else CH_BB[0]
    f = root * (1.0 if k % 2 == 0 else 1.5)
    x = lp(I.timpani(f, vel=0.30, r=R, dur=2.4), 380.0, 2)
    place(pulse, pan(x, 0.0), tp, 1.0)
    k += 1
pulse *= dbg((20 * np.log10(np.abs(pad).max()) - 3.0) - (20 * np.log10(np.abs(pulse).max() + 1e-12)))

bed = pad + pulse


# duck the bed -12 dB under speech: smoothed voice-envelope keyed from words.json
def duck_curve(depth=-12.0, pre=0.06, post=0.16, att=0.12, rel=0.45):
    ctrl = 1000
    nc = int(DUR * ctrl) + 2
    va = np.zeros(nc)
    for s, e in speech:
        va[max(0, int((s - pre) * ctrl)): int((e + post) * ctrl)] = 1.0
    ka, kr = 1 - np.exp(-1 / (att * ctrl)), 1 - np.exp(-1 / (rel * ctrl))
    env = np.zeros(nc)
    e0 = 0.0
    for i in range(nc):
        e0 += (va[i] - e0) * (ka if va[i] > e0 else kr)
        env[i] = e0
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl, depth * env)


duck = duck_curve(DUCK_DB)
bed_final = bed * dbg(duck)
bed_final[:, : ns(0.5)] *= np.linspace(0, 1, ns(0.5))
tail = ns(1.4)
bed_final[:, -tail:] *= np.linspace(1, 0, tail)


# ---------------------------------------------------------------- mix
def soft_clamp(x, knee=0.72):
    a = np.abs(x)
    out = x.copy()
    over = a > knee
    out[over] = np.sign(x[over]) * (knee + (1.0 - knee) * np.tanh((a[over] - knee) / (1.0 - knee)))
    return out


mix = voice + sfx + bed_final
mix[:, -ns(0.06):] *= np.linspace(1, 0, ns(0.06))
raw_peak = float(np.abs(mix).max())
raw_over = float((np.abs(mix) > 0.72).mean() * 100)
mix = soft_clamp(mix)

I0, TP0 = integrated(mix), true_peak(mix)
g = PRE_LUFS - I0
if TP0 + g > PRE_TP:
    g = PRE_TP - TP0
mix *= dbg(g)
assert np.abs(mix).max() < 0.999, f"hot premix peak {np.abs(mix).max():.3f}"

write_wav(PRE, mix, bits=24)


# ---------------------------------------------------------------- two-pass loudnorm -> mix.wav
def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


r1 = run(["ffmpeg", "-hide_banner", "-nostats", "-i", PRE, "-af",
          f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11:print_format=json", "-f", "null", "-"])
txt = r1.stderr
j = txt.rfind("{")
meas = json.loads(txt[j:txt.rfind("}") + 1])

r2 = run(["ffmpeg", "-y", "-hide_banner", "-nostats", "-i", PRE, "-af",
          (f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA=11"
           f":measured_I={meas['input_i']}:measured_LRA={meas['input_lra']}"
           f":measured_TP={meas['input_tp']}:measured_thresh={meas['input_thresh']}"
           f":offset={meas['target_offset']}:linear=true:print_format=summary"),
          "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", OUT])
if r2.returncode != 0:
    raise SystemExit("ffmpeg loudnorm failed:\n" + r2.stderr[-3000:])


# ---------------------------------------------------------------- measurements
def ebur(path):
    r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"])
    s = r.stderr
    i = s.rfind("Summary:")
    return s[i:] if i >= 0 else s[-1200:]


def probe(path):
    r = run(["ffprobe", "-v", "error", "-show_entries",
             "stream=codec_name,sample_rate,channels,sample_fmt,duration:format=duration", "-of", "json", path])
    return json.loads(r.stdout)


# stem loudness (pre-master gain, i.e. the same relative balance as the delivered mix)
Iv, Is, Ib = integrated(voice), integrated(sfx), integrated(bed_final)
gaps = np.ones(N, bool)
for s, e in speech:
    gaps[max(0, ns(s - 0.1)): min(N, ns(e + 0.15))] = False
Ib_gap = integrated(bed_final[:, gaps]) if gaps.sum() > ns(0.4) else float("-inf")
Ib_speech = integrated(bed_final[:, ~gaps])

# momentary voice-over-bed margin on spoken windows (voice vs the bed + SFX under it)
Mv, Mb = momentary(voice), momentary(bed_final + sfx)
tc = np.arange(len(Mv)) * 0.01 + 0.2
speak = np.zeros(len(tc), bool)
for w in WORDS:
    speak |= (tc >= float(w["s"]) + 0.03) & (tc <= float(w["e"]) - 0.03)
k = speak & np.isfinite(Mb) & (Mb > -70)
margin = float(np.median(Mv[k] - Mb[k])) if k.sum() > 5 else float("nan")

info = probe(OUT)
eb = ebur(OUT)

rows = sorted(cue_rows, key=lambda r: (r[0], r[1]))
L = []
w = L.append
w("# Rome - audio cue sheet")
w("")
w("Voice `extra/rome/voice/voice.wav` (48 kHz mono, 40.176 s) + word-keyed SFX + a two-chord low score.")
w("Every time below is computed from `extra/rome/voice/words.json`; no time is typed by hand.")
w("")
w("## Files")
w("| file | content |")
w("|---|---|")
w(f"| `mix.wav` | final mix, 48 kHz stereo, pcm_s16le, {N} samples = {DUR:.3f} s |")
w("| `_premix.wav` | pre-master 24-bit mix (soft-clamped, pre loudnorm) |")
w("")
w("## Levels (pre-master) and integrated loudness")
w(f"- voice peak {VOICE_PEAK_DB:.1f} dBFS, integrated {Iv:.1f} LUFS")
w(f"- SFX peak {SFX_PEAK_DB:.1f} dBFS, integrated {Is:.1f} LUFS")
w(f"- bed integrated {BED_LUFS:.1f} LUFS unducked (peak {20 * np.log10(np.abs(bed).max()):.1f} dBFS), ducked {DUCK_DB:.0f} dB under speech, delivered {Ib:.1f} LUFS "
  f"(during speech {Ib_speech:.1f}, in the pauses {Ib_gap:.1f})")
w(f"- voice - bed difference {Iv - Ib:.1f} LU; median voice-over-bed margin on spoken words {margin:.1f} LU")
w("")
w("## Cues")
w("| # | time s | frame | cue | peak dBFS | what | derived from |")
w("|---|---|---|---|---|---|---|")
for i, (t, name, what, src, lv) in enumerate(rows, 1):
    w(f"| {i} | {t:.3f} | {int(round(t * 30))} | {name} | {lv:.1f} | {what} | {src} |")
w("")
w("## Music bed")
w(f"Two low chords, no melody: D minor (D2 A2 D3 F3) from 0.0 s, Bb major (Bb1 F2 Bb2 D3) from the split at "
  f"{split_t:.3f} s; a 50 BPM soft timpani pulse every 2.4 s on root/fifth; -12 dB voice-envelope duck.")
w("")
w("## ffmpeg ebur128")
w("```")
w(eb.strip())
w("```")
open(CUES, "w", encoding="utf-8").write("\n".join(L) + "\n")

stream = info["streams"][0]
print(f"mix: {OUT}")
print(f"stream: {stream['codec_name']} {stream['sample_rate']} Hz {stream['channels']} ch {stream['sample_fmt']} "
      f"dur {float(stream['duration']):.3f} s | samples {N}")
print(f"pre-mix I {I0:.2f} LUFS TP {TP0:.2f} dBTP -> master gain {g:+.2f} dB (premix I {integrated(mix):.2f})")
print(f"measured loudnorm pass1: I {meas['input_i']} TP {meas['input_tp']} LRA {meas['input_lra']} "
      f"thresh {meas['input_thresh']} offset {meas['target_offset']}")
print(f"stems pre-master: voice {Iv:.2f} LUFS peak {VOICE_PEAK_DB} | sfx {Is:.2f} LUFS peak {SFX_PEAK_DB} | "
      f"bed {Ib:.2f} LUFS (speech {Ib_speech:.2f} / gaps {Ib_gap:.2f}) peak {20 * np.log10(np.abs(bed).max()):.1f} dBFS")
print(f"voice-to-bed: {Iv - Ib:.1f} LU (speech {Iv - Ib_speech:.1f} LU, gaps {Iv - Ib_gap:.1f} LU) | "
      f"median spoken margin voice-(bed+sfx): {margin:.1f} LU")
print(f"cues: {len(rows)}")
for t, name, what, src, lv in rows:
    print(f"  {t:7.3f}  {name:<15} {lv:6.1f} dBFS  {what}  [{src}]")
print(eb.strip())
