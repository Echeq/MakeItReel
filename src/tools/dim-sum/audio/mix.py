# dim-sum audio mix v1: voice (43.968 s take) + the restaurant SFX / music layer, exact 44.000 s @ 48 kHz
# (2_112_000 samples = 1320 frames @ 30 fps). Same DSP pattern and peak-based normalization as the proven
# no-elevator mix.py (self-contained numpy/scipy, under() fixed, exact-length output, no soft-clip).
# Beats anchored to extra/dim-sum/voice/words.json (see the header of story.ts) and to the STAGED visuals:
#   hook      emperor sets the cup down 1.90 · two-finger tap 3.90 / 4.26 (the visual taps; "dedos" ends 4.370)
#   item 1    tea pour 10.90-12.05 + cup tink 10.90 · two-finger tap 12.10 / 12.55 ("gracias" 12.661)
#   item 2    chopstick pick-up clack 14.80 ("palillos") · PLANT THUD 23.552 ("Clavé") + low tension sting
#   item 3    trolley roll 19.20-21.50 ("carrito" 19.159) · faint steam hiss 20.50-22.00 (basket card)
#   SNAP      ambience drops to near-silence 25.40-26.95 ("mesa…" 25.421, "muda" 26.424, cut+flash f795)
#   action    chopsticks laid on the rest (soft double tick 28.4)
#   callback  two-finger tap 40.45 / 40.85 and 42.15 / 42.55 ("Ahora" 39.555, "golpean" 42.117)
#   music     soft plucked pentatonic motif (90 BPM) from 9.0 s to 43.0 s, ducked hard under the voice
# Stems are each -14..-26 dB under the voice RMS; the mix is peak-normalized (reported) — no soft-clip.
import os
import wave

import numpy as np
from scipy.signal import butter, filtfilt, lfilter

SR = 48000
DUR = 44.0
N = int(SR * DUR)  # 2_112_000
T = np.arange(N) / SR
rng = np.random.default_rng(20261203)

ROOT = "/home/echeq/Projects/CheapAnimation"
VOICE = os.path.join(ROOT, "extra/dim-sum/voice/voice.wav")
OUT = os.path.join(ROOT, "extra/dim-sum/audio/mix.wav")
os.makedirs(os.path.dirname(OUT), exist_ok=True)


def read_wav(path: str) -> np.ndarray:
    w = wave.open(path)
    assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2, "voice.wav must be 48k mono s16"
    data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0
    w.close()
    return data


def env_from(pts, n=N):
    xs = np.array([p[0] for p in pts], dtype=np.float64)
    ys = np.array([p[1] for p in pts], dtype=np.float64)
    return np.interp(np.arange(n) / SR, xs, ys)


# ---------------- voice: placed at t = 0 ----------------
voice = np.zeros(N)
v = read_wav(VOICE)
voice[: len(v)] = v
voice_rms = float(np.sqrt(np.mean(voice**2)))
voice_peak = float(np.max(np.abs(voice)))


def under(db: float) -> float:
    """target level `db` below the voice RMS (negative; e.g. -14 = -14 dB under the voice)"""
    return voice_rms * 10 ** (db / 20.0)


def place(seg: np.ndarray, at: float, buf: np.ndarray) -> None:
    n0 = int(round(at * SR))
    m = min(len(seg), N - n0)
    if m > 0 and n0 >= 0:
        buf[n0 : n0 + m] += seg[:m]


def norm(seg: np.ndarray, amp: float = 1.0) -> np.ndarray:
    return seg / (np.max(np.abs(seg)) + 1e-12) * amp


def bp(x, lo, hi, order=2):
    b, a = butter(order, [lo / (SR / 2), hi / (SR / 2)], btype="band")
    return filtfilt(b, a, x)


def lp(x, f, order=2):
    b, a = butter(order, f / (SR / 2), btype="low")
    return filtfilt(b, a, x)


def hp(x, f, order=2):
    b, a = butter(order, f / (SR / 2), btype="high")
    return filtfilt(b, a, x)


sfx = np.zeros(N)

# ---------------- 1. restaurant ambience: warm room tone, dropped for the "mesa muda" silence ----------------
white = rng.standard_normal(N)
brown = lfilter([1.0], [1.0, -0.996], white)  # leaky integrator -> warm brown-ish room tone
brown = norm(brown)
room = lp(brown, 1100.0, 2)
room += 0.22 * bp(rng.standard_normal(N), 260.0, 900.0) * (0.65 + 0.35 * np.sin(2 * np.pi * 0.07 * T))
room += 0.10 * np.sin(2 * np.pi * 55.0 * T)  # mains hum under the room
room = norm(room)
# envelope: alive until the plant, near-silent during the mute, restored after
amb_env = env_from([
    (0.0, 0.0), (0.35, 1.0), (23.0, 1.0), (23.55, 0.55), (25.35, 0.5), (25.6, 0.035),
    (26.85, 0.035), (27.15, 0.55), (27.6, 1.0), (43.9, 1.0), (44.0, 0.0),
])
sfx += norm(room * amb_env, under(-26))

# ---------------- 2. tea pour 10.90-12.05 + the ceramic cup tink at the start ----------------
m = int(1.35 * SR)
tt = np.arange(m) / SR
p = rng.standard_normal(m)
p = bp(p, 650.0, 5200.0)
swell = np.sin(np.pi * np.clip(tt / 1.15, 0, 1)) ** 0.7
wob = 0.7 + 0.3 * np.sin(2 * np.pi * 7.5 * tt + 1.2)
# a resonant "glug" body under the stream, gliding down as the cup fills
glug = np.sin(2 * np.pi * np.cumsum(520.0 - 180.0 * np.clip(tt / 1.15, 0, 1)) / SR)
pour = norm(p * swell * wob * 0.9 + 0.25 * glug * swell)
pour_buf = np.zeros(N)
place(pour, 10.90, pour_buf)
sfx += norm(pour_buf, under(-22))


def cup_tink(at: float, amp: float = 1.0) -> np.ndarray:
    m = int(0.5 * SR)
    tt = np.arange(m) / SR
    s = np.zeros(m)
    for f, a_, d in [(2380.0, 1.0, 0.10), (3510.0, 0.55, 0.07), (4720.0, 0.3, 0.045)]:
        s += a_ * np.sin(2 * np.pi * f * tt) * np.exp(-tt / d)
    s += 0.4 * rng.standard_normal(m) * np.exp(-tt / 0.003)
    return norm(s, amp)


tinks = np.zeros(N)
place(cup_tink(1.0), 10.90, tinks)   # spout meets the cup
place(cup_tink(0.55), 12.02, tinks)  # cup set back down
sfx += norm(tinks, under(-21))

# ---------------- 3. the 叩手礼 two-finger knocks (wood table) ----------------
def knock(f0: float = 190.0, amp: float = 1.0) -> np.ndarray:
    m = int(0.22 * SR)
    tt = np.arange(m) / SR
    f = f0 - 0.45 * f0 * np.clip(tt / 0.22, 0, 1)
    seg = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.045)
    seg += 0.35 * bp(rng.standard_normal(m), 900.0, 3200.0) * np.exp(-tt / 0.004)
    seg += 0.20 * np.sin(2 * np.pi * 780.0 * tt) * np.exp(-tt / 0.02)
    return norm(seg, amp)


knocks = np.zeros(N)
# HOOK: the cup is set on the table at 1.90; the servant's two bent fingers answer at the staged taps 3.90 / 4.26
place(knock(150.0, 0.55), 1.90, knocks)
for at, a_ in [(3.90, 1.0), (4.26, 0.86)]:
    place(knock(196.0, a_), at, knocks)
# ITEM 1: the thanks tap under "gracias" (visual taps 12.10 / 12.55)
for at, a_ in [(12.10, 0.95), (12.55, 0.82)]:
    place(knock(205.0, a_), at, knocks)
# CALLBACK: two pairs (visual taps 40.45/40.85 and 42.15/42.55)
for at, a_ in [(40.45, 0.9), (40.85, 0.8), (42.15, 1.0), (42.55, 0.86)]:
    place(knock(210.0, a_), at, knocks)
sfx += norm(knocks, under(-15))

# ---------------- 4. item 2 / SNAP: chopstick pick-up clack, plant THUD, low tension sting ----------------
def stick_clack(at_gap: float = 0.035) -> np.ndarray:
    m = int(0.25 * SR)
    tt = np.arange(m) / SR
    s = rng.standard_normal(m) * np.exp(-tt / 0.0025) * 0.6
    s += 0.8 * np.sin(2 * np.pi * 2450.0 * tt) * np.exp(-tt / 0.012)
    s += 0.5 * np.sin(2 * np.pi * 1680.0 * tt) * np.exp(-tt / 0.018)
    n0 = int(at_gap * SR)
    s2 = np.zeros(m)
    tt2 = np.arange(m - n0) / SR
    s2[: m - n0] = 0.7 * rng.standard_normal(m - n0) * np.exp(-tt2 / 0.0025) + 0.65 * np.sin(2 * np.pi * 2210.0 * tt2) * np.exp(-tt2 / 0.014)
    s[n0:] += s2[n0:]
    return norm(s)


clacks = np.zeros(N)
place(stick_clack(), 14.80, clacks)   # two sticks picked up at "palillos"
place(stick_clack(0.05), 16.30, clacks)  # a light rest-shuffle under "incienso"
place(stick_clack(0.03), 28.42, clacks)  # laid on the rest during ACTION
sfx += norm(clacks, under(-19))


def plant_thud() -> np.ndarray:
    m = int(0.45 * SR)
    tt = np.arange(m) / SR
    f = 120.0 - 55.0 * np.clip(tt / 0.45, 0, 1)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.10)
    body += 0.45 * np.sin(2 * np.pi * 62.0 * tt) * np.exp(-tt / 0.16)
    crack = bp(rng.standard_normal(m), 500.0, 2600.0) * np.exp(-tt / 0.006) * 0.7
    return norm(body + crack)


thud = np.zeros(N)
place(plant_thud(), 23.552, thud)  # the PLANT at "Clavé"
sfx += norm(thud, under(-15))

# low tension sting right after the plant: a minor-second low dyad swelling then dying (the table goes quiet)
m = int(3.4 * SR)
tt = np.arange(m) / SR
sting = np.sin(2 * np.pi * 55.0 * tt) + 0.7 * np.sin(2 * np.pi * 58.2 * tt) + 0.35 * np.sin(2 * np.pi * 110.0 * tt)
sting *= np.clip(tt / 0.35, 0, 1) * np.exp(-tt / 1.4) * np.clip((3.4 - tt) / 0.6, 0, 1)
sting = lp(sting, 420.0)
sting_buf = np.zeros(N)
place(norm(sting), 23.70, sting_buf)
sfx += norm(sting_buf, under(-22))

# ---------------- 5. item 3: trolley roll 19.20-21.50 + faint steam hiss 20.50-22.00 ----------------
m = int(2.6 * SR)
tt = np.arange(m) / SR
rumble = lp(rng.standard_normal(m), 170.0, 2)
rumble = norm(rumble) * (0.55 + 0.45 * np.sin(2 * np.pi * 1.1 * tt))
squeak = np.zeros(m)
for seg in [(0.35, 0.95), (1.55, 0.55)]:
    a0, dur = seg
    i0, i1 = int(a0 * SR), int((a0 + dur) * SR)
    ts = tt[i0:i1]
    wob = np.sin(2 * np.pi * 5.5 * ts + 0.4)
    tone = np.sin(2 * np.pi * np.cumsum(1750.0 + 420.0 * wob) / SR)
    tone = bp(tone, 900.0, 3800.0)
    squeak[i0:i1] = norm(tone) * np.sin(np.pi * np.linspace(0, 1, i1 - i0)) ** 1.2 * 0.5
roll_env = np.clip(tt / 0.25, 0, 1) * np.clip((2.6 - tt) / 0.45, 0, 1)
roll = norm((rumble * 0.9 + squeak) * roll_env)
roll_buf = np.zeros(N)
place(roll, 19.20, roll_buf)
sfx += norm(roll_buf, under(-20))

m = int(1.6 * SR)
tt = np.arange(m) / SR
hiss = hp(rng.standard_normal(m), 3200.0, 2)
hiss = norm(hiss) * np.sin(np.pi * np.clip(tt / 1.6, 0, 1)) ** 0.8
hiss_buf = np.zeros(N)
place(hiss, 20.45, hiss_buf)
sfx += norm(hiss_buf, under(-26))

# ---------------- 6. music: soft plucked pentatonic motif, 90 BPM, ducked hard under the voice ----------------
def pluck(freq: float, amp: float, decay: float = 0.55) -> np.ndarray:
    m = int(1.4 * SR)
    tt = np.arange(m) / SR
    s = np.sin(2 * np.pi * freq * tt) * np.exp(-tt / decay)
    s += 0.35 * np.sin(2 * np.pi * 2 * freq * tt) * np.exp(-tt / (decay * 0.5))
    s += 0.16 * np.sin(2 * np.pi * 3 * freq * tt) * np.exp(-tt / (decay * 0.32))
    s += 0.05 * hp(rng.standard_normal(m), 2500.0) * np.exp(-tt / 0.008)
    return norm(s, amp)


# A minor pentatonic (A3 C4 D4 E4 G4 A4), two-beat spacing at 90 BPM (0.6667 s/beat)
BEAT = 60.0 / 90.0
NOTES = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 392.00, 329.63, 293.66, 261.63, 220.00, 196.00,
         220.00, 261.63, 329.63, 392.00, 440.00, 523.25, 440.00, 392.00, 329.63, 293.66, 261.63, 220.00,
         196.00, 220.00]
music = np.zeros(N)
t0 = 9.0
for i, f in enumerate(NOTES):
    at = t0 + i * 2 * BEAT
    if at > 42.6:
        break
    place(pluck(f, 0.6 + 0.25 * (i % 3 == 0), 0.5), at, music)
    if i % 2 == 1:  # sparse fifth below on alternate notes
        place(pluck(f * 0.5, 0.28, 0.7), at + BEAT, music)
music_env = env_from([(0, 0.0), (8.9, 0.0), (9.4, 1.0), (22.9, 1.0), (23.5, 0.5), (25.3, 0.0), (27.6, 0.0),
                      (28.4, 0.75), (36.0, 0.9), (39.2, 1.0), (42.8, 0.8), (43.2, 0.0), (44.0, 0.0)])
# hard duck under the voice: smoothed |voice| envelope, normalized
env = np.abs(voice)
k = 1.0 - np.exp(-1.0 / (0.06 * SR))
ved = lfilter([k], [1.0, -(1.0 - k)], env)
ved = np.clip(ved / (voice_rms + 1e-12), 0, 1.6) / 1.6
duck = 1.0 - 0.55 * ved  # music sits 0.55x lower while the narrator speaks
sfx += norm(music * music_env * duck, under(-22))

# ---------------- 7. mix + peak normalization ----------------
mix = voice + sfx
peak = float(np.max(np.abs(mix)))
gain = 1.0
if peak > 0.98:
    gain = 0.98 / peak
    mix *= gain
    peak = float(np.max(np.abs(mix)))
assert peak <= 0.999, f"soft-clip needed, peak {peak:.4f}"
assert len(mix) == N

mix_i = (mix * 32767.0).astype(np.int16)
w = wave.open(OUT, "wb")
w.setnchannels(1)
w.setsampwidth(2)
w.setframerate(SR)
w.writeframes(mix_i.tobytes())
w.close()

print(
    f"dim-sum mix: voice_rms {voice_rms:.4f} peak {voice_peak:.4f} | sfx_rms {float(np.sqrt(np.mean(sfx**2))):.4f} "
    f"| mix peak {peak:.4f} (gain {gain:.3f}) | samples {N} dur {N / SR:.4f}s -> {OUT}"
)
