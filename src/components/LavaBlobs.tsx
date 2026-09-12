import React, { useEffect, useRef } from 'react';

interface Blob {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: 'core' | 'mid' | 'edge';
}

// Efecto "metaball" de lava/sangre líquida: varios blobs se mueven y, al
// acercarse, se FUNDEN entre sí como líquido real — no se superponen como
// círculos normales. El truco: se dibujan círculos SÓLIDOS y nítidos, y un
// filtro CSS (blur + contrast muy alto) sobre el canvas hace que el
// desenfoque entre blobs cercanos se "queme" hacia sólido, soldándolos.
// Es el mismo truco clásico detrás de los "lava lamps" digitales.
export const LavaBlobs: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blobs = useRef<Blob[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = 0;
    let height = 0;

    const isMobile = window.matchMedia('(max-width: 640px)').matches;
    const COUNT = isMobile ? 5 : 8;

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width;
      canvas.height = height;

      if (blobs.current.length === 0) {
        for (let i = 0; i < COUNT; i++) {
          blobs.current.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.35,
            vy: (Math.random() - 0.5) * 0.35,
            r: Math.random() * 60 + 50,
            hue: i % 3 === 0 ? 'core' : i % 3 === 1 ? 'mid' : 'edge',
          });
        }
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const colorFor = (hue: Blob['hue']) => {
      if (hue === 'core') return 'rgba(255, 120, 40, 1)'; // núcleo incandescente
      if (hue === 'mid') return 'rgba(210, 20, 30, 1)'; // rojo sangre
      return 'rgba(90, 10, 20, 1)'; // borde oscuro
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';

      for (const b of blobs.current) {
        b.x += b.vx;
        b.y += b.vy;

        if (b.x < -b.r) b.x = width + b.r;
        if (b.x > width + b.r) b.x = -b.r;
        if (b.y < -b.r) b.y = height + b.r;
        if (b.y > height + b.r) b.y = -b.r;

        const grd = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        grd.addColorStop(0, colorFor(b.hue));
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full h-full ${className}`}
      style={{
        // El filtro es el que hace la magia: blur junta los blobs cercanos,
        // contrast extremo "quema" ese desenfoque a sólido o a transparente
        // (nada de medias tintas), fusionándolos como líquido real.
        filter: 'blur(18px) contrast(28) brightness(0.9)',
        mixBlendMode: 'screen',
      }}
    />
  );
};
