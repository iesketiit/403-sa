# tools/voz — Clonación de voz gratis (Chatterbox, local)

Herramienta personal para clonar tu voz y generar locuciones (reels, anuncios, intros
de "NO TODOS ENTRAN"). Usa **Chatterbox Multilingual** de Resemble AI:

- **Gratis y sin límites**: todo corre en tu PC, sin cuentas ni claves.
- **Licencia MIT**: se permite el uso comercial.
- **Español nativo** (`--idioma es`) y 22 idiomas más.

No forma parte del sitio: Vite no la compila y nada de aquí llega al navegador.

## 1. Instalación en Windows (una vez)

Necesitas **Python 3.11**: https://www.python.org/downloads/release/python-3119/
(marca *Add python.exe to PATH*). Después, en PowerShell:

```powershell
cd ruta\a\403-sa\tools\voz
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

> Si PowerShell bloquea `Activate.ps1`, ejecuta una vez
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` y vuelve a intentarlo.

**¿Tienes tarjeta gráfica NVIDIA?** Instala además PyTorch con CUDA. Es mucho más rápido:

```powershell
pip install torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cu124
```

Para comprobar qué se va a usar: `python voz.py info`.

La primera vez que generes un audio, el programa descarga el modelo, varios GB, desde
Hugging Face. Después funciona sin internet.

## 2. Graba tu muestra

- Graba **10-15 segundos** de tu voz. El modelo solo usa los primeros 10 s.
- Solo tu voz: sin música, eco ni ruido de fondo. El micrófono del móvil en una habitación
  con cortinas o ropa alrededor sirve.
- Graba con el tono con el que quieras sonar. Para la voz de El Rey: grave, pausada y firme.
- Guárdala en `tools/voz/muestras/` (por ejemplo `muestras/mi-voz.wav`). La carpeta está
  ignorada por git y tu voz no se sube.

## 3. Uso

```powershell
python voz.py hablar "NO TODOS ENTRAN. Código 403."
python voz.py hablar --archivo guion.txt --salida salidas\reel.wav

# Tono dramático / cinematográfico
python voz.py hablar "Esta noche, solo los elegidos." --emocion 0.7 --cfg 0.3

# Repetir exactamente la misma toma
python voz.py hablar "..." --semilla 403
```

| Opción | Para qué |
|---|---|
| `--emocion` | Intensidad expresiva (0.5 normal, 0.7+ dramático; acelera el habla) |
| `--cfg` | Ritmo: bájalo a ~0.3 para un habla más pausada |
| `--muestra` | Elegir la grabación si tienes varias en `muestras/` |
| `--semilla` | Fija la toma para poder repetirla |

Los textos largos se trocean por frases y se unen automáticamente. Los audios se guardan en
`tools/voz/salidas/` en formato WAV.

> Chatterbox añade una marca de agua inaudible (PerTh) que identifica el audio como
> generado por IA. No afecta a la calidad.
