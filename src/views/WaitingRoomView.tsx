import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, KeyRound, LogIn, Crown } from 'lucide-react';
import { ScreenView, WaitingRoom } from '../types';
import { getWaitingRoom } from '../utils/api';

// Sala de espera de una ciudad. La activa King ("Lista de espera") y ahí
// mismo se escriben el título, el mensaje y el puesto que se muestra.
// Mientras la persona tiene la página abierta se vuelve a leer cada
// 20 s: si King cambia el puesto se actualiza solo, y si King la
// desactiva se abre el formulario de solicitud sin recargar.

const POLL_MS = 20_000;
const DEFAULT_TITLE = 'NO CIERRES ESTA PÁGINA';
const DEFAULT_MESSAGE = 'Próximamente podrás solicitar acceso. Estás en la fila — cuando se abran las puertas, esta página te dejará pasar.';

interface Props {
  eventId: string;
  city: string;
  room: WaitingRoom;
  onNavigate: (screen: ScreenView) => void;
  // King la desactivó: se pasa al formulario normal.
  onOpen: () => void;
  // Solicitar con código de Arconte/Referido (si King lo permite).
  onUseCode: () => void;
}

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

export const WaitingRoomView: React.FC<Props> = ({ eventId, city, room: initialRoom, onNavigate, onOpen, onUseCode }) => {
  const [room, setRoom] = useState<WaitingRoom>(initialRoom);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  // Si el evento llega con otra config (King cambió algo y la app recargó
  // el evento), se toma esa.
  useEffect(() => setRoom(initialRoom), [initialRoom]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      const next = await getWaitingRoom(eventId);
      if (!alive || next === null) return; // error de red: se ignora
      if (!next || !next.enabled) {
        onOpenRef.current();
        return;
      }
      setRoom(next);
    };
    const id = window.setInterval(tick, POLL_MS);
    const onVis = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [eventId]);

  const ahead = Math.max(0, room.position - 1);
  const progress = Math.min(100, Math.max(2, ((room.total - ahead) / room.total) * 100));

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

        <h1 className="mt-6 font-marcellus text-2xl sm:text-4xl tracking-[0.12em] text-amber-50 uppercase leading-tight">
          {room.title.trim() || DEFAULT_TITLE}
        </h1>
        <p className="mt-4 font-sans text-sm sm:text-base text-slate-300 leading-relaxed max-w-md mx-auto whitespace-pre-line">
          {room.message.trim() || DEFAULT_MESSAGE}
        </p>
      </motion.div>

      {/* La fila caminando hacia la puerta */}
      <div className="wr-stage w-full max-w-xl mt-10" aria-hidden="true">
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
        {/* Los que vienen detrás de ti */}
        <div className="wr-behind" style={{ left: '6%' }}>
          <Figure delay={-0.2} />
        </div>
        <div className="wr-behind" style={{ left: '13%' }}>
          <Figure delay={-0.5} />
        </div>
        <div className="wr-me">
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
        <p className="font-marcellus text-[11px] tracking-[0.35em] uppercase text-slate-400">Estás en el puesto</p>
        <div className="mt-2 flex items-baseline justify-center gap-2">
          <AnimatePresence mode="popLayout">
            <motion.span
              key={room.position}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.45 }}
              className="font-marcellus text-6xl sm:text-7xl text-amber-200 drop-shadow-[0_0_18px_rgba(212,175,55,0.45)]"
            >
              {room.position}
            </motion.span>
          </AnimatePresence>
          <span className="font-marcellus text-lg text-slate-400">de {room.total}</span>
        </div>
        <div className="mt-5 h-1.5 rounded-full bg-white/5 overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#722f37] via-[#9b3b46] to-[#d4af37]"
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.8 }}
          />
        </div>
        <p className="mt-4 font-sans text-[11px] text-slate-500 leading-relaxed">
          No cierres ni recargues esta página — se actualiza sola.
        </p>
      </motion.div>

      <p className="mt-8 font-marcellus text-[11px] tracking-[0.45em] uppercase text-[#9b3b46]">No todos entran</p>

      <div className="mt-8 flex flex-col items-center gap-3">
        {room.allowCodes && (
          <button
            onClick={onUseCode}
            className="flex items-center gap-2 text-xs font-sans text-amber-200/80 hover:text-amber-100 underline underline-offset-4"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Tengo código de Arconte o Referido
          </button>
        )}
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
.wr-me { position: absolute; bottom: 18px; left: 22%; width: 30px; }
.wr-me .wr-figure { fill: #1c0a0c; stroke: #d4af37; stroke-width: 1.4; filter: drop-shadow(0 0 8px rgba(212,175,55,.55)); }
.wr-me-tag { position: absolute; top: -20px; left: 50%; transform: translateX(-50%); font-size: 9px; letter-spacing: .3em;
  color: #d4af37; white-space: nowrap; }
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
