"""Original score and sound effects, synthesised to match plan.json. Adds narration from voice/ when it is there."""
import json, pathlib, wave
import numpy as np
here = pathlib.Path(__file__).parent
SR = 44100
plan = {s["id"]: s for s in json.loads((here / "plan.json").read_text("utf-8"))}
order = list(plan.values()); total = order[-1]["at"] + order[-1]["d"]
mix, fx = np.zeros(int(total * SR) + SR * 4), np.zeros(int(total * SR) + SR * 4)
rng = np.random.default_rng(7)

def put(buf, t, x, g=1.0):
    i = int(t * SR); n = min(len(x), len(buf) - i)
    if i >= 0 and n > 0: buf[i:i + n] += x[:n] * g
def T(d): return np.arange(int(d * SR)) / SR
def low(x, k): return np.convolve(x, np.ones(k) / k, "same")
def taiko(deep=1.0):
    t = T(1.1); f = (58 + 70 * np.exp(-t * 26)) * deep
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5) + low(rng.normal(size=len(t)), 14) * np.exp(-t * 55) * 1.2
def koto(f):
    t = T(1.8); return sum(np.sin(2 * np.pi * f * k * (1 + 0.0006 * k) * t) * np.exp(-t * (2.2 + k * 1.5)) / k for k in range(1, 8)) * np.minimum(1, t * 600)
def flute(f, d):
    t = T(d); env = np.minimum(1, t / 0.12) * np.minimum(1, (d - t) / 0.3)
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.009 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.7) - 0.03 * np.exp(-t * 14))) / SR
    return (np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph) + low(rng.normal(size=len(t)), 5) * 0.12) * env
def pad(freqs, d):
    t = T(d); env = np.minimum(1, t / 0.9) * np.minimum(1, (d - t) / 0.9)
    return sum(np.sin(2 * np.pi * f * (1 + dt) * t + dt * 900) for f in freqs for dt in (-0.003, 0, 0.003)) * env / len(freqs) / 3
def whoosh(d=0.6):
    n = rng.normal(size=int(d * SR)); t = np.linspace(0, 1, len(n)); return (low(n, 5) * t + low(n, 30) * (1 - t) * 2) * np.sin(np.pi * t) ** 2
def ring():
    t = T(1.6); return sum(np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, k in ((2310, 4), (3470, 5), (5120, 7), (6890, 9))) / 4
def thud(): t = T(0.5); return np.sin(2 * np.pi * (90 * t + 6 * np.exp(-t * 30))) * np.exp(-t * 12) + low(rng.normal(size=len(t)), 3) * np.exp(-t * 90)
def n(semi): return 220 * 2 ** (semi / 12)

DARK, WARM = [0, 1, 5, 7, 8, 12, 13, 17], [0, 2, 4, 7, 9, 12, 14, 16]
MOOD = {"night": (DARK, -12, 0.5, 0), "demon": (DARK, -24, 0.42, 2), "kabir": (WARM, -9, 0.5, 1), "upload": (WARM, -9, 0.42, 0), "sensei": (WARM, -9, 0.42, 0), "gap": (DARK, -9, 0.42, 1), "train": (WARM, -9, 0.32, 3), "agent": (WARM, -9, 0.42, 1), "battle": (DARK, -12, 0.3, 4), "dawn": (WARM, -9, 0.5, 0), "end": (WARM, -9, 0.5, 0)}
for s in order:
    scale, base, beat, drums = MOOD[s["id"]]; a, d = s["at"], s["d"]
    put(mix, a, pad([n(base), n(base + 7), n(base + 12), n(base + scale[2])], d + 0.8), 0.16)
    if s["id"] != "demon":
        k = 2
        for i in range(int(d / beat)):
            if rng.random() < 0.72: k = int(np.clip(k + rng.integers(-2, 3), 0, 7)); put(mix, a + i * beat, koto(n(base + 12 + scale[k])), 0.10)
    if s["id"] in ("night", "kabir", "train", "dawn", "end"):
        t = a + 0.6
        for k in (4, 5, 3, 4, 2, 5, 7, 5):
            if t + 1.5 > a + d: break
            put(mix, t, flute(n(base + 24 + scale[k] - 12), 1.4), 0.085); t += beat * 4
    for i in range(int(d / beat)):
        on = {0: False, 1: i % 8 == 0, 2: i % 4 in (0, 3), 3: i % 4 in (0, 2, 3), 4: i % 8 in (0, 2, 3, 4, 6, 7)}[drums]
        if on: put(mix, a + i * beat, taiko(1.0 if i % 4 == 0 else 1.35), 0.34 if i % 4 == 0 else 0.2)
    put(fx, a - 0.2, whoosh(0.5), 0.35)
A = lambda i, x=0.0: plan[i]["at"] + x
D = lambda i: plan[i]["d"]
for x in (1.6, 2.5, 3.4): put(fx, A("demon", x), taiko(0.8), 0.6)
t = T(2.8); put(fx, A("demon", 2.2), low(np.sin(2 * np.pi * np.cumsum(62 + 14 * np.sin(2 * np.pi * 23 * t)) / SR) * 2 + rng.normal(size=len(t)), 9) * np.sin(np.pi * t / 2.8), 0.35)
for x in (A("demon", 5.45), A("sensei", D("sensei") * 0.58 + 0.13), A("train", D("train") * 0.62 + 1.85), A("agent", D("agent") * 0.46 + 2.53)): put(fx, x, thud(), 0.9)
for i in range(4): put(fx, A("sensei", 1.3 + i * 0.9), koto(n(24 + i * 2)), 0.12)
b = A("battle", D("battle") * 0.4)
put(fx, A("battle", D("battle") * 0.2), ring(), 0.35)
cut = b + D("battle") * 0.1 + 0.35
put(fx, cut - 0.75, whoosh(0.9), 0.9); put(fx, cut, ring(), 0.5); put(fx, cut, taiko(0.7), 1.0)
t = T(3.2); put(fx, cut, low(rng.normal(size=len(t)), 12) * np.exp(-t * 1.6), 0.7)
put(fx, A("end", 0.7), ring(), 0.12); put(fx, A("end", 0.7), taiko(), 0.6)

wet = np.copy(mix)
for dly, g in ((0.031, .3), (0.067, .25), (0.113, .2), (0.19, .15), (0.29, .1)): k = int(dly * SR); wet[k:] += mix[:-k] * g
voice = np.zeros_like(mix); has = False
for s in order:
    for i, c in enumerate(s["cues"]):
        f = here / "voice" / f"{s['id']}_{i}.wav"
        if f.exists():
            with wave.open(str(f)) as w: x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float).reshape(-1, w.getnchannels()).mean(1) / 32768; r = w.getframerate()
            x = np.interp(np.arange(int(len(x) * SR / r)) * r / SR, np.arange(len(x)), x); put(voice, c["at"], x / max(1e-6, np.abs(x).max()), 0.85); has = True
duck = 1 - 0.62 * np.clip(low(np.abs(voice), 9000) * 12, 0, 1) if has else 1
out = np.tanh((wet * 0.95 + fx * 0.7) * duck * 1.1 + voice)[: int(total * SR)]
out *= 0.89 / np.abs(out).max(); f = int(0.6 * SR); out[-f:] *= np.linspace(1, 0, f)
with wave.open(str(here / "sound.wav"), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype("<i2").tobytes())
print("sound.wav", round(total, 1), "s", "with narration" if has else "without narration")
