import React, { useRef, useState } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number; // grados
}

// Envuelve cualquier tarjeta para que se incline en 3D siguiendo el mouse —
// mismo efecto que ya tiene el pase digital, reutilizable en cualquier
// tarjeta (tiers de entrada, etc). Vuelve a plano al salir el cursor.
export const TiltCard: React.FC<TiltCardProps> = ({ children, className = '', maxTilt = 7 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * maxTilt * 2,
      ry: (px - 0.5) * maxTilt * 2,
    });
  };

  const reset = () => setTilt({ rx: 0, ry: 0 });

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={reset}
      className={className}
      style={{
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transformStyle: 'preserve-3d',
        transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 0.4s ease-out' : 'transform 0.06s linear',
      }}
    >
      {children}
    </div>
  );
};
