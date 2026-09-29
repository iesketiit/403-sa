import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Compass, Lock, Unlock, MapPin, KeyRound } from 'lucide-react';
import { MapLevelsState } from '../types';
import { getMapLevels } from '../utils/api';
import { buildGoogleMapsUrl, buildAppleMapsUrl } from '../utils/maps';
import { sound } from '../utils/soundEngine';

interface SecretMapLevelsProps {
  eventId: string;
  /** Se muestra si esta ciudad no tiene niveles configurados en King. */
  fallback: React.ReactNode;
}

const pad = (n: number) => String(n).padStart(2, '0');

const formatLeft = (ms: number) => {
  if (ms <= 0) return 'Abriendo...';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m` : `${pad(h)}:${pad(m)}:${pad(sec)}`;
};

const formatUnlock = (iso: string) =>
  new Date(iso).toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });

// Mapa secreto por niveles: la ubicación se va revelando sola según las
// fechas que se ponen en King. El contenido de cada nivel solo llega desde
// el servidor cuando ya abrió y la persona tiene entrada.
export const SecretMapLevels: React.FC<SecretMapLevelsProps> = ({ eventId, fallback }) => {
  const [state, setState] = useState<MapLevelsState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());
  // Diferencia entre el reloj del servidor y el del teléfono.
  const skew = useRef(0);

  const load = React.useCallback(async () => {
    const s = await getMapLevels(eventId);
    if (s?.serverNow) skew.current = new Date(s.serverNow).getTime() - Date.now();
    setState(s);
    setLoaded(true);
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now() + skew.current), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Cuando llega la hora de un nivel, se vuelve a pedir su contenido.
  const nextUnlock = state?.levels.find(l => !l.unlocked)?.unlockAt;
  useEffect(() => {
    if (!nextUnlock) return;
    const ms = new Date(nextUnlock).getTime() - (Date.now() + skew.current);
    const t = window.setTimeout(load, Math.min(Math.max(ms, 0) + 1500, 2147483000));
    return () => window.clearTimeout(t);
  }, [nextUnlock, load]);

  if (!loaded) return null;
  if (!state || state.levels.length === 0) return <>{fallback}</>;

  const openCount = state.levels.filter(l => new Date(l.unlockAt).getTime() <= now).length;
  const total = state.levels.length;

  return (
    <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.8)] relative overflow-hidden">
      <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800 gap-3">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-slate-300" />
          <div>
            <span className="text-[10px] font-marcellus text-slate-400 uppercase tracking-widest block">// MAPA SECRETO</span>
            <h3 className="font-marcellus text-lg font-bold text-slate-100">El camino a la puerta</h3>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-[11px] font-marcellus tracking-widest border border-gold/40 text-gold bg-black/50 shrink-0">
          {openCount}/{total}
        </span>
      </div>

      {/* Barra de progreso */}
      <div className="h-1 rounded-full bg-slate-900 mb-8 overflow-hidden">
        <motion.div
          className="h-full bg-gradient-to-r from-wine to-gold"
          initial={{ width: 0 }}
          animate={{ width: `${(openCount / total) * 100}%` }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />
      </div>

      {!state.hasAccess && (
        <div className="mb-6 p-3 rounded-xl border border-slate-800 bg-black/50 flex items-center gap-2 text-xs text-slate-400">
          <KeyRound className="w-4 h-4 text-gold/70 shrink-0" />
          Solo quienes tienen entrada aprobada ven lo que revela cada nivel.
        </div>
      )}

      <ol className="relative space-y-5">
        <span className="absolute left-[15px] top-2 bottom-2 w-px bg-slate-800" aria-hidden />
        {state.levels.map(l => {
          const unlocked = new Date(l.unlockAt).getTime() <= now;
          const showContent = unlocked && l.body !== undefined;
          const hasMap = showContent && l.lat != null && l.lng != null;
          return (
            <li key={l.level} className="relative pl-11">
              <span
                className={`absolute left-0 top-0 w-8 h-8 rounded-full flex items-center justify-center border ${
                  unlocked ? 'border-gold/70 bg-gold/10 text-gold' : 'border-slate-700 bg-black text-slate-500'
                }`}
              >
                {unlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              </span>

              <p className="text-[10px] font-marcellus tracking-[0.25em] uppercase text-slate-500">Nivel {l.level}</p>
              <h4 className={`font-marcellus text-base ${unlocked ? 'text-cream' : 'text-slate-300'}`}>{l.title}</h4>

              {showContent ? (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 space-y-3">
                  {l.body && <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">{l.body}</p>}
                  {hasMap && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={buildGoogleMapsUrl(l.lat!, l.lng!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => sound.playClick()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/60 border border-slate-700 hover:border-gold/60 text-[11px] font-marcellus text-slate-200 uppercase tracking-wide transition-all"
                      >
                        <MapPin className="w-3.5 h-3.5 text-red-400" />
                        Google Maps
                      </a>
                      <a
                        href={buildAppleMapsUrl(l.lat!, l.lng!, l.placeLabel)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => sound.playClick()}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/60 border border-slate-700 hover:border-gold/60 text-[11px] font-marcellus text-slate-200 uppercase tracking-wide transition-all"
                      >
                        <MapPin className="w-3.5 h-3.5 text-red-400" />
                        Apple Maps
                      </a>
                    </div>
                  )}
                </motion.div>
              ) : unlocked ? (
                state.hasAccess ? (
                  <button onClick={load} className="mt-1 text-xs text-gold-soft underline underline-offset-4">
                    Abriendo... toca para ver
                  </button>
                ) : (
                  <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
                    <Lock className="w-3 h-3" /> Revelado solo para quienes tienen entrada.
                  </p>
                )
              ) : (
                <div className="mt-1.5 space-y-1">
                  {l.teaser && <p className="text-xs text-slate-400 italic">{l.teaser}</p>}
                  <p className="text-[11px] text-slate-500">
                    Se abre el {formatUnlock(l.unlockAt)} ·{' '}
                    <span className="text-gold-soft tabular-nums">{formatLeft(new Date(l.unlockAt).getTime() - now)}</span>
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};
