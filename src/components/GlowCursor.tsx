import { useEffect, useRef, useState } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  gravity?: number;
  drag?: number;
  // Brasas: se enfrían con el tiempo (1 = incandescente, 0 = ceniza fría) y
  // flotan/flamean un poco antes de caer, en vez de solo desvanecerse.
  isEmber?: boolean;
  heat?: number;
  flutter?: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

// Interpola el color de una brasa según su temperatura: blanco-incandescente
// → naranja → rojo brasa → ember oscuro → ceniza gris. Así el mismo punto va
// "apagándose" de verdad en vez de solo perder opacidad.
const EMBER_STOPS: { t: number; c: [number, number, number] }[] = [
  { t: 1.0, c: [255, 244, 214] },
  { t: 0.72, c: [255, 170, 60] },
  { t: 0.46, c: [225, 60, 40] },
  { t: 0.22, c: [95, 40, 32] },
  { t: 0.0, c: [80, 78, 76] },
];

function emberColor(heat: number): string {
  const h = Math.max(0, Math.min(1, heat));
  for (let i = 0; i < EMBER_STOPS.length - 1; i++) {
    const a = EMBER_STOPS[i];
    const b = EMBER_STOPS[i + 1];
    if (h <= a.t && h >= b.t) {
      const localT = a.t === b.t ? 0 : (h - b.t) / (a.t - b.t);
      const r = Math.round(b.c[0] + (a.c[0] - b.c[0]) * localT);
      const g = Math.round(b.c[1] + (a.c[1] - b.c[1]) * localT);
      const bl = Math.round(b.c[2] + (a.c[2] - b.c[2]) * localT);
      return `rgb(${r}, ${g}, ${bl})`;
    }
  }
  return 'rgb(80, 78, 76)';
}

// Solo en equipos con mouse real: en celular/tablet el navegador simula
// "mousemove" en cada toque y el retículo quedaba pegado encima de botones
// y campos. Se usa la misma condición que oculta la flecha en index.css.
const FINE_POINTER = '(hover: hover) and (pointer: fine)';

export function GlowCursor() {
  const [enabled, setEnabled] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(FINE_POINTER).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(FINE_POINTER);
    const onChange = () => setEnabled(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return enabled ? <GlowCursorCanvas /> : null;
}

function GlowCursorCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mousePos = useRef({ x: -100, y: -100 });
  const particles = useRef<Particle[]>([]);
  const shockwaves = useRef<Shockwave[]>([]);
  const frame = useRef(0);
  const lastSpawn = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    const handleMouseMove = (e: MouseEvent) => {
      mousePos.current = { x: e.clientX, y: e.clientY };

      // Throttle leve para no saturar de partículas en movimientos rápidos.
      const now = performance.now();
      if (now - lastSpawn.current < 16) return;
      lastSpawn.current = now;

      // Nace una brasa incandescente: sube un poco (el calor) antes de que
      // la gravedad la venza y empiece a caer como ceniza.
      for (let i = 0; i < 2; i++) {
        particles.current.push({
          x: e.clientX + (Math.random() - 0.5) * 6,
          y: e.clientY + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -(Math.random() * 0.7 + 0.25),
          size: Math.random() * 2.6 + 1.4,
          alpha: 1,
          color: emberColor(1),
          isEmber: true,
          heat: 1,
          gravity: 0.012 + Math.random() * 0.01,
          drag: 0.985,
          flutter: Math.random() * Math.PI * 2,
        });
      }

      if (particles.current.length > 140) {
        particles.current.splice(0, particles.current.length - 140);
      }
    };

    // Click burst: chispas ardientes que explotan y se apagan igual que el
    // rastro, pero con más energía inicial.
    const handleClick = (e: MouseEvent) => {
      for (let i = 0; i < 18; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 4.2 + 1.4;
        particles.current.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          size: Math.random() * 3.2 + 1.4,
          alpha: 1,
          color: emberColor(1),
          isEmber: true,
          heat: 1,
          gravity: 0.05 + Math.random() * 0.03,
          drag: 0.965,
          flutter: Math.random() * Math.PI * 2,
        });
      }

      shockwaves.current.push({
        x: e.clientX,
        y: e.clientY,
        radius: 4,
        maxRadius: 55,
        alpha: 0.7,
        color: 'rgba(255, 140, 60, 0.8)',
      });
      shockwaves.current.push({
        x: e.clientX,
        y: e.clientY,
        radius: 2,
        maxRadius: 35,
        alpha: 0.9,
        color: 'rgba(255, 240, 220, 0.9)',
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('pointerdown', handleClick);

    const render = () => {
      frame.current += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Cursor personalizado: reemplaza la flecha del sistema por un
      // retículo con brillo propio — anillo que gira lento + punto central.
      if (mousePos.current.x > 0 && mousePos.current.y > 0) {
        const t = frame.current * 0.02;
        const ringRadius = 13;

        ctx.save();
        ctx.translate(mousePos.current.x, mousePos.current.y);

        // Anillo exterior, girando
        ctx.rotate(t);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'rgba(239, 68, 68, 0.9)';
        ctx.beginPath();
        // Anillo con 2 pequeños cortes (no un círculo cerrado completo) —
        // se siente más "mira telescópica" que un simple aro.
        ctx.arc(0, 0, ringRadius, 0.3, Math.PI - 0.3);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, ringRadius, Math.PI + 0.3, Math.PI * 2 - 0.3);
        ctx.stroke();
        ctx.restore();

        // Punto central incandescente
        ctx.save();
        ctx.translate(mousePos.current.x, mousePos.current.y);
        ctx.shadowBlur = 6;
        ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
        ctx.fillStyle = 'rgba(255, 244, 230, 0.95)';
        ctx.beginPath();
        ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Halo cálido en la posición del cursor
      if (mousePos.current.x > 0 && mousePos.current.y > 0) {
        const radGrd = ctx.createRadialGradient(
          mousePos.current.x,
          mousePos.current.y,
          0,
          mousePos.current.x,
          mousePos.current.y,
          75
        );
        radGrd.addColorStop(0, 'rgba(255, 140, 60, 0.18)');
        radGrd.addColorStop(0.4, 'rgba(232,207,143, 0.05)');
        radGrd.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = radGrd;
        ctx.beginPath();
        ctx.arc(mousePos.current.x, mousePos.current.y, 75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Anillos de onda expansiva
      for (let i = shockwaves.current.length - 1; i >= 0; i--) {
        const sw = shockwaves.current[i];
        sw.radius += (sw.maxRadius - sw.radius) * 0.18 + 0.5;
        sw.alpha -= 0.035;

        if (sw.alpha <= 0 || sw.radius >= sw.maxRadius) {
          shockwaves.current.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 1.8;
        ctx.shadowBlur = 10;
        ctx.shadowColor = sw.color;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Partículas / brasas
      for (let i = particles.current.length - 1; i >= 0; i--) {
        const p = particles.current[i];

        if (p.drag) {
          p.vx *= p.drag;
          p.vy *= p.drag;
        }
        if (p.gravity) {
          p.vy += p.gravity;
        }

        if (p.isEmber && p.flutter !== undefined) {
          // Aleteo lateral tipo llama/ceniza flotando, no una caída recta.
          p.x += Math.sin(frame.current * 0.08 + p.flutter) * 0.35;
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.isEmber) {
          p.heat = Math.max(0, (p.heat ?? 1) - 0.0125);
          p.color = emberColor(p.heat);
          p.alpha = Math.min(1, p.heat + 0.15) * (p.heat > 0.05 ? 1 : p.heat / 0.05);
          p.size *= 0.985;
        } else {
          p.alpha -= 0.024;
          p.size *= 0.96;
        }

        if (p.alpha <= 0.02 || p.size <= 0.2) {
          particles.current.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.shadowBlur = p.isEmber ? 8 * (p.heat ?? 0) + 2 : 10;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handleClick);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      id="glow-cursor-canvas"
      className="pointer-events-none fixed inset-0 z-50 mix-blend-screen"
    />
  );
}
