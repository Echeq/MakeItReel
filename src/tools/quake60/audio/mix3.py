# quake60 audio mix v3: ORIGINAL fast voice take (39.552 s) + the approved SFX layer, exact 40.0 s @ 48 kHz.
# Same DSP pattern and FIXED peak-based normalization as mix2.py; beats re-anchored to voice/words.json.
import numpy as np
import wave

SR = 48000
DUR = 40.0
N = int(SR * DUR)  # 1_920_000 samples = 1200 frames @ 30 fps
T = np.arange(N) / SR
rng = np.random.default_rng(62)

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
v = read_wav("/home/echeq/Projects/CheapAnimation/extra/quake60/voice/voice.wav")
voice[: len(v)] = v
voice_rms = float(np.sqrt(np.mean(voice**2)))

def under(db: float) -> float:
    """target level `db` below the voice RMS (db negative, e.g. -14 = -14 dB under the voice)"""
    return voice_rms * 10 ** (db / 20)

# ---------------- earthquake rumble (brown noise + sweep), start ~27.8, peak 28.0-31, decay by 35 ----------------
from scipy.signal import lfilter, butter, filtfilt
white = rng.standard_normal(N)
brown = np.cumsum(white)
brown /= np.max(np.abs(brown))
hp_a = 1.0 - np.exp(-2 * np.pi * 20.0 / SR)
hp = lfilter([1.0, -1.0], [1.0, -(1.0 - hp_a)], brown)
hp /= np.max(np.abs(hp))
freq = 45.0 - 17.0 * np.clip((T - 27.8) / 7.2, 0, 1)
sine = 0.55 * np.sin(2 * np.pi * np.cumsum(freq) / SR)
rum_env = env_from([(0, 0), (27.8, 0.0), (28.0, 1.0), (28.6, 1.0), (31.0, 0.85), (33.5, 0.35), (35.0, 0.0), (DUR, 0.0)])
rumble = rum_env * (0.8 * hp + sine)
rumble /= np.max(np.abs(rumble)) + 1e-12
rumble *= under(-14) / (np.max(np.abs(rumble)) + 1e-12)

# ---------------- impact thuds at the kicks (28.087 / 28.6) ----------------
def thud(at: float, amp: float) -> np.ndarray:
    n0 = int(at * SR)
    dur = 0.45
    m = int(dur * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    f = 90.0 - 55.0 * np.clip(tt / dur, 0, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt / 0.12)
    click2 = rng.standard_normal(m) * np.exp(-tt / 0.006) * 0.5
    out = body + click2
    out /= np.max(np.abs(out)) + 1e-12
    out *= amp
    seg = np.zeros(N)
    seg[n0 : n0 + m] = out
    return seg

thuds = thud(28.087, 1.0) + thud(28.6, 0.7)
thuds *= under(-14) / (np.max(np.abs(thuds)) + 1e-12)

# ---------------- item pickup whoosh+pop at each named item word onset ----------------
def whoosh_pop(at: float) -> np.ndarray:
    n0 = max(0, int((at - 0.18) * SR))
    dur = 0.32
    m = int(dur * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    centre = 400.0 + 800.0 * np.clip(tt / 0.2, 0, 1)
    w2 = rng.standard_normal(m)
    b2, a2 = butter(2, [max(60, centre[0]) / (SR / 2), min(0.99, centre[-1] * 1.5 / (SR / 2))], btype="band")
    w2 = filtfilt(b2, a2, w2)
    w2 /= np.max(np.abs(w2)) + 1e-12
    swoosh = w2 * np.sin(np.pi * np.clip(tt / 0.2, 0, 1)) ** 2 * (tt < 0.22)
    pm = int(0.09 * SR)
    pt = np.arange(min(pm, m)) / SR
    pf = 700.0 - 350.0 * np.clip(pt / 0.09, 0, 1)
    pph = 2 * np.pi * np.cumsum(pf) / SR
    pop = np.zeros(m)
    pop[: len(pt)] = np.sin(pph) * np.exp(-pt / 0.03) * 0.9
    out = swoosh * 0.8 + pop
    out /= np.max(np.abs(out)) + 1e-12
    seg = np.zeros(N)
    seg[n0 : n0 + m] = out
    return seg

sfx_whoosh = whoosh_pop(9.577) + whoosh_pop(13.696) + whoosh_pop(17.383) + whoosh_pop(21.217)
sfx_whoosh *= under(-16) / (np.max(np.abs(sfx_whoosh)) + 1e-12)

# ---------------- flashlight clicks: on at "linterna" (24.592), beam lights at "oscuras" (26.7) ----------------
def click_fx(at: float) -> np.ndarray:
    n0 = int(at * SR)
    m = int(0.05 * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    out = rng.standard_normal(m) * np.exp(-tt / 0.004) + 0.3 * np.sin(2 * np.pi * 2400 * tt) * np.exp(-tt / 0.008)
    out /= np.max(np.abs(out)) + 1e-12
    seg = np.zeros(N)
    seg[n0 : n0 + m] = out
    return seg

click = click_fx(24.592) + click_fx(26.7)
click *= under(-14) / (np.max(np.abs(click)) + 1e-12)

# ---------------- paper shuffle under "documentos ... papeles" (17.4-18.7) ----------------
shuffle = np.zeros(N)
r2 = np.random.default_rng(77)
b, a = butter(2, [900 / (SR / 2), 3800 / (SR / 2)], btype="band")
for i, at in enumerate(np.arange(17.45, 18.75, 0.22)):
    n0 = int(at * SR)
    m = int(0.08 * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    w2 = r2.standard_normal(m)
    w2 = filtfilt(b, a, w2)
    w2 /= np.max(np.abs(w2)) + 1e-12
    shuffle[n0 : n0 + m] += w2 * np.exp(-tt / 0.02) * (0.5 + 0.5 * ((i % 2)))
shuffle *= under(-16) / (np.max(np.abs(shuffle)) + 1e-12)

# ---------------- subtle A-minor sub-pulse drone bed (~80 BPM pulse), -20 dB under voice, out by ~38.5 ----------------
pulse_t = (T % 0.75) / 0.75
pulse = np.sin(np.pi * pulse_t) ** 2
drone = np.sin(2 * np.pi * 110.0 * T) + 0.35 * np.sin(2 * np.pi * 165.0 * T)
drone *= pulse
dr_env = env_from([(0, 0), (4.0, 0.0), (6.0, 0.5), (16.0, 0.6), (22.0, 0.7), (26.5, 1.0), (29.5, 0.9), (33.0, 0.5), (36.5, 0.2), (38.5, 0.0), (DUR, 0.0)])
drone *= dr_env
drone /= np.max(np.abs(drone)) + 1e-12
drone *= under(-20)

# ---------------- mix ----------------
mix = voice + rumble + thuds + sfx_whoosh + click + shuffle + drone
peak = np.max(np.abs(mix))
if peak > 0.999:
    mix = np.tanh(mix / peak * 0.95)
    print(f"soft-clipped, pre-limiter peak {peak:.3f}")

mix_i = (mix * 32767.0).astype(np.int16)
w = wave.open("/home/echeq/Projects/CheapAnimation/extra/quake60/audio/mix3.wav", "wb")
w.setnchannels(1)
w.setsampwidth(2)
w.setframerate(SR)
w.writeframes(mix_i.tobytes())
w.close()

print(f"voice_rms {voice_rms:.4f}  peak {np.max(np.abs(mix)):.4f}  samples {N}  dur {N/SR:.4f}s")
