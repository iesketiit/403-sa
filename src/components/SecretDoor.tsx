import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useAnimate, useReducedMotion } from 'motion/react';
import { Copy, Check, X } from 'lucide-react';
import { sound } from '../utils/soundEngine';

// El toque secreto "Código 403": 4 golpes seguidos, una pausa, 3 golpes.
// Nada en la página lo anuncia — se pasa de boca en boca. Quien no lo
// sabe sigue entrando normal por los botones de cada ciudad.
//
// Ritmo aceptado (en milisegundos entre golpes):
//   - dentro de cada grupo: menos de KNOCK_MAX_GAP
//   - la pausa entre el 4.º y el 5.º golpe: entre PAUSE_MIN y PAUSE_MAX
const KNOCK_MAX_GAP = 480;
const PAUSE_MIN = 520;
const PAUSE_MAX = 2200;

export const matchesSecretKnock = (taps: number[]): boolean => {
  if (taps.length < 7) return false;
  const t = taps.slice(-7);
  const gaps = t.slice(1).map((v, i) => v - t[i]);
  const quick = (g: number) => g > 0 && g < KNOCK_MAX_GAP;
  return (
    quick(gaps[0]) &&
    quick(gaps[1]) &&
    quick(gaps[2]) &&
    gaps[3] >= PAUSE_MIN &&
    gaps[3] <= PAUSE_MAX &&
    quick(gaps[4]) &&
    quick(gaps[5])
  );
};

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // no crítico
  }
};

interface KnockTargetProps {
  onOpen: () => void;
  children: React.ReactNode;
  className?: string;
}

// Envuelve el "403" de la portada: cada toque suena a nudillo sobre madera
// y el número cede un poco, para que quien toca sienta que hay algo ahí.
export const SecretKnockTarget: React.FC<KnockTargetProps> = ({ onOpen, children, className }) => {
  const taps = useRef<number[]>([]);
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const reduce = useReducedMotion();

  const handleTap = () => {
    const now = performance.now();
    const last = taps.current[taps.current.length - 1];
    if (last !== undefined && now - last > PAUSE_MAX) taps.current = [];
    taps.current = [...taps.current, now].slice(-7);
    sound.playKnock();
    vibrate(12);
    if (!reduce && scope.current) {
      animate(scope.current, { scale: [0.93, 1] }, { duration: 0.22, ease: 'easeOut' });
    }
    if (matchesSecretKnock(taps.current)) {
      taps.current = [];
      onOpen();
    }
  };

  return (
    <span
      ref={scope}
      onPointerDown={handleTap}
      className={`inline-block touch-manipulation ${className ?? ''}`}
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      {children}
    </span>
  );
};

interface RevealProps {
  open: boolean;
  onClose: () => void;
}

// Lo que hay detrás de la puerta. Si VITE_SECRET_KNOCK_CODE está definido
// en Vercel, se muestra ese código (por ejemplo, uno de preventa creado en
// King); si no, solo el mensaje.
export const SecretDoorReveal: React.FC<RevealProps> = ({ open, onClose }) => {
  const reduce = useReducedMotion();
  const secretCode = (import.meta.env.VITE_SECRET_KNOCK_CODE as string | undefined)?.trim();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    sound.playDoorOpen();
    vibrate([40, 60, 40, 60, 140]);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const copy = async () => {
    if (!secretCode) return;
    try {
      await navigator.clipboard.writeText(secretCode);
      setCopied(true);
      sound.playCopySuccess();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // el código igual queda visible para copiarlo a mano
    }
  };

  const doorTransition = { duration: reduce ? 0 : 1.25, ease: [0.7, 0, 0.2, 1] as const, delay: reduce ? 0 : 0.35 };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="La puerta secreta"
          className="fixed inset-0 z-[200] overflow-hidden bg-black"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          {/* Lo que espera del otro lado: luz cálida que entra por la rendija */}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-[radial-gradient(ellipse_at_center,rgba(114,47,55,0.55)_0%,rgba(20,4,7,0.95)_55%,#000_100%)]">
            <motion.img
              src="/mascara-403.webp"
              alt="Máscara oficial de 403"
              className="w-40 sm:w-52 drop-shadow-[0_0_40px_rgba(232,207,143,0.25)]"
              initial={reduce ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, delay: reduce ? 0 : 1.2 }}
            />
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: reduce ? 0 : 1.6 }}
              className="mt-8 flex flex-col items-center gap-3 max-w-sm"
            >
              <p className="font-marcellus text-[11px] tracking-[0.5em] text-[#e8cf8f]">LA PUERTA SE ABRE</p>
              <h2 className="font-marcellus text-3xl sm:text-4xl tracking-[0.2em] text-[#fcf8f0]">NO TODOS ENTRAN</h2>
              <p className="text-sm text-[#d8c7a3] leading-relaxed" style={{ fontFamily: "'Poppins', sans-serif" }}>
                Pocos saben tocar. Tú supiste. Esto queda entre la puerta y tú.
              </p>

              {secretCode && (
                <button
                  type="button"
                  onClick={copy}
                  className="mt-3 group flex items-center gap-3 px-5 py-3 rounded-lg border border-[#e8cf8f]/50 bg-black/50 hover:border-[#e8cf8f] transition-colors"
                >
                  <span className="font-mono text-lg tracking-[0.3em] text-[#e8cf8f]">{secretCode}</span>
                  {copied ? <Check className="w-4 h-4 text-[#e8cf8f]" /> : <Copy className="w-4 h-4 text-[#e8cf8f]/70 group-hover:text-[#e8cf8f]" />}
                </button>
              )}

              <p className="mt-4 font-marcellus text-[11px] tracking-[0.4em] text-[#a08d6f]">CÓDIGO 403</p>
            </motion.div>
          </div>

          {/* Las dos hojas de la puerta: negras, con vetas y canto dorado */}
          {(['left', 'right'] as const).map(side => (
            <motion.div
              key={side}
              aria-hidden
              className={`absolute top-0 bottom-0 w-1/2 ${side === 'left' ? 'left-0 origin-left' : 'right-0 origin-right'}`}
              style={{
                background:
                  'repeating-linear-gradient(90deg, #0a0204 0px, #120508 3px, #0a0204 7px), linear-gradient(180deg, #140407, #050102)',
                backgroundBlendMode: 'overlay',
                boxShadow: side === 'left' ? 'inset -2px 0 0 rgba(232,207,143,0.55)' : 'inset 2px 0 0 rgba(232,207,143,0.55)',
              }}
              initial={{ x: 0 }}
              animate={{ x: side === 'left' ? '-100%' : '100%' }}
              exit={{ x: 0 }}
              transition={doorTransition}
            >
              <div
                className={`absolute top-1/2 -translate-y-1/2 w-2 h-16 rounded-full bg-gradient-to-b from-[#e8cf8f] to-[#a08d6f] ${
                  side === 'left' ? 'right-5' : 'left-5'
                }`}
              />
            </motion.div>
          ))}

          <button
            type="button"
            onClick={onClose}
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
