import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, LogIn, Crown } from 'lucide-react';
import { ScreenView, WaitingRoom } from '../types';

// Sala de espera de una ciudad (se activa desde King → "Lista de espera").
// Es una animación de ambientación: la persona entra en el puesto que
// pone King, la fila avanza sola y, como máximo en 1 minuto (lo que
// diga King), llega su turno y se abre el formulario de Solicitar acceso.

const DEFAULT_TITLE = 'NO CIERRES ESTA PÁGINA';
const DEFAULT_MESSAGE = 'Próximamente podrás solicitar acceso. Estás en la fila — cuando llegue tu turno, esta página te dejará pasar.';
const TURN_MS = 2600; // "Es tu turno" antes de abrir el formulario
const TICK_MS = 250;

interface Props {
  city: string;
  room: WaitingRoom;
  onNavigate: (screen: ScreenView) => void;
  // Terminó la espera: se pasa al formulario normal.
  onOpen: () => void;
}

// Avance suave con pequeños "tirones" para que no parezca un reloj.
const easeQueue = (t: number) => {
  const base = 1 - Math.pow(1 - t, 1.6);
  return Math.min(1, Math.max(0, base + Math.sin(t * 19) * 0.015));
};

// Silueta encapuchada caminando (piernas y balanceo en bucle).
const Figure: React.FC<{ you?: boolean; delay?: number }> = ({ you = false, delay = 0 }) => (
  <svg
    viewBox="0 0 40 90"
    className={`wr-figure ${you ? 'wr-you' : ''}`}
    style={{ animationDelay: `${delay}s` }}
    aria-hidden="true"
  >
    <g className="wr-leg wr-leg-a" style={{ animationDelay: `${delay}s` }}>
      <rect x="12.5" y="52" width="5.5" height="34" rx="2.75" />
    </g>
    <g className="wr-leg wr-leg-b" style={{ animationDelay: `${delay}s` }}>
      <rect x="22" y="52" width="5.5" height="34" rx="2.75" />
    </g>
    {/* Capa con hombros */}
    <path d="M8 26 C 9 20 14 18 20 18 C 26 18 31 20 32 26 L 35 58 C 28 61 12 61 5 58 Z" />
    {/* Capucha y cabeza */}
    <path d="M20 1.5 C 13.5 1.5 11 7 11 12 C 11 17 13 21 20 21 C 27 21 29 17 29 12 C 29 7 26.5 1.5 20 1.5 Z" />
    <ellipse cx="20" cy="13" rx="4.2" ry="5" className="wr-face" />
  </svg>
);

export const WaitingRoomView: React.FC<Props> = ({ city, room, onNavigate, onOpen }) => {
  const start = Math.max(1, Math.min(room.position, room.total));
  const totalMs = Math.min(60, Math.max(5, room.seconds)) * 1000;
  const waitMs = Math.max(1000, totalMs - TURN_MS);

  const [position, setPosition] = useState(start);
  const [elapsed, setElapsed] = useState(0);
  const [turn, setTurn] = useState(false);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  useEffect(() => {
    const t0 = Date.now();
    let openTimer: number | undefined;
    const id = window.setInterval(() => {
      const ms = Date.now() - t0;
      const t = Math.min(1, ms / waitMs);
      setElapsed(ms);
      setPosition(Math.max(1, Math.round(start - (start - 1) * easeQueue(t))));
      if (t >= 1) {
        window.clearInterval(id);
        setPosition(1);
        setTurn(true);
        openTimer = window.setTimeout(() => onOpenRef.current(), TURN_MS);
      }
    }, TICK_MS);
    return () => {
      window.clearInterval(id);
      if (openTimer) window.clearTimeout(openTimer);
    };
  }, [start, waitMs]);

  const ahead = position - 1;
  const done = start <= 1 ? Math.min(1, elapsed / waitMs) : (start - position) / (start - 1);
  const progress = turn ? 100 : Math.max(3, done * 100);
  const secondsLeft = Math.max(0, Math.ceil((waitMs - elapsed) / 1000));
  // "TÚ" camina hacia la puerta a medida que avanza la fila.
  const meLeft = turn ? 84 : 22 + done * 50;

  return (
    <div className="min-h-[85vh] flex flex-col items-center px-4 pt-6 pb-16">
      <style>{WR_CSS}</style>

      <div className="w-full max-w-xl">
        <button
          onClick={() => onNavigate('home')}
          className="group flex items-center gap-2 text-xs font-marcellus tracking-[0.2em] uppercase text-slate-400 hover:text-amber-200 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Atrás
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-xl text-center mt-8"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-amber-500/30 bg-black/40 text-amber-200/90">
          <Crown className="w-3.5 h-3.5" />
          <span className="font-marcellus text-[10px] sm:text-[11px] tracking-[0.35em] uppercase">
            Sala de espera · {city}
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.h1
            key={turn ? 'turn' : 'wait'}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.4 }}
            className="mt-6 font-marcellus text-2xl sm:text-4xl tracking-[0.12em] text-amber-50 uppercase leading-tight"
          >
            {turn ? 'Es tu turno' : room.title.trim() || DEFAULT_TITLE}
          </motion.h1>
        </AnimatePresence>
        <p className="mt-4 font-sans text-sm sm:text-base text-slate-300 leading-relaxed max-w-md mx-auto whitespace-pre-line">
          {turn ? 'La puerta se abre. Completa tu solicitud.' : room.message.trim() || DEFAULT_MESSAGE}
        </p>
      </motion.div>

      {/* La fila caminando hacia la puerta */}
      <div className={`wr-stage w-full max-w-xl mt-10 ${turn ? 'wr-open' : ''}`} aria-hidden="true">
        <div className="wr-floor" />
        <div className="wr-door">
          <div className="wr-door-glow" />
          <div className="wr-door-frame">
            <span className="font-marcellus">403</span>
          </div>
        </div>
        <div className="wr-crowd">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="wr-walker" style={{ animationDelay: `${-i * 2.6}s` }}>
              <Figure delay={-i * 0.37} />
            </div>
          ))}
        </div>
        <div className="wr-behind" style={{ left: '6%' }}>
          <Figure delay={-0.2} />
        </div>
        <div className="wr-behind" style={{ left: '13%' }}>
          <Figure delay={-0.5} />
        </div>
        <div className="wr-me" style={{ left: `${meLeft}%`, opacity: turn ? 0 : 1 }}>
          <span className="wr-me-tag font-marcellus">TÚ</span>
          <Figure you />
        </div>
      </div>

      {/* Puesto */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
        className="w-full max-w-sm mt-8 rounded-2xl border border-amber-500/25 bg-gradient-to-b from-[#1c0a0c] to-black/80 p-6 text-center shadow-[0_0_40px_rgba(114,47,55,0.35)]"
      >
        <p className="font-marcellus text-[11px] tracking-[0.35em] uppercase text-slate-400">
          {turn ? 'Acceso concedido' : 'Estás en el puesto'}
        </p>
        <div className="mt-2 flex items-baseline justify-center gap-2 h-[4.5rem] sm:h-[5.25rem]">
          <AnimatePresence mode="popLayout">
            <motion.span
              key={turn ? 'ok' : position}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.35 }}
              className="font-marcellus text-6xl sm:text-7xl text-amber-200 drop-shadow-[0_0_18px_rgba(212,175,55,0.45)]"
            >
              {turn ? '403' : position}
            </motion.span>
          </AnimatePresence>
          {!turn && <span className="font-marcellus text-lg text-slate-400">de {room.total}</span>}
        </div>
        <div className="mt-5 h-1.5 rounded-full bg-white/5 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#722f37] via-[#9b3b46] to-[#d4af37] transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-4 font-sans text-[11px] text-slate-500 leading-relaxed">
          {turn
            ? 'Abriendo el formulario…'
            : ahead > 0
              ? `${ahead} ${ahead === 1 ? 'persona' : 'personas'} delante de ti · menos de ${secondsLeft < 60 ? `${Math.max(1, secondsLeft)} s` : '1 min'}`
              : 'Eres el siguiente. No cierres esta página.'}
        </p>
      </motion.div>

      <p className="mt-8 font-marcellus text-[11px] tracking-[0.45em] uppercase text-[#9b3b46]">No todos entran</p>

      <div className="mt-8 flex flex-col items-center gap-3">
        <button
          onClick={() => onNavigate('login')}
          className="flex items-center gap-2 text-xs font-sans text-slate-400 hover:text-slate-200 underline underline-offset-4"
        >
          <LogIn className="w-3.5 h-3.5" />
          Ya tengo cuenta · Acceder
        </button>
      </div>
    </div>
  );
};

const WR_CSS = `
.wr-stage { position: relative; height: 150px; overflow: hidden; border-radius: 16px;
  background: radial-gradient(120% 90% at 88% 60%, rgba(114,47,55,.35), transparent 60%), linear-gradient(180deg, rgba(0,0,0,.2), rgba(0,0,0,.65));
  border: 1px solid rgba(212,175,55,.12); }
.wr-floor { position: absolute; left: 0; right: 0; bottom: 18px; height: 1px;
  background: linear-gradient(90deg, transparent, rgba(212,175,55,.35) 30%, rgba(212,175,55,.55) 85%, transparent); }
.wr-door { position: absolute; right: 6%; bottom: 18px; width: 46px; height: 92px; }
.wr-door-frame { position: absolute; inset: 0; border: 1.5px solid rgba(212,175,55,.75); border-bottom: none;
  border-radius: 23px 23px 0 0; background: linear-gradient(180deg, rgba(212,175,55,.18), rgba(114,47,55,.35));
  display: flex; align-items: flex-start; justify-content: center; padding-top: 10px; }
.wr-door-frame span { font-size: 11px; letter-spacing: .15em; color: #e8cf8f; }
.wr-door-glow { position: absolute; inset: -30px -40px -6px; background: radial-gradient(closest-side, rgba(212,175,55,.35), transparent);
  animation: wr-glow 3.2s ease-in-out infinite; }
.wr-crowd { position: absolute; inset: 0; }
.wr-walker { position: absolute; bottom: 18px; left: 29%; width: 26px; animation: wr-walk 18.2s linear infinite; }
.wr-behind { position: absolute; bottom: 18px; width: 24px; opacity: .55; }
.wr-figure { width: 100%; height: auto; display: block; fill: #0b0607; stroke: rgba(212,175,55,.28); stroke-width: 1;
  animation: wr-bob .7s ease-in-out infinite; overflow: visible; }
.wr-face { fill: #000; stroke: none; }
.wr-leg { transform-box: fill-box; transform-origin: 50% 0; }
.wr-leg-a { animation: wr-step .7s ease-in-out infinite; }
.wr-leg-b { animation: wr-step .7s ease-in-out infinite reverse; }
.wr-me { position: absolute; bottom: 18px; left: 22%; width: 30px; transition: left .6s linear, opacity .9s ease 1.2s; }
.wr-me .wr-figure { fill: #1c0a0c; stroke: #d4af37; stroke-width: 1.4; filter: drop-shadow(0 0 8px rgba(212,175,55,.55)); }
.wr-me-tag { position: absolute; top: -20px; left: 50%; transform: translateX(-50%); font-size: 9px; letter-spacing: .3em;
  color: #d4af37; white-space: nowrap; }
.wr-open .wr-door-frame { background: linear-gradient(180deg, rgba(232,207,143,.75), rgba(212,175,55,.35)); box-shadow: 0 0 40px rgba(212,175,55,.6); transition: all 1s ease; }
.wr-open .wr-door-glow { animation-duration: 1s; }
@keyframes wr-walk {
  0% { transform: translateX(0); opacity: 0; }
  6% { opacity: .9; }
  80% { opacity: .9; }
  92% { transform: translateX(calc(min(36rem, 100vw - 2rem) * .58)); opacity: 0; }
  100% { transform: translateX(calc(min(36rem, 100vw - 2rem) * .58)); opacity: 0; }
}
@keyframes wr-step { 0%,100% { transform: rotate(-16deg); } 50% { transform: rotate(16deg); } }
@keyframes wr-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
@keyframes wr-glow { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .wr-walker, .wr-figure, .wr-leg-a, .wr-leg-b, .wr-door-glow { animation: none; }
  .wr-walker { opacity: 0; }
}
`;
