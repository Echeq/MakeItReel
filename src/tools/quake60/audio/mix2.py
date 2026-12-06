# HISTORICAL (pre-migration paths): inputs/outputs under work/quake60/ … are now extra/quake60/…; kept as record — see docs/MIGRATION-PLAN.md §3.5.
# quake60 audio mix v2: voice2 (45.816 s) + SFX per beat + optional subtle drone bed, exact 47.0 s @ 48 kHz.
# Self-contained numpy/scipy (same DSP pattern as mix.py). Pre-loudnorm; loudnorm happens at mux.
# SFX sit -12..-18 dB under the voice; the voice is never touched.
import numpy as np
import wave

SR = 48000
DUR = 47.0
N = int(SR * DUR)  # 2_256_000 samples = 1410 frames @ 30 fps
T = np.arange(N) / SR
rng = np.random.default_rng(61)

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

def seg_env(pts, n=N):
    return env_from(pts, n)

# ---------------- voice: placed at t=0 ----------------
voice = np.zeros(N)
v = read_wav("/home/echeq/Projects/CheapAnimation/work/quake60/voice2/voice.wav")
voice[: len(v)] = v
voice_rms = float(np.sqrt(np.mean(voice**2)))

def under(db: float) -> float:
    """target level `db` below the voice RMS (db negative, e.g. -14 = -14 dB under the voice)"""
    return voice_rms * 10 ** (db / 20)

# ---------------- earthquake rumble (existing brown-noise pattern, retimed) ----------------
from scipy.signal import lfilter
white = rng.standard_normal(N)
brown = np.cumsum(white)
brown /= np.max(np.abs(brown))
hp_a = 1.0 - np.exp(-2 * np.pi * 20.0 / SR)
hp = lfilter([1.0, -1.0], [1.0, -(1.0 - hp_a)], brown)
hp /= np.max(np.abs(hp))
# low sine sweep 45->28 Hz for tonal body under the peak
t_rel = np.clip(T - 32.9, 0, None)
freq = 45.0 - 17.0 * np.clip((T - 32.9) / 7.2, 0, 1)
phase = 2 * np.pi * np.cumsum(freq) / SR
sine = 0.55 * np.sin(phase)
# envelope: start ~32.9 s ("Ya" 33.072), peak 33.07-36, decay to zero by ~41
rum_env = env_from([(0, 0), (32.9, 0.0), (33.07, 1.0), (33.6, 1.0), (36.0, 0.85), (38.5, 0.35), (41.0, 0.0), (DUR, 0.0)])
rumble = rum_env * (0.8 * hp + sine)
rumble /= np.max(np.abs(rumble)) + 1e-12
rumble *= under(-14) / (np.max(np.abs(rumble)) + 1e-12)

# ---------------- impact thuds at the kicks (33.072 / 33.55) ----------------
def thud(at: float, amp: float) -> np.ndarray:
    n0 = int(at * SR)
    dur = 0.45
    m = int(dur * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    f = 90.0 - 55.0 * np.clip(tt / dur, 0, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt / 0.12)
    click = rng.standard_normal(m) * np.exp(-tt / 0.006) * 0.5
    out = body + click
    out /= np.max(np.abs(out)) + 1e-12
    out *= amp
    seg = np.zeros(N)
    seg[n0 : n0 + m] = out
    return seg

thuds = thud(33.072, 1.0) + thud(33.554, 0.7)
thuds *= under(-14) / (np.max(np.abs(thuds)) + 1e-12)

# ---------------- item pickup whoosh+pop at each named item ----------------
def whoosh_pop(at: float) -> np.ndarray:
    """soft rising filtered-noise whoosh (~0.18 s) into a short pop; lands ON the word onset"""
    n0 = max(0, int((at - 0.18) * SR))
    dur = 0.32
    m = int(dur * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    # whoosh: band-passed noise sweep, centre 400->1200 Hz
    centre = 400.0 + 800.0 * np.clip(tt / 0.2, 0, 1)
    w2 = rng.standard_normal(m)
    from scipy.signal import butter, filtfilt
    b, a = butter(2, [max(60, centre[0]) / (SR / 2), min(0.99, centre[-1] * 1.5 / (SR / 2))], btype="band")
    w2 = filtfilt(b, a, w2)
    w2 /= np.max(np.abs(w2)) + 1e-12
    swoosh = w2 * np.sin(np.pi * np.clip(tt / 0.2, 0, 1)) ** 2 * (tt < 0.22)
    # pop: tiny sine blip 700->350 Hz, 80 ms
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

# whooshes land just BEFORE each word peak: at the item word onset
sfx_whoosh = (whoosh_pop(10.976) + whoosh_pop(15.493) + whoosh_pop(20.102) + whoosh_pop(24.894))
sfx_whoosh *= under(-16) / (np.max(np.abs(sfx_whoosh)) + 1e-12)

# ---------------- flashlight click at "linterna" (29.099) ----------------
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

click = click_fx(29.099) + click_fx(30.97)  # on at "linterna", again when the beam lights ("oscuras")
click *= under(-14) / (np.max(np.abs(click)) + 1e-12)

# ---------------- paper shuffle under "documentos ... papeles" (20.1-21.6) ----------------
shuffle = np.zeros(N)
r2 = np.random.default_rng(77)
for i, at in enumerate(np.arange(20.15, 21.55, 0.22)):
    n0 = int(at * SR)
    m = int(0.08 * SR)
    m = min(m, N - n0)
    tt = np.arange(m) / SR
    from scipy.signal import butter, filtfilt
    b, a = butter(2, [900 / (SR / 2), 3800 / (SR / 2)], btype="band")
    w2 = r2.standard_normal(m)
    w2 = filtfilt(b, a, w2)
    w2 /= np.max(np.abs(w2)) + 1e-12
    shuffle[n0 : n0 + m] += w2 * np.exp(-tt / 0.02) * (0.5 + 0.5 * ((i % 2)))
shuffle *= under(-16) / (np.max(np.abs(shuffle)) + 1e-12)

# ---------------- subtle tension drone bed (A minor sub pulse), ducked under the voice ----------------
# 110 Hz A2 with a slow 8th-note-ish amplitude pulse (~80 BPM = 0.75 s), -20 dB under voice RMS,
# rises slightly into the quake, resolves out by 44 s. Kept very quiet so the voice stays on top.
pulse_t = (T % 0.75) / 0.75
pulse = np.sin(np.pi * pulse_t) ** 2
drone_f = 110.0
drone = np.sin(2 * np.pi * drone_f * T) + 0.35 * np.sin(2 * np.pi * drone_f * 1.5 * T)  # A + E (fifth)
drone *= pulse
dr_env = env_from([(0, 0), (4.0, 0.0), (6.0, 0.5), (20.0, 0.6), (28.0, 0.7), (33.0, 1.0), (36.0, 0.9), (40.0, 0.5), (43.0, 0.2), (44.5, 0.0), (DUR, 0.0)])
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
w = wave.open("/home/echeq/Projects/CheapAnimation/work/quake60/audio/mix2.wav", "wb")
w.setnchannels(1)
w.setsampwidth(2)
w.setframerate(SR)
w.writeframes(mix_i.tobytes())
w.close()

print(f"voice_rms {voice_rms:.4f}  peak {np.max(np.abs(mix)):.4f}  samples {N}  dur {N/SR:.4f}s")
