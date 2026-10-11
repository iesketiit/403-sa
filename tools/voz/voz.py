#!/usr/bin/env python3
"""Clonación de voz con Fish Audio — herramienta personal de 403 Events.

Uso rápido:
    python voz.py clonar muestras/*.wav --titulo "Mi voz"
    python voz.py hablar "NO TODOS ENTRAN. Código 403."
    python voz.py hablar --archivo guion.txt --salida salidas/reel.mp3
    python voz.py listar
    python voz.py saldo

La clave se lee de FISH_API_KEY (entorno o tools/voz/.env). Nunca se sube al repo.
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime
from pathlib import Path

DIR = Path(__file__).resolve().parent
ENV_PATH = DIR / ".env"
SALIDAS = DIR / "salidas"
EXTENSIONES_AUDIO = {".wav", ".mp3", ".m4a", ".flac", ".ogg", ".opus", ".webm", ".aac"}


def cargar_env() -> None:
    """Carga tools/voz/.env sin pisar variables ya definidas en el entorno."""
    if not ENV_PATH.exists():
        return
    for linea in ENV_PATH.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        clave, valor = linea.split("=", 1)
        clave, valor = clave.strip(), valor.strip().strip('"').strip("'")
        if valor and not os.environ.get(clave):
            os.environ[clave] = valor


def guardar_en_env(clave: str, valor: str) -> None:
    """Escribe o reemplaza una variable en tools/voz/.env."""
    lineas = ENV_PATH.read_text(encoding="utf-8").splitlines() if ENV_PATH.exists() else []
    nueva = f"{clave}={valor}"
    for i, linea in enumerate(lineas):
        if linea.strip().startswith(f"{clave}="):
            lineas[i] = nueva
            break
    else:
        lineas.append(nueva)
    ENV_PATH.write_text("\n".join(lineas) + "\n", encoding="utf-8")


def salir(mensaje: str, codigo: int = 1) -> None:
    print(f"✖ {mensaje}", file=sys.stderr)
    sys.exit(codigo)


def cliente():
    try:
        from fishaudio import FishAudio
    except ImportError:
        salir("Falta el SDK. Ejecuta: pip install -r tools/voz/requirements.txt")
    if not os.environ.get("FISH_API_KEY"):
        salir(f"Falta FISH_API_KEY. Copia .env.example a {ENV_PATH} y pega tu clave.")
    return FishAudio()


def cmd_clonar(args: argparse.Namespace) -> None:
    rutas = [Path(m) for m in args.muestras]
    for ruta in rutas:
        if not ruta.is_file():
            salir(f"No existe la muestra: {ruta}")
        if ruta.suffix.lower() not in EXTENSIONES_AUDIO:
            salir(f"Formato no soportado ({ruta.suffix}): {ruta}")
    if args.transcripcion and len(args.transcripcion) != len(rutas):
        salir("Debe haber una --transcripcion por cada muestra, en el mismo orden.")

    print(f"Subiendo {len(rutas)} muestra(s) y creando el modelo «{args.titulo}» (privado)…")
    voz = cliente().voices.create(
        title=args.titulo,
        voices=[r.read_bytes() for r in rutas],
        description=args.descripcion,
        texts=args.transcripcion or None,
        visibility="private",
        enhance_audio_quality=not args.sin_mejora,
    )
    guardar_en_env("FISH_VOICE_ID", voz.id)
    print(f"✔ Voz creada: {voz.id} (estado: {voz.state})")
    print(f"  Guardada como FISH_VOICE_ID en {ENV_PATH.name}; `hablar` la usará por defecto.")


def cmd_hablar(args: argparse.Namespace) -> None:
    if args.archivo:
        texto = Path(args.archivo).read_text(encoding="utf-8").strip()
    else:
        texto = " ".join(args.texto).strip()
    if not texto:
        salir("No hay texto. Pásalo entre comillas o con --archivo guion.txt")

    voz_id = args.voz or os.environ.get("FISH_VOICE_ID")
    if not voz_id:
        salir("No hay voz. Ejecuta primero `clonar` o pasa --voz <id>.")

    salida = Path(args.salida) if args.salida else SALIDAS / f"voz-{datetime.now():%Y%m%d-%H%M%S}.{args.formato}"
    salida.parent.mkdir(parents=True, exist_ok=True)

    print(f"Generando {len(texto)} caracteres con la voz {voz_id}…")
    audio = cliente().tts.convert(
        text=texto,
        reference_id=voz_id,
        format=args.formato,
        latency=args.latencia,
        speed=args.velocidad,
        model=args.modelo,
    )
    salida.write_bytes(audio)
    print(f"✔ Audio guardado en {salida}")


def cmd_listar(_: argparse.Namespace) -> None:
    pagina = cliente().voices.list(self_only=True, page_size=50, sort_by="created_at")
    if not pagina.items:
        print("No tienes voces creadas todavía.")
        return
    actual = os.environ.get("FISH_VOICE_ID")
    for v in pagina.items:
        marca = "★" if v.id == actual else " "
        print(f"{marca} {v.id}  {v.title}  [{v.state}, {v.visibility}]")


def cmd_saldo(_: argparse.Namespace) -> None:
    creditos = cliente().account.get_credits()
    print(f"Créditos disponibles: {creditos.credit}")


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Clona tu voz y genera audios con Fish Audio.")
    sub = p.add_subparsers(dest="comando", required=True)

    c = sub.add_parser("clonar", help="Crea un modelo privado con tus muestras de voz")
    c.add_argument("muestras", nargs="+", help="Archivos de audio con tu voz (limpios, sin música)")
    c.add_argument("--titulo", default="Mi voz", help="Nombre del modelo")
    c.add_argument("--descripcion", help="Descripción opcional")
    c.add_argument("--transcripcion", action="append", help="Texto exacto de cada muestra (repetir, mismo orden)")
    c.add_argument("--sin-mejora", action="store_true", help="No aplicar limpieza de audio automática")
    c.set_defaults(func=cmd_clonar)

    h = sub.add_parser("hablar", help="Genera un audio con tu voz clonada")
    h.add_argument("texto", nargs="*", help="Texto a locutar")
    h.add_argument("--archivo", help="Leer el texto desde un archivo .txt")
    h.add_argument("--voz", help="ID de la voz (por defecto FISH_VOICE_ID)")
    h.add_argument("--salida", help="Ruta del archivo de salida")
    h.add_argument("--formato", choices=["mp3", "wav", "opus"], default="mp3")
    h.add_argument("--velocidad", type=float, help="Multiplicador de velocidad, p. ej. 0.9 o 1.1")
    h.add_argument("--latencia", choices=["normal", "balanced"], default="normal",
                   help="normal = más calidad (recomendado para locuciones)")
    h.add_argument("--modelo", choices=["s2-pro", "s1"], default="s2-pro")
    h.set_defaults(func=cmd_hablar)

    sub.add_parser("listar", help="Lista tus voces").set_defaults(func=cmd_listar)
    sub.add_parser("saldo", help="Muestra tus créditos de la API").set_defaults(func=cmd_saldo)
    return p


def main() -> None:
    cargar_env()
    args = parser().parse_args()
    try:
        args.func(args)
    except Exception as e:  # noqa: BLE001 — mensajes legibles para uso personal
        try:
            from fishaudio.exceptions import APIError, AuthenticationError
        except ImportError:
            salir(f"{type(e).__name__}: {e}")
        if isinstance(e, AuthenticationError):
            salir("Clave inválida (401). Revisa FISH_API_KEY.")
        if isinstance(e, APIError):
            salir(f"Fish Audio respondió HTTP {e.status}: {e.message}")
        salir(f"{type(e).__name__}: {e}")


if __name__ == "__main__":
    main()
