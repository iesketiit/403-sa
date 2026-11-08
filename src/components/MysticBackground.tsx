// Fondo de la marca (línea elegante): negro profundo con viñeta vinotinto y
// un velo dorado muy tenue. Antes era un canvas con brasas y runas; ahora es
// CSS puro (.elegant-bg en index.css), sin animación por frame.
export function MysticBackground() {
  return <div aria-hidden="true" className="elegant-bg fixed inset-0 z-0 pointer-events-none" />;
}
