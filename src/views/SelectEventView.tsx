import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Lock } from 'lucide-react';
import { ScrambleText } from '../components/ScrambleText';
import { Magnetic } from '../components/Magnetic';
import { PublicEventSummary } from '../types';
import { getPublicEvents } from '../utils/api';
import { EVENT_ICON_COMPONENTS } from '../utils/eventIcons';
import { sound } from '../utils/soundEngine';
import { categoryLabel, categoryEffectClass } from '../utils/eventCategory';
import { formatMoney } from '../utils/money';
import { RowSkeleton } from '../components/Skeleton';
import { SponsorsStrip } from '../components/SponsorsStrip';
import { SecretKnockTarget, SecretDoorReveal } from '../components/SecretDoor';
import { FlashlightReveal } from '../components/FlashlightReveal';

interface SelectEventViewProps {
  onSelectEvent: (slug: string) => void;
  notice?: string;
}

export const SelectEventView: React.FC<SelectEventViewProps> = ({ onSelectEvent, notice }) => {
  const [events, setEvents] = useState<PublicEventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  // Toque secreto 4-0-3 sobre el "403" (o el enlace /?puerta=403).
  const [secretOpen, setSecretOpen] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('puerta') === '403'
  );
  // Ciudad cerrada que se está "iluminando" con la linterna.
  const [flashlightCity, setFlashlightCity] = useState<string | null>(null);

  const closeSecret = useCallback(() => {
    setSecretOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has('puerta')) {
      url.searchParams.delete('puerta');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
  }, []);
  const closeFlashlight = useCallback(() => setFlashlightCity(null), []);

  useEffect(() => {
    getPublicEvents().then(list => {
      setEvents(list);
      setLoading(false);
    });
  }, []);

  const openEvents = events.filter(ev => ev.status === 'open');
  const soonEvents = events.filter(ev => ev.status !== 'open');

  // "Desde $35" — el precio más bajo publicado de la ciudad (ya es público).
  const fromPrice = (ev: PublicEventSummary): string | null => {
    const prices = (ev.tiers ?? []).filter(t => !t.soldOut && t.price > 0).map(t => t.price);
    if (!prices.length || !ev.currency) return null;
    return `Desde ${formatMoney(Math.min(...prices), ev.currency)}`;
  };
  const shortDate = (iso?: string): string | null => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-16 text-center select-none">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-lg flex flex-col items-center mb-12"
      >
        <p className="font-code text-[11px] tracking-[0.35em] text-[#d4af37]/70 uppercase mb-3">Código 403</p>
        <h1 className="font-marcellus text-6xl sm:text-7xl font-black tracking-[0.18em] text-[#fcf8f0] drop-shadow-[0_0_30px_rgba(114,47,55,0.55)]">
          <SecretKnockTarget onOpen={() => setSecretOpen(true)} className="cursor-default px-3 -mx-3 py-2 -my-2">
            403
          </SecretKnockTarget>
        </h1>
        <div className="flex items-center gap-3 mt-4" aria-hidden="true">
          <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#d4af37]/60" />
          <span className="font-marcellus text-xs sm:text-sm tracking-[0.4em] text-[#e8cf8f]">NO TODOS ENTRAN</span>
          <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#d4af37]/60" />
        </div>
        {/* Descripción real y visible de qué es 403 — antes esto vivía
            solo como texto oculto (sr-only), lo cual Google puede
            interpretar como "hidden text" si no hay nada visible
            equivalente. */}
        <p className="text-xs sm:text-[13px] text-slate-400 max-w-sm leading-relaxed mt-6">
          Evento exclusivo de Halloween, presente en varias ciudades del mundo. No se compra la
          entrada — se solicita acceso.
        </p>
        <p className="text-[11px] sm:text-xs font-marcellus tracking-[0.3em] text-slate-500 uppercase mt-8">
          Elige tu ciudad
        </p>
        {notice && (
          <p className="text-xs text-amber-400/80 font-marcellus tracking-wide mt-3">{notice}</p>
        )}
      </motion.div>

      <div className="w-full max-w-md flex flex-col gap-4">
        {loading && (
          <div className="flex flex-col gap-4" aria-label="Cargando ciudades">
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
          </div>
        )}

        {!loading && events.length === 0 && (
          <p className="text-slate-500 text-xs font-marcellus tracking-widest">
            Aún no hay eventos configurados.
          </p>
        )}

        {openEvents.map((ev, idx) => {
          const IconComp = EVENT_ICON_COMPONENTS[ev.icon] ?? Lock;
          const meta = [shortDate(ev.targetDate), fromPrice(ev)].filter(Boolean).join(' · ');
          return (
            <motion.div
              key={ev.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: idx * 0.06 }}
            >
              <Magnetic strength={8} className="w-full">
                {/* <a href> real (no solo un <button onClick>) — así Google
                    puede descubrir y seguir el enlace a cada ciudad como
                    un enlace interno de verdad, no solo una acción de JS. */}
                <a
                  href={`/${ev.slug}`}
                  onClick={e => {
                    e.preventDefault();
                    sound.playPortalTransition();
                    onSelectEvent(ev.slug);
                  }}
                  onMouseEnter={() => sound.playButtonHover()}
                  className={`w-full py-4 px-6 rounded-md border font-marcellus transition-all duration-300 flex flex-col items-center justify-center gap-1.5 bg-[#160609] border-red-900/60 hover:border-[#d4af37]/60 text-slate-100 hover:text-white hover:bg-[#25080e] hover:shadow-[0_0_25px_rgba(155,59,70,0.35)] cursor-pointer ${categoryEffectClass(ev.category)}`}
                >
                  <span className="flex items-center justify-center gap-3 text-sm sm:text-base font-semibold tracking-[0.25em] uppercase">
                    <IconComp className="w-4 h-4 shrink-0 text-[#e8cf8f]" />
                    <ScrambleText text={ev.city} duration={600} />
                  </span>
                  {(categoryLabel(ev.category) || meta) && (
                    <span className="text-[11px] tracking-[0.15em] text-slate-400 normal-case font-sans">
                      {[categoryLabel(ev.category), meta].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </a>
              </Magnetic>
            </motion.div>
          );
        })}

        {soonEvents.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: openEvents.length * 0.06 + 0.1 }}
            className="mt-4"
          >
            <p className="text-[11px] font-marcellus tracking-[0.35em] text-slate-500 uppercase mb-3">Próximamente</p>
            <div className="flex flex-wrap justify-center gap-2">
              {soonEvents.map(ev => (
                <button
                  key={ev.id}
                  type="button"
                  aria-label={`${ev.city}: abre pronto`}
                  onClick={() => setFlashlightCity(ev.city)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-slate-800 bg-black/30 text-slate-400 hover:text-slate-200 hover:border-slate-600 font-marcellus text-xs tracking-[0.2em] uppercase transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  {ev.city}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Patrocinadores (todos los que aplican a todas las ciudades) */}
      {!loading && <SponsorsStrip variant="compact" />}

      <SecretDoorReveal open={secretOpen} onClose={closeSecret} />
      <FlashlightReveal city={flashlightCity} onClose={closeFlashlight} />
    </div>
  );
};
