# tools/sorteo-video — Video de sorteo 403 (HyperFrames)

Video vertical 1080×1920 de 26,5 s con motion graphics, hecho en HTML + GSAP con
[HyperFrames](https://github.com/heygen-com/hyperframes) (versión fijada en `package.json`):

1. **0–7 s:** búsqueda de participantes en una interfaz de comentarios estilo red social.
2. **7–13 s:** ruleta con 12 nombres que cae en la ganadora.
3. **13–17 s:** la puerta 403 se abre hacia la luz.
4. **17–26,5 s:** revelación con la máscara de El Rey, el nombre de la ganadora y el cierre "NO TODOS ENTRAN · Código 403".

## Cambiar ganadora / participantes

Edita en `index.html` las constantes `COMENTARIOS` (usuario + comentario, tal cual del post),
`GANADORA` y `BUSQUEDAS`, y los textos `#name-1`, `#name-2` y `#s4-handle`. La ruleta usa un
segmento por participante único: si cambia el número o la posición de quien gana, ajusta
`SEG`/`WIN` en `scripts/sfx.py` para que los tics sigan sincronizados.

## Audio (no versionado)

- `assets/audio/voz-l1…l5.wav`: locución con la voz clonada (ver `tools/voz`). Se genera
  con `python ../voz/voz.py hablar "…" --muestra <tu-muestra> --emocion 0.35 --cfg 0.7`.
- `assets/audio/musica.wav`: canción de fondo recortada para que su golpe caiga en el segundo 17
  y con volumen reducido bajo la voz: `python scripts/musica.py <cancion.mp3>`.
- `assets/audio/sfx.wav`: efectos sintetizados, se regeneran con `python scripts/sfx.py`.
  Sus tiempos están sincronizados con la composición: si cambias tiempos, ajusta ambos.

## Comandos

```bash
npm run check                      # validación
npx hyperframes@0.8.134 snapshot --at 2,9,15,20
npm run render -- --quality delivery --output sorteo-403.mp4
```
