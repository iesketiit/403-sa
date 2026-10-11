#!/usr/bin/env python3
"""Genera assets/audio/sfx.wav: cama sonora y efectos sincronizados con index.html.

Todo es síntesis propia (sin samples de terceros). Los tiempos deben coincidir con
las constantes de la composición: TOTAL, búsquedas, ruleta, puerta y revelación.
Uso: python scripts/sfx.py   (requiere numpy y soundfile)
"""

from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000
TOTAL = 26.5
rng = np.random.default_rng(403)
out = np.zeros(int(SR * TOTAL))


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def place(sig, at, gain=1.0):
    i = int(at * SR)
    j = min(len(out), i + len(sig))
    out[i:j] += sig[: j - i] * gain


def env(dur, attack, release):
    t = t_axis(dur)
    e = np.minimum(1, t / max(attack, 1e-4))
    return e * np.exp(-t / release)


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


# --- Cama: drone grave en La (55 Hz + quinta) con respiración lenta -----------------
t = t_axis(TOTAL)
lfo = 0.6 + 0.4 * np.sin(2 * np.pi * 0.08 * t)
drone = (np.sin(2 * np.pi * 55 * t) + 0.5 * np.sin(2 * np.pi * 82.5 * t) + 0.25 * np.sin(2 * np.pi * 110.3 * t))
air = lowpass(rng.standard_normal(len(t)), 400) * 0.6
swell = np.clip((t - 15.0) / 2.0, 0, 1) * np.clip((17.2 - t) / 0.2, 0, 1)  # crece antes de la revelación
bed = (drone * 0.12 + air * 0.05) * lfo * (1 + 1.5 * swell)
# Solo durante el silencio de la canción (11,1 s → 17 s): la música cubre el resto
bed *= np.clip((t - 10.6) / 0.6, 0, 1) * np.clip((17.1 - t) / 0.1, 0, 1)
out += bed

# --- S1: teclado de la búsqueda y "pop" de cada resultado --------------------------
def click():
    d = 0.03
    return rng.standard_normal(int(SR * d)) * env(d, 0.001, 0.006)

for start, query in [(1.05, "gaby"), (2.85, "sol"), (4.65, "nath")]:
    for i in range(len(query)):
        place(click(), start + i * 0.11, 0.18)

def pop(freq=880):
    d = 0.25
    tt = t_axis(d)
    return np.sin(2 * np.pi * freq * tt * (1 + 0.4 * np.exp(-tt * 30))) * env(d, 0.002, 0.06)

for at in (1.75, 3.55, 5.25):
    place(pop(), at, 0.22)

# --- Whooshes de transición --------------------------------------------------------
def whoosh(d=0.8):
    tt = t_axis(d)
    n = rng.standard_normal(len(tt))
    shape = np.sin(np.pi * tt / d) ** 2
    return lowpass(n, 2500) * shape

place(whoosh(0.9), 6.3, 0.35)
place(whoosh(0.7), 12.6, 0.3)

# --- S2: ticks de la ruleta (mismo easing que GSAP power4.out = 1-(1-p)^5) --------
T0, DUR = 7.6, 4.7
SEG, WIN = 10, 3  # participantes únicos y posición de la ganadora en la ruleta
ANG = 360 / SEG
THETA_F = 360 * 6 - WIN * ANG + 6
def tick():
    d = 0.045
    tt = t_axis(d)
    return (np.sin(2 * np.pi * 2400 * tt) * 0.5 + rng.standard_normal(len(tt)) * 0.5) * env(d, 0.0005, 0.008)

last = -1.0
n = 0
while True:
    theta = ANG / 2 + ANG * n
    if theta > THETA_F:
        break
    p = 1 - (1 - theta / THETA_F) ** (1 / 5)
    at = T0 + p * DUR
    if at - last >= 0.035:
        place(tick(), at, 0.22)
        last = at
    n += 1

def ding():
    d = 2.2
    tt = t_axis(d)
    tone = sum(np.sin(2 * np.pi * f * tt) * g for f, g in [(660, 1), (990, 0.5), (1320, 0.25)])
    return tone * env(d, 0.003, 0.6)

place(ding(), T0 + DUR, 0.18)

# --- S3: puerta (rumor grave + crujido) --------------------------------------------
d = 2.6
tt = t_axis(d)
creak_f = 140 + 60 * np.sin(2 * np.pi * 0.7 * tt) + 25 * np.sin(2 * np.pi * 9 * tt)
creak = np.sin(2 * np.pi * np.cumsum(creak_f) / SR) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 13 * tt)))
rumble = lowpass(rng.standard_normal(len(tt)), 120) * 3
door = (creak * 0.25 + rumble * 0.6) * np.sin(np.pi * tt / d)
place(door, 13.8, 0.5)

# Subida hacia el destello
d = 1.4
tt = t_axis(d)
riser = lowpass(rng.standard_normal(len(tt)), 3000) * (tt / d) ** 2
place(riser, 15.6, 0.35)

# --- S4: golpes de revelación y brillo ---------------------------------------------
def boom(d=2.5, f0=48):
    tt = t_axis(d)
    f = f0 * (1 + 1.2 * np.exp(-tt * 8))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR)
    return body * env(d, 0.004, 0.7) + lowpass(rng.standard_normal(len(tt)), 300) * env(d, 0.002, 0.15) * 2

place(boom(), 17.0, 0.9)
place(boom(2.0, 55), 21.1, 0.6)

d = 1.6
tt = t_axis(d)
shimmer = sum(np.sin(2 * np.pi * f * tt + k) for k, f in enumerate([2093, 2637, 3136, 4186]))
shimmer *= env(d, 0.05, 0.45) * (0.6 + 0.4 * np.sin(2 * np.pi * 7 * tt))
place(shimmer, 18.1, 0.05)

# --- Normalización suave y escritura ------------------------------------------------
out = np.tanh(out * 1.2) / np.tanh(1.2)
out *= 0.7 / np.max(np.abs(out))
dest = Path(__file__).resolve().parent.parent / "assets" / "audio" / "sfx.wav"
sf.write(dest, out.astype(np.float32), SR)
print(f"✔ {dest} ({TOTAL}s)")
