# no-elevator audio mix v1: voice (43.584 s take) + the stairwell SFX layer, exact 44.0 s @ 48 kHz
# (= 2_112_000 samples = 1320 frames @ 30 fps). Same DSP pattern and peak-based normalization as the
# proven quake60 mix3.py; beats anchored to extra/no-elevator/voice/words.json. No soft-clip: the layer
# levels (-14..-20 dB under the voice RMS) keep the peak below 0.999; the peak is reported.
# Stems:
#   ka-ching cash ding 1.165 (hook €190k) | stretcher scrapes + radio chirp 9.2-13.1 (item 1)
#   stair thuds + effort whoosh 14.0-17.7 (item 2) | price tick 19.44 + rising ding 22.1 (item 3)
#   heart thump 25.8-26.3 + camera clack 26.5 (the snap interruption confirm) | counting step clicks 27.2-29.4
#   stairwell room-tone swell 31.3-34.6 | portal creak 39.2 + soft knocks 40.5-41.8 | tension drone bed -20 dB.
import numpy as np
import wave

SR = 48000
DUR = 44.0
N = int(SR * DUR)  # 2_112_000 samples
T = np.arange(N) / SR
rng = np.random.default_rng(712)

def read_wav(path: str) -> np.ndarray:
    w = wave.open(path)
    assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2
    data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0
    w.close()
    return data

def env_from(pts, n=N):
    xs = np.array([p[0] for p in pts])
    ys = np.array([p[1] for p in pts])
    return np.interp(T, xs, ys)

# ---------------- voice: placed at t=0 ----------------
voice = np.zeros(N)
v = read_wav("/home/echeq/Projects/CheapAnimation/extra/no-elevator/voice/voice.wav")
voice[: len(v)] = v
voice_rms = float(np.sqrt(np.mean(voice**2)))

def under(db: float) -> float:
    """target level `db` below the voice RMS (db negative, e.g. -14 = -14 dB under the voice)"""
    return voice_rms * 10 ** (db / 20)

def place(seg: np.ndarray, at: float, buf: np.ndarray) -> None:
    n0 = int(at * SR)
    m = min(len(seg), N - n0)
    if m > 0:
        buf[n0 : n0 + m] += seg[:m]

def norm(seg: np.ndarray, amp: float) -> np.ndarray:
    out = seg / (np.max(np.abs(seg)) + 1e-12)
    return out * amp

# ---------------- ka-ching cash-register ding at "euros" (1.165) ----------------
def ching(at: float) -> np.ndarray:
    m = int(0.55 * SR)
    tt = np.arange(m) / SR
    s = np.zeros(m)
    for f, a, d in [(1180.0, 1.0, 0.35), (1780.0, 0.6, 0.28), (2680.0, 0.4, 0.2), (3540.0, 0.25, 0.14)]:
        s += a * np.sin(2 * np.pi * f * tt) * np.exp(-tt / d)
    n0 = int(0.085 * SR)  # second strike: the "ching" after the "ka"
    m2 = m - n0
    tt2 = np.arange(m2) / SR
    s2 = np.zeros(m2)
    for f, a, d in [(1240.0, 0.8, 0.3), (1860.0, 0.5, 0.22), (2740.0, 0.3, 0.15)]:
        s2 += a * np.sin(2 * np.pi * f * tt2) * np.exp(-tt2 / d)
    s[n0:] += 0.85 * s2
    strike = rng.standard_normal(m) * np.exp(-tt / 0.004) * 0.5
    s[: min(len(strike), m)] += strike[:m]
    return norm(s, 1.0)

sfx = np.zeros(N)
ding = np.zeros(N)
place(ching(0.0), 1.165, ding)
ding = norm(ding, under(-16))
sfx += ding

# ---------------- item 1: stretcher scrapes 9.2-10.8 + muffled radio chirp 12.3 (firefighters) ----------------
from scipy.signal import lfilter, butter, filtfilt
scrape = np.zeros(N)
b, a = butter(2, [280.0 / (SR / 2), 950.0 / (SR / 2)], btype="band")
for i, at in enumerate([9.28, 9.72, 10.25, 11.35]):
    m = int((0.22 + 0.08 * (i % 2)) * SR)
    tt = np.arange(m) / SR
    w2 = rng.standard_normal(m)
    w2 = filtfilt(b, a, w2)
    w2 = norm(w2, 1.0)
    wob = 0.6 + 0.4 * np.sin(2 * np.pi * 9.0 * tt + i)          # rough canvas-on-plaster scrape
    seg = w2 * wob * np.exp(-tt / (0.1 + 0.05 * (i % 2)))
    place(seg, at, scrape)
radio = np.zeros(N)
bb, ab = butter(3, [700.0 / (SR / 2), 2400.0 / (SR / 2)], btype="band")
for j, dt in enumerate([0.0, 0.11, 0.26, 0.33]):
    m = int(0.055 * SR)
    tt = np.arange(m) / SR
    f0 = 1150.0 + 240.0 * (j % 2)
    seg = np.sin(2 * np.pi * f0 * tt) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 70 * tt)))  # squelch-y beeps
    seg = filtfilt(bb, ab, seg)
    place(norm(seg, 1.0), 12.3 + dt, radio)
sfx += norm(scrape, under(-17)) + norm(radio, under(-17))

# item 1 COLLISION: wooden clunk + nose scrape at "escalera" (10.68 s) — the stretcher jams in the turn
clunk = np.zeros(N)
m = int(0.35 * SR)
tt = np.arange(m) / SR
seg = np.sin(2 * np.pi * 180.0 * tt) * np.exp(-tt / 0.05) + 0.5 * np.sin(2 * np.pi * 90.0 * tt) * np.exp(-tt / 0.09)
seg += rng.standard_normal(m) * np.exp(-tt / 0.004) * 0.6
place(seg, 0.0, clunk)
scrape2 = np.zeros(N)
mm = int(0.3 * SR)
tt2 = np.arange(mm) / SR
w3 = filtfilt(b, a, rng.standard_normal(mm))
w3 = norm(w3, 1.0)
place(w3 * np.exp(-tt2 / 0.12), 10.72, scrape2)
sfx += norm(clunk, under(-14)) + norm(scrape2, under(-16))

# ---------------- item 2: heavy stair thuds 14.2/14.8/15.4 + effort whoosh at "rodillas" (16.2) ----------------
def stair_thud(at: float) -> np.ndarray:
    m = int(0.4 * SR)
    tt = np.arange(m) / SR
    f = 85.0 - 45.0 * np.clip(tt / 0.4, 0, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt / 0.09)
    knock = rng.standard_normal(m) * np.exp(-tt / 0.006) * 0.35
    return norm(body + knock, 1.0)

thuds = np.zeros(N)
for at in [14.2, 14.8, 15.4]:
    place(stair_thud(0.0), at, thuds)
sfx += norm(thuds, under(-15))

whoosh = np.zeros(N)
n0 = int(15.95 * SR)
m = int(0.55 * SR)
tt = np.arange(m) / SR
centre = 900.0 - 500.0 * np.clip(tt / 0.55, 0, 1)             # descending effort groan-air
w2 = rng.standard_normal(m)
bb2, ab2 = butter(2, [max(80, centre[0] * 0.4) / (SR / 2), 1100.0 / (SR / 2)], btype="band")
w2 = filtfilt(bb2, ab2, w2)
w2 = norm(w2, 1.0)
seg = w2 * np.sin(np.pi * np.clip(tt / 0.55, 0, 1)) ** 1.5
seg += 0.35 * np.sin(2 * np.pi * 130 * tt) * np.exp(-tt / 0.25)  # low grunt body
place(seg, 0.0, whoosh)
sfx += norm(whoosh, under(-17))

# ---------------- item 3: price tick at "revender" (19.438) + rising ding arrow at "veinte" (22.085) ----------------
tick = np.zeros(N)
n0 = 0
m = int(0.3 * SR)
tt = np.arange(m) / SR
seg = np.sin(2 * np.pi * 2600.0 * tt) * np.exp(-tt / 0.03) + 0.4 * np.sin(2 * np.pi * 5200.0 * tt) * np.exp(-tt / 0.015)
place(seg, 0.0, tick)
# coin flip sparkle after the tick
for k, dt in enumerate([0.12, 0.19, 0.27]):
    mm = int(0.05 * SR)
    tt2 = np.arange(mm) / SR
    seg2 = np.sin(2 * np.pi * (3600.0 + 500.0 * k) * tt2) * np.exp(-tt2 / 0.012)
    place(seg2, 19.438 + dt, tick)
sfx += norm(tick, under(-17))

ding20 = np.zeros(N)
m = int(0.5 * SR)
tt = np.arange(m) / SR
f = 880.0 * 2 ** (tt / 0.5)                                    # rising "ding" for the +20 % arrow
seg = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.3)
seg += 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * np.exp(-tt / 0.22)
place(seg, 22.085, ding20)
sfx += norm(ding20, under(-16))

# ---------------- snap: heart thump double-beat 25.8-26.3 + sharp camera clack at the cut (26.5) ----------------
def heart(at: float, amp: float) -> np.ndarray:
    m = int(0.3 * SR)
    tt = np.arange(m) / SR
    seg = np.sin(2 * np.pi * 62.0 * tt) * np.exp(-tt / 0.075) + 0.5 * np.sin(2 * np.pi * 96.0 * tt) * np.exp(-tt / 0.04)
    return norm(seg, amp)

heartb = np.zeros(N)
place(heart(0.0, 1.0), 25.85, heartb)   # lub
place(heart(0.0, 0.8), 26.08, heartb)   # dub
clackb = np.zeros(N)
sfx += norm(heartb, under(-15))

def clack() -> np.ndarray:
    m = int(0.12 * SR)
    tt = np.arange(m) / SR
    seg = rng.standard_normal(m) * np.exp(-tt / 0.004) * 0.9
    seg += 0.6 * np.sin(2 * np.pi * 1900.0 * tt) * np.exp(-tt / 0.008)
    seg += 0.5 * np.sin(2 * np.pi * 110.0 * tt) * np.exp(-tt / 0.05)  # camera-mech body behind the clack
    return norm(seg, 1.0)

place(clack(), 26.5, clackb)
sfx += norm(clackb, under(-15))

# ---------------- action: crisp counting step clicks, 'Cuenta los escalones' 27.2-29.4 ----------------
def step_click(amp: float) -> np.ndarray:
    m = int(0.09 * SR)
    tt = np.arange(m) / SR
    seg = rng.standard_normal(m) * np.exp(-tt / 0.005) * 0.55
    seg += 0.7 * np.sin(2 * np.pi * 1100.0 * tt) * np.exp(-tt / 0.012)
    seg += 0.35 * np.sin(2 * np.pi * 150.0 * tt) * np.exp(-tt / 0.03)
    return norm(seg, amp)

clicks = np.zeros(N)
for at, amp in [(27.3, 1.0), (27.6, 0.95), (27.9, 1.0), (28.1, 0.95), (28.4, 0.9), (28.75, 0.85), (29.1, 0.8)]:
    place(step_click(amp), at, clicks)
sfx += norm(clicks, under(-17))

# ---------------- explanation: faint stairwell room-tone/wind swell 31.3-34.6 ----------------
white = rng.standard_normal(N)
brown = np.cumsum(white)
brown /= np.max(np.abs(brown)) + 1e-12
lp_a = 1.0 - np.exp(-2 * np.pi * 220.0 / SR)
wind = lfilter([1.0 - lp_a], [1.0, -lp_a], brown)
wind /= np.max(np.abs(wind)) + 1e-12
w_env = env_from([(0, 0), (31.3, 0.0), (32.3, 0.8), (33.0, 1.0), (33.8, 0.7), (34.6, 0.0), (DUR, 0.0)])
sfx += norm(wind * w_env, under(-19))

# ---------------- callback: portal door creak 39.2 + two soft knocks 40.6/41.5 ----------------
def creak() -> np.ndarray:
    m = int(0.9 * SR)
    tt = np.arange(m) / SR
    f = 210.0 + 130.0 * np.clip(tt / 0.9, 0, 1)                 # slow sticky sweep up
    ph = 2 * np.pi * np.cumsum(f) / SR
    rough = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 26.0 * tt))  # hinge stick-slip grain
    seg = np.sin(ph) * rough * np.exp(-tt / 0.75) * np.sin(np.pi * np.clip(tt / 0.9, 0, 1))
    return norm(seg, 1.0)

creakb = np.zeros(N)
place(creak(), 39.2, creakb)
sfx += norm(creakb, under(-16))

def knock() -> np.ndarray:
    m = int(0.25 * SR)
    tt = np.arange(m) / SR
    f = 170.0 - 70.0 * np.clip(tt / 0.25, 0, 1)
    seg = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.06)
    seg += 0.3 * rng.standard_normal(m) * np.exp(-tt / 0.005)
    return norm(seg, 0.9)

knocks = np.zeros(N)
place(knock(), 40.6, knocks)
place(knock(), 41.5, knocks)
sfx += norm(knocks, under(-17))

# ---------------- music bed: low tension sub-pulse drone, rising into the snap, out by ~41.5 ----------------
pulse_t = (T % 0.75) / 0.75
pulse = np.sin(np.pi * pulse_t) ** 2
drone = np.sin(2 * np.pi * 110.0 * T) + 0.35 * np.sin(2 * np.pi * 165.0 * T) + 0.2 * np.sin(2 * np.pi * 220.0 * T)
drone *= pulse
dr_env = env_from([(0, 0), (3.0, 0.35), (9.0, 0.5), (16.0, 0.55), (22.0, 0.7), (26.3, 1.0), (27.8, 0.85),
                   (31.0, 0.6), (36.5, 0.45), (39.5, 0.4), (41.5, 0.0), (DUR, 0.0)])
drone *= dr_env
sfx += norm(drone, under(-20))

# ---------------- mix ----------------
mix = voice + sfx
peak = float(np.max(np.abs(mix)))
assert peak <= 0.999, f"soft-clip needed, peak {peak:.4f}"

mix_i = (mix * 32767.0).astype(np.int16)
w = wave.open("/home/echeq/Projects/CheapAnimation/extra/no-elevator/audio/mix.wav", "wb")
w.setnchannels(1)
w.setsampwidth(2)
w.setframerate(SR)
w.writeframes(mix_i.tobytes())
w.close()

print(f"voice_rms {voice_rms:.4f}  peak {peak:.4f}  samples {N}  dur {N / SR:.4f}s  sfx_rms {float(np.sqrt(np.mean(sfx**2))):.4f}")
