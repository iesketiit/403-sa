import { useEffect, useRef } from 'react';

interface MysticParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  baseAlpha: number;
  currentAlpha: number;
  color: string;
  pulseSpeed: number;
  pulsePhase: number;
}

interface SacredRune {
  glyph: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  rotation: number;
  rotSpeed: number;
  pulsePhase: number;
}

export function MysticBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.targetX = (e.clientX - width / 2) / (width / 2);
      mouseRef.current.targetY = (e.clientY - height / 2) / (height / 2);
    };
    window.addEventListener('mousemove', handleMouseMove);

    // Floating embers and subtle crimson/platinum sparks
    // La cantidad se calcula según el área real de la pantalla (no un número
    // fijo) para que se vean igual de densas en un celular que en un monitor
    // grande — antes, con un número fijo, en pantallas de computador (mucha
    // más área) las mismas 55 partículas quedaban tan dispersas que casi no
    // se notaban.
    // Densidad contenida: las brasas acompañan, no compiten con el texto.
    const particleDensity = (width * height) / 16000;
    const particleCount = Math.round(Math.min(120, Math.max(35, particleDensity)));
    const particles: MysticParticle[] = [];
    // Paleta de marca: vinotinto, dorado y crema (sin rojos saturados).
    const colors = ['#9b3b46', '#722f37', '#b5525e', '#fcf8f0', '#e8cf8f', '#d4af37'];
    // En pantallas grandes también agrandamos un poco cada partícula y su
    // brillo para que sigan siendo visibles a distancia normal de un monitor.
    const sizeBoost = Math.min(1.6, Math.max(1, Math.sqrt((width * height) / (390 * 844))));

    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -0.15 - Math.random() * 0.4,
        size: (Math.random() * 2.2 + 0.8) * sizeBoost,
        baseAlpha: Math.random() * 0.4 + 0.2,
        currentAlpha: 0.3,
        color: colors[Math.floor(Math.random() * colors.length)],
        pulseSpeed: 0.015 + Math.random() * 0.025,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // Floating Sacred Runes / Glyphs
    const glyphs = ['Ψ', 'Ω', 'Δ', 'Φ', 'Σ', '403', '✦', '☥', '⚡', 'ᛟ', 'Ξ', 'Π'];
    const runes: SacredRune[] = [];
    const runeCount = Math.round(Math.min(36, Math.max(14, (width * height) / 55000)));

    for (let i = 0; i < runeCount; i++) {
      runes.push({
        glyph: glyphs[i % glyphs.length],
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.15,
        vy: -0.08 - Math.random() * 0.15,
        size: Math.random() * 14 + 10,
        alpha: Math.random() * 0.12 + 0.03,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.003,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    let frame = 0;

    const render = () => {
      frame++;
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.04;
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.04;

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2 + mouseRef.current.x * 30;
      const cy = height / 2 + mouseRef.current.y * 30;

      // Deep rich crimson red vignette with breathing center
      const centerPulse = Math.sin(frame * 0.01) * 20;
      const bgGrd = ctx.createRadialGradient(cx, cy * 0.9, 70 + centerPulse, cx, cy, Math.max(width, height) * 0.88);
      bgGrd.addColorStop(0, '#2a0c10');
      bgGrd.addColorStop(0.3, '#1a070a');
      bgGrd.addColorStop(0.6, '#0d0405');
      bgGrd.addColorStop(0.9, '#050203');
      bgGrd.addColorStop(1, '#000000');

      ctx.fillStyle = bgGrd;
      ctx.fillRect(0, 0, width, height);

      // Subtle fine micro-grid mesh
      ctx.save();
      ctx.strokeStyle = 'rgba(114, 47, 55, 0.03)';
      ctx.lineWidth = 1;
      const gridSize = 42;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      // Atmospheric sweeping red curve waves
      ctx.save();
      ctx.strokeStyle = 'rgba(155, 59, 70, 0.09)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.65 + Math.sin(frame * 0.005) * 18);
      ctx.bezierCurveTo(
        width * 0.3,
        height * 0.52 + Math.cos(frame * 0.006) * 28,
        width * 0.65,
        height * 0.76 + Math.sin(frame * 0.007) * 22,
        width,
        height * 0.48 + Math.cos(frame * 0.004) * 18
      );
      ctx.stroke();

      ctx.strokeStyle = 'rgba(212, 175, 55, 0.04)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.82 + Math.cos(frame * 0.004) * 22);
      ctx.bezierCurveTo(
        width * 0.38,
        height * 0.90,
        width * 0.72,
        height * 0.66,
        width,
        height * 0.84
      );
      ctx.stroke();
      ctx.restore();

      // Render Floating Sacred Runes
      ctx.save();
      ctx.font = '12px "Cinzel", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < runes.length; i++) {
        const r = runes[i];
        r.x += r.vx;
        r.y += r.vy;
        r.rotation += r.rotSpeed;
        r.pulsePhase += 0.015;

        if (r.y < -20) {
          r.y = height + 20;
          r.x = Math.random() * width;
        }

        const parallaxX = mouseRef.current.x * 12;
        const parallaxY = mouseRef.current.y * 12;
        const dynAlpha = r.alpha + Math.sin(r.pulsePhase) * 0.04;

        ctx.save();
        ctx.translate(r.x + parallaxX, r.y + parallaxY);
        ctx.rotate(r.rotation);
        ctx.globalAlpha = Math.max(0.01, Math.min(0.25, dynAlpha));
        ctx.fillStyle = '#9b3b46';
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#722f37';
        ctx.fillText(r.glyph, 0, 0);
        ctx.restore();
      }
      ctx.restore();

      // Floating ember particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const parallaxX = mouseRef.current.x * (p.size * 5);
        const parallaxY = mouseRef.current.y * (p.size * 5);

        p.x += p.vx;
        p.y += p.vy;
        p.pulsePhase += p.pulseSpeed;
        p.currentAlpha = p.baseAlpha + Math.sin(p.pulsePhase) * 0.22;

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.currentAlpha));
        ctx.shadowBlur = p.size * 6;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x + parallaxX, p.y + parallaxY, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      id="mystic-background-canvas"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}
