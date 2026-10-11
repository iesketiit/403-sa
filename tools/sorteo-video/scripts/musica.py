#!/usr/bin/env python3
"""Prepara assets/audio/musica.wav desde una canción: recorte alineado y ducking bajo la voz.

Uso: python scripts/musica.py <cancion.mp3>
El golpe de la canción (DROP_SRC) cae en DROP_VIDEO (destello / revelación).
"""

import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000
TOTAL = 26.5
DROP_SRC = 80.557   # regreso del ritmo tras el silencio en "Las Piponas" (instrumental)
DROP_VIDEO = 17.0
# (inicio, fin) de cada frase de la locución en el video
VOZ = [(0.8, 5.33), (7.3, 10.69), (13.7, 15.27), (18.3, 20.06), (21.1, 25.34)]
DUCK, RAMPA = 0.28, 0.25

src = sys.argv[1]
dest = Path(__file__).resolve().parent.parent / "assets" / "audio" / "musica.wav"
offset = DROP_SRC - DROP_VIDEO
raw = subprocess.run(
    ["ffmpeg", "-loglevel", "error", "-ss", f"{offset:.3f}", "-t", str(TOTAL), "-i", src,
     "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", str(SR), "-ac", "2", "-f", "f32le", "-"],
    check=True, capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
t = np.arange(len(x)) / SR

g = np.ones_like(t)
for a, b in VOZ:
    entra = np.clip((t - (a - RAMPA)) / RAMPA, 0, 1)
    sale = np.clip(((b + RAMPA) - t) / RAMPA, 0, 1)
    g = np.minimum(g, 1 - (1 - DUCK) * np.minimum(entra, sale))
g *= np.clip(t / 0.4, 0, 1) * np.clip((TOTAL - t) / 1.4, 0, 1)
x *= g[:, None]
sf.write(dest, x, SR)
print(f"✔ {dest} (canción desde {offset:.2f}s, golpe en {DROP_VIDEO}s)")
