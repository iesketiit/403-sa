import React, { useEffect, useRef, useState } from 'react';

interface FractureDigitProps {
  value: string; // ej "07" — ya con padStart
  textClassName: string; // clases tailwind del número normal (tamaño, fuente, color)
}

// Al pasar el cursor, el número se "desintegra" en una nube de mini "403"
// que arman la silueta del mismo número — como un dígito hecho de código,
// tipo matrix/hacker, pero con nuestro texto de marca en vez de binario.
export const FractureDigit: React.FC<FractureDigitProps> = ({ value, textClassName }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isHovering, setIsHovering] = useState(false);
  const rafRef = useRef<number>();

  useEffect(() => {
    if (!isHovering) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;

    const setup = async () => {
      // Esperar a que la fuente esté lista para que el muestreo de la forma
      // del dígito sea preciso (si no, a veces samplea con la fuente de
      // reemplazo del sistema y la silueta sale distinta al número real).
      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          /* no crítico */
        }
      }
      if (cancelled) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      // Canvas auxiliar: dibuja el dígito grande para samplear su silueta
      // (qué píxeles están "dentro" del número).
      const sample = document.createElement('canvas');
      sample.width = w;
      sample.height = h;
      const sctx = sample.getContext('2d');
      if (!sctx) return;
      sctx.fillStyle = '#fff';
      sctx.font = `300 ${h * 0.82}px "Cormorant Garamond", serif`;
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText(value, w / 2, h / 2 + h * 0.03);

      const imgData = sctx.getImageData(0, 0, w, h).data;
      const step = Math.max(6, Math.round(h * 0.045));

      const draw = () => {
        if (cancelled) return;
        ctx.clearRect(0, 0, w, h);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${step * 0.72}px "JetBrains Mono", monospace`;

        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const idx = (y * w + x) * 4 + 3; // canal alpha
            if (imgData[idx] > 90) {
              const jx = (Math.random() - 0.5) * step * 0.5;
              const jy = (Math.random() - 0.5) * step * 0.5;
              const flicker = Math.random();
              ctx.fillStyle =
                flicker > 0.88
                  ? 'rgba(255,255,255,0.95)'
                  : flicker > 0.5
                  ? 'rgba(225,29,72,0.9)'
                  : 'rgba(153,27,27,0.75)';
              ctx.fillText('403', x + jx, y + jy);
            }
          }
        }
        rafRef.current = requestAnimationFrame(draw);
      };
      draw();
    };

    setup();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isHovering, value]);

  return (
    <div
      ref={containerRef}
      className="relative inline-block"
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      <span
        className={textClassName}
        style={{ opacity: isHovering ? 0 : 1, transition: 'opacity 0.18s ease' }}
      >
        {value}
      </span>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none"
        style={{ opacity: isHovering ? 1 : 0, transition: 'opacity 0.18s ease' }}
      />
    </div>
  );
};
