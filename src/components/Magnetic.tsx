import React, { useRef, useState } from 'react';

interface MagneticProps {
  children: React.ReactNode;
  strength?: number; // qué tanto se desplaza hacia el cursor (px)
  className?: string;
}

// Envuelve un botón/elemento para que se sienta "atraído" por el cursor —
// se desplaza levemente hacia donde está el mouse dentro de su área, y
// vuelve suavemente a su posición al salir. Micro-interacción típica de
// apps/productos premium.
export const Magnetic: React.FC<MagneticProps> = ({ children, strength = 14, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);

  const handleMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setPos({ x: relX * strength, y: relY * strength });
  };

  const reset = () => {
    setIsHovering(false);
    setPos({ x: 0, y: 0 });
  };

  return (
    <div
      ref={ref}
      onMouseEnter={() => setIsHovering(true)}
      onMouseMove={handleMove}
      onMouseLeave={reset}
      className={className}
      style={{
        transform: `translate(${pos.x}px, ${pos.y}px)`,
        transition: isHovering ? 'transform 0.12s linear' : 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)',
        display: 'inline-block',
      }}
    >
      {children}
    </div>
  );
};
