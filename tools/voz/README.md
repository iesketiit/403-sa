# tools/voz — Clonación de voz (Fish Audio)

Herramienta personal de línea de comandos para clonar tu voz y generar locuciones
(reels, anuncios, intros de "NO TODOS ENTRAN"). No forma parte del sitio: Vite no la
compila y nada de aquí llega al navegador.

## 1. Instalación (una vez)

```bash
cd tools/voz
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # y pega tu FISH_API_KEY
```

La clave se crea en https://fish.audio/app/api-keys/. `.env` está en `.gitignore`.

## 2. Graba tus muestras

- Guárdalas en `tools/voz/muestras/`. La carpeta está ignorada y tus audios no se suben.
- Graba entre 30 s y unos pocos minutos en total, solo tu voz, sin música ni eco.
- Usa el mismo tono con el que quieras sonar. Para la voz de El Rey: grave, pausada y firme.

## 3. Uso

```bash
# Crear tu voz (modelo privado). Guarda el ID en .env automáticamente.
python voz.py clonar muestras/*.wav --titulo "Mi voz 403"

# Opcional, mejora la calidad: el texto exacto de cada muestra, en el mismo orden
python voz.py clonar muestras/a.wav muestras/b.wav \
  --transcripcion "Texto de a" --transcripcion "Texto de b"

# Generar audio
python voz.py hablar "NO TODOS ENTRAN. Código 403."
python voz.py hablar --archivo guion.txt --salida salidas/reel.mp3 --velocidad 0.95

# Utilidades
python voz.py listar     # tus voces (★ = la activa)
python voz.py saldo      # créditos de la API
```

Los audios se guardan en `tools/voz/salidas/`.
