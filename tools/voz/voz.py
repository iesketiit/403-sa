#!/usr/bin/env python3
"""Clonación de voz gratuita y local con Chatterbox Multilingual — 403 Events.

Todo corre en tu ordenador: sin API, sin claves, sin límites. Licencia MIT (uso comercial permitido).

Uso rápido:
    python voz.py info
    python voz.py hablar "NO TODOS ENTRAN. Código 403."
    python voz.py hablar --archivo guion.txt --salida salidas/reel.wav --emocion 0.7 --cfg 0.3
"""

from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime
from pathlib import Path

DIR = Path(__file__).resolve().parent
MUESTRAS = DIR / "muestras"
SALIDAS = DIR / "salidas"
EXTENSIONES_AUDIO = {".wav", ".mp3", ".m4a", ".flac", ".ogg"}
# El modelo genera como máximo ~40 s por llamada; se trocea el texto por frases.
MAX_CARACTERES = 250
PAUSA_SEGUNDOS = 0.3


def salir(mensaje: str, codigo: int = 1) -> None:
    print(f"✖ {mensaje}", file=sys.stderr)
    sys.exit(codigo)


def trocear(texto: str, limite: int = MAX_CARACTERES) -> list[str]:
    """Divide el texto en bloques de frases completas de hasta `limite` caracteres."""
    frases = [f.strip() for f in re.split(r"(?<=[.!?…])\s+|\n+", texto) if f.strip()]
    bloques: list[str] = []
    actual = ""
    for frase in frases:
        # Una frase demasiado larga se corta por comas y, si hace falta, por palabras.
        partes = [frase] if len(frase) <= limite else re.split(r"(?<=[,;:])\s+", frase)
        for parte in partes:
            while len(parte) > limite:
                corte = parte.rfind(" ", 0, limite)
                corte = corte if corte > 0 else limite
                if actual:
                    bloques.append(actual)
                    actual = ""
                bloques.append(parte[:corte].strip())
                parte = parte[corte:].strip()
            if not parte:
                continue
            if actual and len(actual) + 1 + len(parte) > limite:
                bloques.append(actual)
                actual = parte
            else:
                actual = f"{actual} {parte}".strip()
    if actual:
        bloques.append(actual)
    return bloques


def elegir_muestra(ruta: str | None) -> Path:
    if ruta:
        muestra = Path(ruta)
        if not muestra.is_file():
            salir(f"No existe la muestra: {muestra}")
    else:
        audios = sorted(p for p in MUESTRAS.glob("*") if p.suffix.lower() in EXTENSIONES_AUDIO)
        if not audios:
            salir(f"No hay muestras. Guarda un audio de tu voz (10-15 s) en {MUESTRAS}")
        if len(audios) > 1:
            nombres = ", ".join(p.name for p in audios)
            salir(f"Hay varias muestras ({nombres}). Elige una con --muestra.")
        muestra = audios[0]
    if muestra.suffix.lower() not in EXTENSIONES_AUDIO:
        salir(f"Formato no soportado ({muestra.suffix}). Usa: {', '.join(sorted(EXTENSIONES_AUDIO))}")
    return muestra


def dispositivo() -> str:
    import torch

    return "cuda" if torch.cuda.is_available() else "cpu"


def cmd_info(_: argparse.Namespace) -> None:
    import torch

    print(f"PyTorch {torch.__version__}")
    if torch.cuda.is_available():
        print(f"✔ GPU NVIDIA detectada: {torch.cuda.get_device_name(0)} (rápido)")
    else:
        print("• Sin GPU: se usará el procesador (funciona, pero tarda más).")
        print("  Si tienes NVIDIA, instala PyTorch con CUDA (ver README).")


def cmd_hablar(args: argparse.Namespace) -> None:
    if args.archivo:
        archivo = Path(args.archivo)
        if not archivo.is_file():
            salir(f"No existe el archivo de texto: {archivo}")
        texto = archivo.read_text(encoding="utf-8").strip()
    else:
        texto = " ".join(args.texto).strip()
    if not texto:
        salir("No hay texto. Pásalo entre comillas o con --archivo guion.txt")

    muestra = elegir_muestra(args.muestra)
    salida = Path(args.salida) if args.salida else SALIDAS / f"voz-{datetime.now():%Y%m%d-%H%M%S}.wav"
    if salida.suffix.lower() != ".wav":
        salir("La salida debe ser .wav (conviértela luego en CapCut/Premiere si necesitas mp3).")
    salida.parent.mkdir(parents=True, exist_ok=True)

    bloques = trocear(texto)

    import numpy as np
    import soundfile as sf
    import torch
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    if args.semilla is not None:
        torch.manual_seed(args.semilla)

    disp = dispositivo()
    print(f"Cargando modelo en {disp} (la primera vez descarga varios GB)…")
    modelo = ChatterboxMultilingualTTS.from_pretrained(device=disp)
    print(f"Clonando tu voz desde {muestra.name}…")
    modelo.prepare_conditionals(str(muestra), exaggeration=args.emocion)

    pausa = np.zeros(int(modelo.sr * PAUSA_SEGUNDOS), dtype=np.float32)
    partes: list[np.ndarray] = []
    for i, bloque in enumerate(bloques, 1):
        print(f"  [{i}/{len(bloques)}] {bloque[:60]}{'…' if len(bloque) > 60 else ''}")
        wav = modelo.generate(
            bloque,
            language_id=args.idioma,
            exaggeration=args.emocion,
            cfg_weight=args.cfg,
            temperature=args.temperatura,
        )
        if partes:
            partes.append(pausa)
        partes.append(wav.squeeze(0).cpu().numpy().astype(np.float32))

    sf.write(str(salida), np.concatenate(partes), modelo.sr)
    print(f"✔ Audio guardado en {salida}")


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Clona tu voz gratis y en local con Chatterbox.")
    sub = p.add_subparsers(dest="comando", required=True)

    sub.add_parser("info", help="Comprueba si se usará la GPU o el procesador").set_defaults(func=cmd_info)

    h = sub.add_parser("hablar", help="Genera un audio con tu voz clonada")
    h.add_argument("texto", nargs="*", help="Texto a locutar")
    h.add_argument("--archivo", help="Leer el texto desde un archivo .txt (UTF-8)")
    h.add_argument("--muestra", help="Audio de referencia (por defecto, el único en muestras/)")
    h.add_argument("--salida", help="Ruta del .wav de salida")
    h.add_argument("--idioma", default="es", help="Código de idioma (es, en, fr, pt…)")
    h.add_argument("--emocion", type=float, default=0.5,
                   help="Intensidad expresiva 0.25-2.0 (0.7 = dramático)")
    h.add_argument("--cfg", type=float, default=0.5,
                   help="Ritmo/fidelidad 0-1 (0.3 = más pausado, ideal con --emocion alta)")
    h.add_argument("--temperatura", type=float, default=0.8, help="Variación entre tomas 0.05-5")
    h.add_argument("--semilla", type=int, help="Fija una semilla para repetir la misma toma")
    h.set_defaults(func=cmd_hablar)
    return p


def main() -> None:
    # Consolas de Windows con cp1252: evita errores al imprimir acentos y símbolos.
    for flujo in (sys.stdout, sys.stderr):
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(encoding="utf-8", errors="replace")
    args = parser().parse_args()
    try:
        args.func(args)
    except ImportError as e:
        salir(f"Falta una dependencia ({e.name}). Ejecuta: pip install -r requirements.txt")
    except KeyboardInterrupt:
        salir("Cancelado.", 130)


if __name__ == "__main__":
    main()
