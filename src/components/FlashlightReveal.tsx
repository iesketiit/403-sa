import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { sound } from '../utils/soundEngine';

interface Props {
  city: string | null;
  onClose: () => void;
}

const LIGHT_RADIUS = 130;

// Ciudad que todavía no abre: la pantalla está a oscuras y el dedo (o el
// mouse) es una vela. Solo se ve lo que ilumina, con la llama temblando.
// Mientras nadie toca, la luz deambula sola para que no quede en negro.
export const FlashlightReveal: React.FC<Props> = ({ city, onClose }) => {
  const reduce = useReducedMotion();
  const layerRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const pointer = useRef<{ x: number; y: number; at: number } | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!city) return;
    pointer.current = null;
    setTouched(false);
    sound.playModalOpen();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const el = layerRef.current;
      if (el) {
        const w = el.clientWidth;
        const h = el.clientHeight;
        let x: number;
        let y: number;
        const p = pointer.current;
        if (p && now - p.at < 4000) {
          x = p.x;
          y = p.y;
        } else {
          // Deambula en una curva lenta mientras nadie toca.
          const t = (now - start) / 1000;
          x = w / 2 + Math.sin(t * 0.55) * w * 0.28;
          y = h / 2 + Math.sin(t * 0.8 + 1) * h * 0.22;
        }
        const flicker = reduce ? 0 : Math.sin(now / 90) * 4 + Math.sin(now / 37) * 3 + (Math.random() - 0.5) * 4;
        const r = LIGHT_RADIUS + flicker;
        const mask = `radial-gradient(circle ${r}px at ${x}px ${y}px, #000 0%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,0.25) 75%, transparent 100%)`;
        el.style.webkitMaskImage = mask;
        el.style.maskImage = mask;
        if (glowRef.current) {
          glowRef.current.style.background = `radial-gradient(circle ${r * 1.6}px at ${x}px ${y}px, rgba(232,180,110,0.16), rgba(114,47,55,0.08) 55%, transparent 75%)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
    };
  }, [city, onClose, reduce]);

  const move = (clientX: number, clientY: number) => {
    const el = layerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    pointer.current = { x: clientX - rect.left, y: clientY - rect.top, at: performance.now() };
    if (!touched) setTouched(true);
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {city && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`${city}: abre pronto`}
          className="fixed inset-0 z-[200] bg-black overflow-hidden select-none touch-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          onPointerMove={e => move(e.clientX, e.clientY)}
          onPointerDown={e => move(e.clientX, e.clientY)}
        >
          <div ref={glowRef} className="absolute inset-0 pointer-events-none" />

          {/* Todo lo que la vela puede descubrir */}
          <div ref={layerRef} className="absolute inset-0">
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-6 text-center">
              <img
                src="/mascara-403.webp"
                alt="Máscara oficial de 403"
                className="w-44 sm:w-56 opacity-90"
                draggable={false}
              />
              <p className="font-marcellus text-[11px] tracking-[0.5em] text-[#a08d6f]">403 · {city.toUpperCase()}</p>
              <h2 className="font-marcellus text-3xl sm:text-5xl tracking-[0.2em] text-[#fcf8f0]">ABRE PRONTO</h2>
              <p className="text-sm text-[#d8c7a3] max-w-xs" style={{ fontFamily: "'Poppins', sans-serif" }}>
                La puerta todavía no existe para esta ciudad. Cuando aparezca, no avisará dos veces.
              </p>
            </div>
            <p className="absolute top-[14%] left-[8%] font-marcellus text-xs tracking-[0.4em] text-[#722F37]">NO TODOS ENTRAN</p>
            <p className="absolute bottom-[16%] right-[8%] font-marcellus text-xs tracking-[0.4em] text-[#722F37]">CÓDIGO 403</p>
            <p className="absolute bottom-[30%] left-[10%] font-mono text-[11px] tracking-[0.3em] text-[#a08d6f]/80">4 · 3</p>
          </div>

          <AnimatePresence>
            {!touched && (
              <motion.p
                className="absolute bottom-10 inset-x-0 text-center text-[12px] tracking-[0.3em] text-[#a08d6f]/70 pointer-events-none"
                style={{ fontFamily: "'Poppins', sans-serif" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ delay: 1.2, duration: 0.8 }}
              >
                Mueve tu dedo para iluminar
              </motion.p>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={onClose}
            onPointerDown={e => e.stopPropagation()}
            aria-label="Cerrar"
            className="absolute top-4 right-4 z-10 p-2.5 rounded-full border border-[#a08d6f]/40 bg-black/60 text-[#d8c7a3] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
