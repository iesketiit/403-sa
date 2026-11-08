import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../utils/supabaseClient';
import { soulsAllowedAt } from '../utils/souls';

// "N almas frente a esta puerta": cuántas personas están mirando la página
// de esta ciudad AHORA, con Supabase Realtime (presencia anónima, sin
// guardar nada en la base). El número es real — nunca se inventa.
//
// Cuida la cuota de conexiones en vivo, que comparte con Puerta y King:
//   - Se apaga sola desde 12 h antes del evento hasta 24 h después, para
//     que la noche del evento las conexiones queden libres para la puerta.
//   - Solo se conecta con la pestaña visible y se desconecta a los 5 min.
//   - VITE_DISABLE_SOULS=true la apaga del todo.
//   - Solo aparece desde 3 almas (con 1 o 2 no aporta nada).

const MIN_TO_SHOW = 3;
const MAX_EMBERS = 24;
const SESSION_MS = 5 * 60 * 1000;


interface Props {
  eventId: string;
  targetDate?: string;
}

export const SoulsAtTheDoor: React.FC<Props> = ({ eventId, targetDate }) => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!eventId || !soulsAllowedAt(Date.now(), targetDate)) return;

    let channel: RealtimeChannel | null = null;
    let expired = false;
    const key = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

    const connect = () => {
      if (channel || expired) return;
      const ch = supabase.channel(`almas-${eventId}`, { config: { presence: { key } } });
      ch.on('presence', { event: 'sync' }, () => setCount(Object.keys(ch.presenceState()).length));
      ch.subscribe(status => {
        if (status === 'SUBSCRIBED') void ch.track({ since: Date.now() });
      });
      channel = ch;
    };
    const disconnect = () => {
      if (!channel) return;
      void supabase.removeChannel(channel);
      channel = null;
      setCount(0);
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? connect() : disconnect());

    if (document.visibilityState === 'visible') connect();
    document.addEventListener('visibilitychange', onVisibility);
    const stop = window.setTimeout(() => {
      expired = true;
      disconnect();
    }, SESSION_MS);

    return () => {
      window.clearTimeout(stop);
      document.removeEventListener('visibilitychange', onVisibility);
      disconnect();
    };
  }, [eventId, targetDate]);

  // Posición y ritmo de cada brasa: fijos por índice para que no salten
  // cuando cambia el número.
  const embers = useMemo(
    () =>
      Array.from({ length: MAX_EMBERS }, (_, i) => {
        const r = (n: number) => ((Math.sin((i + 1) * 12.9898 * n) * 43758.5453) % 1 + 1) % 1;
        return {
          left: `${6 + r(1) * 88}%`,
          delay: `${(r(2) * 3.2).toFixed(2)}s`,
          duration: `${(2.6 + r(3) * 1.8).toFixed(2)}s`,
          drift: `${Math.round((r(4) - 0.5) * 18)}px`,
        };
      }),
    []
  );

  const visible = count >= MIN_TO_SHOW;
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed left-3 bottom-4 sm:left-5 sm:bottom-5 z-40 pointer-events-none"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.6 }}
          aria-live="polite"
        >
          <div className="relative px-4 py-2 rounded-full border border-[#722F37]/60 bg-black/70 backdrop-blur-sm shadow-[0_0_20px_rgba(114,47,55,0.35)]">
            <div className="absolute inset-x-0 bottom-full h-12 overflow-visible" aria-hidden>
              {embers.slice(0, Math.min(count, MAX_EMBERS)).map((e, i) => (
                <span
                  key={i}
                  className="ember"
                  style={
                    {
                      left: e.left,
                      '--ember-delay': e.delay,
                      '--ember-duration': e.duration,
                      '--ember-drift': e.drift,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
            <p className="text-[12px] tracking-wide text-[#d8c7a3] whitespace-nowrap" style={{ fontFamily: "'Poppins', sans-serif" }}>
              <span className="font-semibold text-[#e8cf8f]">{count}</span> personas frente a esta puerta
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
