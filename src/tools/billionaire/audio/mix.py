# Billionaire audio mix: voice (39.744 s take) + word-keyed SFX + one low pad.
# Every event time is derived from extra/billionaire/voice/words.json (1-based line numbers as used in
# work/billionaire/VOICE.txt) — nothing is hand-typed. Cue plan:
#   phone buzz          line 1  "teléfono"   he wakes to it, it dies as he answers
#   cloth / suit        line 2  "traje"      the pressed suit comes off the rail
#   rotor               line 3  line span    blades + turbine under the whole take-off line
#   cabin hum           lines 4-5            the jet's low drone while he and the dog are seated
#   dog collar          line 5  "perro"      two small metal ticks
#   pen on paper        line 6  "firma"      a scratch that keeps going
#   dry barrel          line 7  "bolígrafo"  the same scratch, and it dies mid-stroke
#   ignition            line 8  "arranca"    starter cranks, the engine catches
#   splash              line 9  "piscina"    he goes in still dressed
#   drone whine         line 10 "dron"       four rotors, small and close
#   mattress + blanket  line 12 "salta"/"sitio"  the dog lands, he makes room
# The bed is one warm pad (A minor -> F major on the dive) with a 52 BPM pulse, ducked -12 dB under speech.
import json
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
PACK = os.path.join(ROOT, ".opencode", "skills", "stickman-2d3d", "templates", "audio")
sys.path.insert(0, PACK)

from dsp import (SR, ns, tt, dbg, rng, lp, hp, bp, pan, st, place, fades, modal, make_ir, convolve_st,
                 integrated, momentary, true_peak, read_wav, write_wav)
import instruments as I
import sfx_gen as G

VOICE = os.path.join(ROOT, "extra", "billionaire", "voice", "voice.wav")
WORDS_PATH = os.path.join(ROOT, "extra", "billionaire", "voice", "words.json")
OUT_DIR = os.path.join(ROOT, "extra", "billionaire", "audio")
OUT = os.path.join(OUT_DIR, "mix.wav")
PRE = os.path.join(OUT_DIR, "_premix.wav")
CUES = os.path.join(OUT_DIR, "cues.md")
os.makedirs(OUT_DIR, exist_ok=True)

VOICE_PEAK_DB = -3.0
SFX_PEAK_DB = -17.0
BED_LUFS = -31.0
DUCK_DB = -12.0
PRE_LUFS = -16.5
PRE_TP = -2.0
TARGET_I, TARGET_TP = -14.0, -1.6

CUE_PEAK = {
    "phone": -26.0, "cloth": -30.0, "rotor": -25.0, "cabin": -30.0, "collar": -27.0,
    "pen": -27.0, "dry": -25.0, "ignition": -22.0, "splash": SFX_PEAK_DB, "drone": -27.0,
    "mattress": -25.0, "blanket": -29.0,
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

WORDS = json.load(open(WORDS_PATH, encoding="utf-8"))
# edge-tts words carry no line index: reconstruct it from VOICE.txt, one line per row, in order
VOICE_LINES = [ln.split() for ln in open(os.path.join(ROOT, "work", "billionaire", "VOICE.txt"), encoding="utf-8") if ln.strip()]
assert sum(len(x) for x in VOICE_LINES) == len(WORDS), (
    f"VOICE.txt has {sum(len(x) for x in VOICE_LINES)} words, words.json has {len(WORDS)}")
LINES = {}
k = 0
for li, toks in enumerate(VOICE_LINES):
    LINES[li] = WORDS[k:k + len(toks)]
    k += len(toks)
for li in LINES:
    LINES[li].sort(key=lambda w: float(w["s"]))


def line(no1):
    return LINES[no1 - 1]


def word_at(no1, *cands):
    for w in line(no1):
        tok = w["w"].strip(".,!?;:\"'").lower()
        for c in cands:
            if tok == c.lower():
                return float(w["s"]), float(w["e"]), w["w"]
    raise KeyError(f"{cands} not in line {no1}: {[w['w'] for w in line(no1)]}")


def line_start(no1):
    return float(line(no1)[0]["s"])


def line_end(no1):
    return float(line(no1)[-1]["e"])


words_sorted = sorted(WORDS, key=lambda w: float(w["s"]))
speech = []
for w in words_sorted:
    s, e = float(w["s"]), float(w["e"])
    if speech and s - speech[-1][1] < 0.22:
        speech[-1][1] = max(speech[-1][1], e)
    else:
        speech.append([s, e])

voice = st(voice_mono) * (dbg(VOICE_PEAK_DB) / (np.abs(voice_mono).max() + 1e-12))
if voice.shape[1] < N:
    voice = np.pad(voice, ((0, 0), (0, N - voice.shape[1])))


# ---------------------------------------------------------------- SFX generators
def phone_buzz(r, dur=1.5):
    """a phone on a nightstand: low motor buzz, 2 Hz tremolo, a small glass tick when it starts"""
    n = ns(dur)
    t = np.arange(n) / SR
    car = 196.0 * np.sin(2 * np.pi * 196 * t) + 0.35 * np.sin(2 * np.pi * 392 * t)
    trem = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 2.0 * t))
    body = lp(car * trem, 900, 2)
    body += bp(r.standard_normal(n), 180, 1100, 2) * 0.18 * trem
    env = np.clip(t / 0.02, 0, 1) * np.clip((dur - t) / 0.35, 0, 1)
    tick = np.zeros(n)
    tick[: ns(0.05)] = hp(r.standard_normal(ns(0.05)), 3000) * np.exp(-np.arange(ns(0.05)) / (0.004 * SR))
    return fades(body * env * 0.9 + tick * 0.5, 0.002, 0.05)


def cloth(r, dur=0.5):
    """a pressed suit lifted off a rail: a papery cloth swish with a coat hanger tick"""
    n = ns(dur)
    t = np.arange(n) / SR
    sw = bp(r.standard_normal(n), 900, 5200, 1)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2
    tick = np.zeros(n)
    k = ns(r.uniform(0.18, 0.3))
    tick[k:] = hp(r.standard_normal(n - k), 2600) * np.exp(-np.arange(n - k) / (0.006 * SR)) * 0.4
    return fades(sw * env * 0.7 + tick, 0.01, 0.12)


def rotor(r, dur):
    """blades and turbine: a 17 Hz thump train over a band-limited roar"""
    n = ns(dur)
    t = np.arange(n) / SR
    blade = np.zeros(n)
    per = 1 / 17.0
    for k in range(int(dur / per) + 1):
        i0 = ns(k * per)
        if i0 >= n:
            break
        L = min(n - i0, ns(0.16))
        tt_ = np.arange(L) / SR
        blade[i0:i0 + L] += np.sin(2 * np.pi * np.cumsum(58 - 20 * np.clip(tt_ / 0.16, 0, 1)) / SR) * np.exp(-tt_ / 0.05)
    roar = bp(r.standard_normal(n), 120, 2400, 2) * 0.5
    whine = np.sin(2 * np.pi * 640 * t) * 0.05
    env = np.clip(t / 0.5, 0, 1) * np.clip((dur - t) / 0.7, 0, 1)
    return fades((blade * 0.9 + roar + whine) * env, 0.05, 0.5)


def cabin(dur, r):
    """the jet in cruise: a low tonal drone with a slow sway"""
    n = ns(dur)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 74 * t) * 0.6 + np.sin(2 * np.pi * 111 * t) * 0.3
    y += lp(r.standard_normal(n), 260, 2) * 0.5
    y *= 0.8 + 0.2 * np.sin(2 * np.pi * 0.31 * t)
    return fades(y, 1.2, 1.4)


def pen_scratch(r, dur, dies=False):
    """nib on paper: 11 Hz strokes of high band noise; `dies` cuts the energy away mid-stroke"""
    n = ns(dur)
    t = np.arange(n) / SR
    strokes = (0.5 + 0.5 * np.sin(2 * np.pi * 11 * t)) ** 2
    y = bp(r.standard_normal(n), 2200, 7600, 1) * strokes
    if dies:
        y *= np.clip(1 - (t / dur) ** 1.6, 0, 1)
    else:
        y *= np.clip(t / 0.08, 0, 1) * np.clip((dur - t) / 0.12, 0, 1)
    return fades(y, 0.004, 0.05)


def ignition(r, dur=1.9):
    """a starter cranking, then the engine catching and settling to idle"""
    n = ns(dur)
    t = np.arange(n) / SR
    crank = np.zeros(n)
    per = 1 / 6.2
    for k in range(int(0.9 / per)):
        i0 = ns(k * per)
        L = min(n - i0, ns(0.12))
        tt_ = np.arange(L) / SR
        crank[i0:i0 + L] += np.sin(2 * np.pi * 96 * tt_) * np.exp(-tt_ / 0.035)
    crank *= np.clip(1 - t / 1.0, 0, 1)
    catch = np.zeros(n)
    k0 = ns(0.92)
    tt_ = np.arange(n - k0) / SR
    f = 42 + 58 * np.clip(tt_ / 0.55, 0, 1)
    catch[k0:] = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt_ / 0.9)
    catch[k0:] += lp(r.standard_normal(n - k0), 420, 2) * np.exp(-tt_ / 0.5) * 0.7
    return fades((crank * 0.8 + catch) * np.clip(t / 0.02, 0, 1), 0.004, 0.25)


def drone_whine(r, dur=1.5):
    """a quadcopter: four close rotors beating against each other"""
    n = ns(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f in (212.0, 219.0, 227.0, 235.0):
        y += np.sin(2 * np.pi * f * t + r.uniform(0, 6.28))
    y = y * (0.55 + 0.45 * np.sin(2 * np.pi * 27 * t))
    y += hp(r.standard_normal(n), 3000) * 0.12
    env = np.clip(t / 0.25, 0, 1) * np.clip((dur - t) / 0.3, 0, 1)
    return fades(y * env * 0.32, 0.02, 0.15)


def mattress(r, dur=0.55):
    """a dog landing on a bed: a soft low thump with a spring tick"""
    n = ns(dur)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * np.cumsum(74 - 22 * np.clip(t / 0.2, 0, 1)) / SR) * np.exp(-t / 0.09)
    tick = np.zeros(n)
    tick[: ns(0.08)] = hp(r.standard_normal(ns(0.08)), 1800) * np.exp(-np.arange(ns(0.08)) / (0.012 * SR)) * 0.35
    return fades(body * 0.9 + tick, 0.003, 0.16)


# ---------------------------------------------------------------- place the cues
sfx = np.zeros((2, N))
cue_rows = []
R = rng(20261207)


def add_ev(name, x, t, what, src, peak_db=None, p=0.0, trim=0.0):
    peak_db = CUE_PEAK[name] if peak_db is None else peak_db
    x = np.asarray(x, float)
    y = pan(x, p) if x.ndim == 1 else x
    y = y * (dbg(peak_db + trim) / (np.abs(y).max() + 1e-12))
    place(sfx, y, t, 1.0)
    cue_rows.append((float(t), name, what, src, peak_db + trim))


t, e, tok = word_at(1, "teléfono")
add_ev("phone", phone_buzz(R), t - 0.05, "phone buzzing on the nightstand, dying as he answers", f'line 1 "{tok}"', p=0.18)

t, e, tok = word_at(2, "traje")
add_ev("cloth", cloth(R), t, "pressed suit off the rail (cloth swish + hanger tick)", f'line 2 "{tok}"', p=-0.14)

t0, t1 = line_start(3), line_end(3)
add_ev("rotor", rotor(R, t1 - t0 + 0.6), t0 - 0.1, f"blades + turbine under the take-off line ({t1 - t0:.2f} s)",
       f'line 3 "{line(3)[0]["w"]}"', p=0.05)

c0, c1 = line_start(4), line_end(5)
add_ev("cabin", cabin(c1 - c0 + 0.8, R), c0 - 0.25, f"jet cabin drone under both seated lines ({c1 - c0:.2f} s)",
       'lines 4-5', p=0.0)

t, e, tok = word_at(5, "perro")
add_ev("collar", G.clink(R, 3100, 0.09), t, "dog collar tick", f'line 5 "{tok}"', p=0.22)
add_ev("collar", G.clink(R, 2650, 0.07), t + 0.16, "dog collar tick (second)", f'line 5 "{tok}"', p=0.20, trim=-3.0)

t, e, tok = word_at(6, "firma")
add_ev("pen", pen_scratch(R, 0.85), t, "pen nib on paper, still writing", f'line 6 "{tok}"', p=-0.10)

t, e, tok = word_at(7, "bolígrafo")
add_ev("dry", pen_scratch(R, 1.05, dies=True), t, "the same scratch, running dry mid-stroke", f'line 7 "{tok}"', p=-0.10)

t, e, tok = word_at(8, "arranca")
add_ev("ignition", ignition(R), t - 0.25, "starter cranks, the engine catches", f'line 8 "{tok}"', p=0.0)

t, e, tok = word_at(9, "piscina")
add_ev("splash", G.splash_big(R), t + 0.15, "he goes in still dressed", f'line 9 "{tok}"', p=-0.05)

t, e, tok = word_at(10, "dron")
add_ev("drone", drone_whine(R), t - 0.1, "four rotors, small and close", f'line 10 "{tok}"', p=0.24)

t, e, tok = word_at(12, "salta")
add_ev("mattress", mattress(R), t + 0.1, "the dog lands on the bed", f'line 12 "{tok}"', p=0.16)
t2, e2, tok2 = word_at(12, "sitio")
add_ev("blanket", cloth(R, 0.7), t2, "the blanket pulled aside to make room", f'line 12 "{tok2}"', p=-0.16)

# one small dry room for the whole SFX bus
ir = make_ir(1.3, 9911, pre=0.018, hf=1.6, early=[(0.009, 0.4, -0.4), (0.017, 0.3, 0.55)])
sfx = sfx * 0.9 + 0.1 * convolve_st(sfx, ir)
sfx *= dbg(SFX_PEAK_DB) / (np.abs(sfx).max() + 1e-12)


# ---------------------------------------------------------------- bed
CH_AM = [55.00, 82.41, 110.00, 164.81]     # A1 E2 A2 E3
CH_F = [43.65, 65.41, 87.31, 130.81]       # F1 C2 F2 C3
dive_t = line_start(9)

pad = np.zeros((2, N))
place(pad, I.pad(CH_AM, dive_t + 1.4, vel=0.5, r=rng(21), att=2.4, rel=2.0, warm=560.0, detune=4.5), 0.0, 1.0)
place(pad, I.pad(CH_F, DUR - dive_t + 0.3, vel=0.5, r=rng(22), att=1.8, rel=2.2, warm=600.0, detune=4.5), dive_t, 1.0)
pad *= dbg(BED_LUFS - integrated(pad))

BEAT = 60.0 / 52.0
pulse = np.zeros((2, N))
k = 0
while 0.5 + k * 2 * BEAT < DUR - 0.4:
    tp = 0.5 + k * 2 * BEAT
    root = CH_AM[0] if tp < dive_t else CH_F[0]
    f = root * (1.0 if k % 2 == 0 else 1.5)
    x = lp(I.timpani(f, vel=0.26, r=R, dur=2.2), 340.0, 2)
    place(pulse, pan(x, 0.0), tp, 1.0)
    k += 1
pulse *= dbg((20 * np.log10(np.abs(pad).max()) - 3.0) - (20 * np.log10(np.abs(pulse).max() + 1e-12)))

bed = pad + pulse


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


bed_final = bed * dbg(duck_curve(DUCK_DB))
bed_final[:, : ns(0.5)] *= np.linspace(0, 1, ns(0.5))
tail = ns(1.2)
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
mix = soft_clamp(mix)

I0, TP0 = integrated(mix), true_peak(mix)
g = PRE_LUFS - I0
if TP0 + g > PRE_TP:
    g = PRE_TP - TP0
mix *= dbg(g)
assert np.abs(mix).max() < 0.999, f"hot premix peak {np.abs(mix).max():.3f}"

write_wav(PRE, mix, bits=24)


# ---------------------------------------------------------------- two-pass loudnorm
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


# ---------------------------------------------------------------- report
def ebur(path):
    r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"])
    s = r.stderr
    i = s.rfind("Summary:")
    return s[i:] if i >= 0 else s[-1200:]


Iv, Is, Ib = integrated(voice), integrated(sfx), integrated(bed_final)
info = json.loads(run(["ffprobe", "-v", "error", "-show_entries",
                       "stream=codec_name,sample_rate,channels,sample_fmt,duration:format=duration",
                       "-of", "json", OUT]).stdout)
eb = ebur(OUT)

rows = sorted(cue_rows, key=lambda r: (r[0], r[1]))
L = []
w = L.append
w("# Billionaire - audio cue sheet")
w("")
w(f"Voice `extra/billionaire/voice/voice.wav` (48 kHz mono, {DUR:.3f} s) + word-keyed SFX + one low pad.")
w("Every time below is computed from `extra/billionaire/voice/words.json`; no time is typed by hand.")
w("")
w("## Files")
w("| file | content |")
w("|---|---|")
w(f"| `mix.wav` | final mix, 48 kHz stereo, pcm_s16le, {N} samples = {DUR:.3f} s |")
w("| `_premix.wav` | pre-master 24-bit mix (soft-clamped, pre loudnorm) |")
w("")
w("## Stems (pre-master)")
w(f"- voice peak {VOICE_PEAK_DB:.1f} dBFS, integrated {Iv:.1f} LUFS")
w(f"- SFX peak {SFX_PEAK_DB:.1f} dBFS, integrated {Is:.1f} LUFS")
w(f"- bed integrated {Ib:.1f} LUFS unducked, ducked {DUCK_DB:.0f} dB under speech")
w("")
w("## Cues")
w("| # | time s | frame | cue | peak dBFS | what | derived from |")
w("|---|---|---|---|---|---|---|")
for i, (tt_, name, what, src, pk) in enumerate(rows, 1):
    w(f"| {i} | {tt_:.3f} | {int(round(tt_ * 30))} | {name} | {pk:.1f} | {what} | {src} |")
w("")
w("## Delivery")
w(f"- target: -14 LUFS integrated, true peak <= -1.5 dBTP")
w("")
w("```")
w(eb.strip())
w("```")
open(CUES, "w").write("\n".join(L) + "\n")

print(f"mix.wav {DUR:.3f}s | voice {Iv:.1f} LUFS | sfx {Is:.1f} LUFS | bed {Ib:.1f} LUFS")
print(eb.strip()[-600:])
print(f"cues -> {CUES} ({len(rows)} events)")
