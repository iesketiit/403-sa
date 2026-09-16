// Textura sutil de grano/humo cinematográfico sobre el fondo — puro CSS
// (un ruido SVG en base64 + blend mode), sin canvas ni JS por frame, para
// no sumarle nada de peso a MysticBackground. Muy tenue a propósito: es
// atmósfera, no debe notarse "a simple vista", solo dar sensación de set
// de cine en vez de un fondo plano.
export function FilmGrainOverlay() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[1] pointer-events-none film-grain-layer"
    />
  );
}
