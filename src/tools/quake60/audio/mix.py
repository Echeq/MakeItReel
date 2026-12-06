# HISTORICAL (pre-migration paths): inputs/outputs under work/quake60/ … are now extra/quake60/…; kept as record — see docs/MIGRATION-PLAN.md §3.5.
# quake60 audio mix: voice + earthquake rumble + 2 impact thuds, exact 40.0 s @ 48 kHz.
# Self-contained numpy/scipy. Pre-loudnorm; loudnorm happens at mux.
import numpy as np
import wave

SR = 48000
DUR = 40.0
N = int(SR * DUR)  # 1_920_000 samples = 1200 frames @ 30 fps
T = np.arange(N) / SR
rng = np.random.default_rng(60)

def read_wav(path: str) -> np.ndarray:
    w = wave.open(path)
    assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2
    data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0
    w.close()
    return data

# ---------------- voice: placed at t=0 ----------------
voice = np.zeros(N)
v = read_wav("/home/echeq/Projects/CheapAnimation/work/quake60/voice/voice.wav")
voice[: len(v)] = v

# voice peak normalization reference (keep voice untouched; scale FX relative to it)
voice_rms = float(np.sqrt(np.mean(voice**2)))

def env_from(pts, n=N):
    """piecewise-linear envelope over time points (s, gain)"""
    xs = np.array([p[0] for p in pts])
    ys = np.array([p[1] for p in pts])
    return np.interp(T, xs, ys)

# ---------------- earthquake rumble: brown-ish noise, band-limited to low freq ----------------
# white -> cumulative sum (brown, -6 dB/oct) -> high-pass at ~20 Hz so DC doesn't blow up
white = rng.standard_normal(N)
brown = np.cumsum(white)
brown /= np.max(np.abs(brown))  # normalize amplitude
# simple one-pole high-pass at 20 Hz to remove DC drift
hp_a = 1.0 - np.exp(-2 * np.pi * 20.0 / SR)
hp = np.zeros(N)
prev_x = prev_y = 0.0
for i in range(N):  # small N loop is fine (1.9M) but do it vectorized instead
    pass
# vectorized lfilter via scipy
from scipy.signal import lfilter
hp = lfilter([1.0, -1.0], [1.0, -(1.0 - hp_a)], brown)
hp /= np.max(np.abs(hp))

# also a low sine sweep 45->28 Hz for tonal body under the peak
f0, f1 = 45.0, 28.0
t_rel = np.clip(T - 27.8, 0, None)
freq = f0 - (f0 - f1) * np.clip((T - 27.8) / 7.2, 0, 1)
phase = 2 * np.pi * np.cumsum(freq) / SR
sine = 0.55 * np.sin(phase)

# rumble envelope: start ~27.8 s, peak 28.0-31 s, decay to zero by ~35 s
rum_env = env_from([(0, 0), (27.8, 0.0), (28.0, 1.0), (28.4, 1.0), (31.0, 0.85), (33.5, 0.35), (35.0, 0.0), (DUR, 0.0)])
rumble = rum_env * (0.8 * hp + sine)
rumble /= np.max(np.abs(rumble)) + 1e-12

# FX target: ~-18 dB under voice level. Voice is the loud element; scale rumble so its RMS
# during the quake window sits ~18 dB below the voice RMS.
quake_win = (T >= 28.0) & (T <= 31.0)
rumble_rms = float(np.sqrt(np.mean(rumble[quake_win] ** 2))) + 1e-12
rum_gain = (voice_rms * 10 ** (-18 / 20)) / rumble_rms
rumble *= rum_gain

# ---------------- impact thuds at the KICKS (~28.09 s and ~28.6 s) ----------------
def thud(at: float, amp: float) -> np.ndarray:
    n0 = int(at * SR)
    dur = 0.45
    m = int(dur * SR)
    if n0 + m > N:
        m = N - n0
    tt = np.arange(m) / SR
    # pitched-down body: decaying sine sweep 90->35 Hz + a click transient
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

# thuds sit at ~-14 dB under voice: present but under the rumble bed's peak moment
thuds = thud(28.09, 1.0) + thud(28.6, 0.7)
thuds *= (voice_rms * 10 ** (-14 / 20)) / (np.max(np.abs(thuds)) + 1e-12)

# ---------------- mix ----------------
mix = voice + rumble + thuds
# safety limiter (tanh soft clip only if near/above full scale)
peak = np.max(np.abs(mix))
if peak > 0.999:
    mix = np.tanh(mix / peak * 0.95)
    print(f"soft-clipped, pre-limiter peak {peak:.3f}")

mix_i = (mix * 32767.0).astype(np.int16)
w = wave.open("/home/echeq/Projects/CheapAnimation/work/quake60/audio/mix.wav", "wb")
w.setnchannels(1)
w.setsampwidth(2)
w.setframerate(SR)
w.writeframes(mix_i.tobytes())
w.close()

print(f"voice_rms {voice_rms:.4f}  peak {np.max(np.abs(mix)):.4f}  samples {N}  dur {N/SR:.4f}s")
print(f"rumble gain {rum_gain:.4f} ({20*np.log10(rum_gain):.1f} dB rel full)  thud gain {20*np.log10((voice_rms*10**(-14/20))):.1f} dB rel voice")
