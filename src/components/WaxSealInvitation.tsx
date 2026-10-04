import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { sound } from '../utils/soundEngine';

// La primera vez que un invitado aprobado entra a su panel no ve un
// "¡Aprobado!": ve un sobre negro cerrado con lacre vinotinto. Mantiene el
// dedo sobre el sello, el lacre se agrieta y se abre su invitación.
// Se muestra una sola vez por cuenta y por navegador.

const HOLD_MS = 900;
const storageKey = (userId: string) => `403_wax_seal_opened_${userId}`;

export const hasOpenedWaxSeal = (userId: string): boolean => {
  try {
    return localStorage.getItem(storageKey(userId)) === '1';
  } catch {
    return true; // sin almacenamiento no insistimos en cada visita
  }
};

const markOpened = (userId: string) => {
  try {
    localStorage.setItem(storageKey(userId), '1');
  } catch {
    // no crítico
  }
};

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // no crítico
  }
};

interface Props {
  userId: string;
  fullName: string;
  city: string;
  onDone: () => void;
}

type Phase = 'sealed' | 'cracking' | 'open';

export const WaxSealInvitation: React.FC<Props> = ({ userId, fullName, city, onDone }) => {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('sealed');
  const [progress, setProgress] = useState(0);
  const holdStart = useRef<number | null>(null);
  const raf = useRef(0);
  const firstName = fullName.trim().split(/\s+/)[0] || '';

  const breakSeal = () => {
    if (phase !== 'sealed') return;
    cancelAnimationFrame(raf.current);
    setProgress(1);
    setPhase('cracking');
    sound.playWaxCrack();
    vibrate([30, 40, 30, 40, 90]);
    markOpened(userId);
    window.setTimeout(() => setPhase('open'), reduce ? 0 : 650);
  };

  const startHold = () => {
    if (phase !== 'sealed') return;
    holdStart.current = performance.now();
    const step = (now: number) => {
      if (holdStart.current === null) return;
      const p = Math.min(1, (now - holdStart.current) / HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        holdStart.current = null;
        breakSeal();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };

  const cancelHold = () => {
    if (holdStart.current === null) return;
    holdStart.current = null;
    cancelAnimationFrame(raf.current);
    setProgress(0);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const close = () => {
    markOpened(userId);
    onDone();
  };

  const RING = 2 * Math.PI * 58;

  if (typeof document === 'undefined') return null;
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Tu invitación a 403"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 px-5"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="relative w-full max-w-sm aspect-[3/4]">
        {/* La carta: sube desde dentro del sobre cuando se rompe el sello */}
        <motion.div
          className="absolute inset-x-4 top-6 bottom-6 rounded-md overflow-hidden flex flex-col items-center justify-center text-center px-6 border border-[#a08d6f]/40"
          style={{
            background:
              'radial-gradient(ellipse at 50% 0%, #fffdf8 0%, #fcf8f0 45%, #efe4cf 100%), repeating-linear-gradient(0deg, rgba(160,141,111,0.05) 0px, rgba(160,141,111,0.05) 1px, transparent 1px, transparent 3px)',
            backgroundBlendMode: 'multiply',
            boxShadow: 'inset 0 0 40px rgba(160,141,111,0.25)',
          }}
          initial={{ y: 0, opacity: 0 }}
          animate={phase === 'open' ? { y: reduce ? 0 : -24, opacity: 1 } : { y: 0, opacity: 0 }}
          transition={{ duration: 0.9, ease: 'easeOut', delay: reduce ? 0 : 0.25 }}
        >
          <p className="font-marcellus text-[11px] tracking-[0.45em] text-[#722F37]">403 · {city.toUpperCase()}</p>
          {firstName && <p className="mt-6 font-marcellus text-2xl text-[#140407]">{firstName},</p>}
          <p className="mt-3 text-[15px] leading-relaxed text-[#2a1014]" style={{ fontFamily: "'Poppins', sans-serif" }}>
            Revisamos tu solicitud. Tu acceso a 403 {city} está aprobado.
          </p>
          <p className="mt-6 font-marcellus text-lg tracking-[0.25em] text-[#722F37]">NO TODOS ENTRAN</p>
          <p className="text-sm text-[#2a1014]/80" style={{ fontFamily: "'Poppins', sans-serif" }}>
            Tú sí.
          </p>
          <button
            type="button"
            onClick={close}
            className="mt-8 px-8 py-3 rounded-md bg-[#140407] text-[#fcf8f0] font-marcellus text-xs tracking-[0.35em] hover:bg-[#722F37] transition-colors"
          >
            ENTRAR
          </button>
        </motion.div>

        {/* El sobre negro, con la solapa que se abre */}
        <AnimatePresence>
          {phase !== 'open' && (
            <motion.div
              className="absolute inset-0 rounded-lg border border-[#a08d6f]/30 bg-gradient-to-b from-[#120407] to-black shadow-[0_30px_80px_rgba(0,0,0,0.8)] overflow-hidden"
              exit={reduce ? { opacity: 0 } : { y: '70%', opacity: 0 }}
              transition={{ duration: 0.8, ease: 'easeIn' }}
            >
              <svg viewBox="0 0 300 400" className="absolute inset-0 w-full h-full" aria-hidden>
                <path d="M0 0 L150 190 L300 0" fill="none" stroke="rgba(160,141,111,0.35)" strokeWidth="1" />
                <path d="M0 400 L130 215 M300 400 L170 215" fill="none" stroke="rgba(160,141,111,0.18)" strokeWidth="1" />
              </svg>
              <p className="absolute top-8 inset-x-0 text-center font-marcellus text-[10px] tracking-[0.5em] text-[#a08d6f]">
                PARA {firstName ? firstName.toUpperCase() : 'TI'}
              </p>
              <p className="absolute bottom-10 inset-x-0 text-center text-[12px] tracking-[0.25em] text-[#a08d6f]/80" style={{ fontFamily: "'Poppins', sans-serif" }}>
                Mantén el dedo sobre el sello
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* El lacre: botón real (también se rompe con Enter o Espacio) */}
        <AnimatePresence>
          {phase !== 'open' && (
            <motion.div
              key="seal"
              className="absolute left-1/2 top-[47.5%] -translate-x-1/2 -translate-y-1/2 w-32 h-32"
              exit={{ opacity: 0 }}
            >
            <motion.button
              type="button"
              aria-label="Romper el sello y abrir la invitación"
              className="w-full h-full rounded-full touch-none select-none"
              onPointerDown={startHold}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  breakSeal();
                }
              }}
              animate={
                phase === 'cracking' && !reduce
                  ? { scale: [1, 1.08, 0.9], opacity: [1, 1, 0] }
                  : { scale: 1 - progress * 0.06 }
              }
              transition={{ duration: phase === 'cracking' ? 0.6 : 0.05 }}
            >
              <svg viewBox="0 0 128 128" className="w-full h-full overflow-visible" aria-hidden>
                <defs>
                  <radialGradient id="wax" cx="40%" cy="35%" r="70%">
                    <stop offset="0%" stopColor="#9b3b46" />
                    <stop offset="55%" stopColor="#722F37" />
                    <stop offset="100%" stopColor="#3a1419" />
                  </radialGradient>
                </defs>
                {/* Borde irregular del lacre derretido */}
                <path
                  d="M64 6 C78 4 88 12 99 15 C112 20 118 33 121 46 C125 60 122 74 118 86 C113 101 101 112 87 118 C73 124 57 124 43 119 C28 114 15 103 9 89 C3 74 4 58 8 44 C12 30 23 18 36 12 C45 8 54 7 64 6 Z"
                  fill="url(#wax)"
                />
                <circle cx="64" cy="64" r="40" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="3" />
                <circle cx="64" cy="64" r="36" fill="none" stroke="rgba(232,207,143,0.35)" strokeWidth="1" />
                <text
                  x="64"
                  y="73"
                  textAnchor="middle"
                  fontFamily="Marcellus, Cinzel, serif"
                  fontSize="26"
                  letterSpacing="2"
                  fill="rgba(20,4,7,0.55)"
                >
                  403
                </text>
                <text x="64" y="72" textAnchor="middle" fontFamily="Marcellus, Cinzel, serif" fontSize="26" letterSpacing="2" fill="rgba(232,207,143,0.55)">
                  403
                </text>
                {/* Grietas: aparecen mientras se sostiene el dedo */}
                <g stroke="#120407" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity={Math.min(1, progress * 1.4)}>
                  <path d="M64 64 L52 40 L57 26" strokeDasharray="60" strokeDashoffset={60 - progress * 60} />
                  <path d="M64 64 L88 54 L104 58" strokeDasharray="60" strokeDashoffset={60 - progress * 60} />
                  <path d="M64 64 L70 92 L62 108" strokeDasharray="60" strokeDashoffset={60 - progress * 60} />
                  <path d="M64 64 L38 76" strokeDasharray="40" strokeDashoffset={40 - progress * 40} />
                </g>
                {/* Anillo dorado de progreso */}
                <circle
                  cx="64"
                  cy="64"
                  r="58"
                  fill="none"
                  stroke="#e8cf8f"
                  strokeWidth="2"
                  strokeDasharray={RING}
                  strokeDashoffset={RING * (1 - progress)}
                  transform="rotate(-90 64 64)"
                  opacity={progress > 0 ? 0.9 : 0}
                />
              </svg>
            </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {phase !== 'open' && (
        <button
          type="button"
          onClick={close}
          className="absolute bottom-6 inset-x-0 mx-auto w-max text-[11px] tracking-[0.3em] text-[#a08d6f]/60 hover:text-[#d8c7a3]"
          style={{ fontFamily: "'Poppins', sans-serif" }}
        >
          Saltar
        </button>
      )}
    </motion.div>,
    document.body
  );
};
