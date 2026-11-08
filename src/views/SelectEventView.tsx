import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, X } from 'lucide-react';
import { ScrambleText } from '../components/ScrambleText';
import { Magnetic } from '../components/Magnetic';
import { PublicEventSummary } from '../types';
import { getPublicEvents } from '../utils/api';
import { EVENT_ICON_COMPONENTS } from '../utils/eventIcons';
import { sound } from '../utils/soundEngine';
import { categoryLabel, categoryEffectClass } from '../utils/eventCategory';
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
  // Ciudad SOLD OUT: no se entra directo; se avisa y solo quien ya tiene
  // entrada sigue (para iniciar sesión y ver su QR).
  const [soldOutCity, setSoldOutCity] = useState<{ city: string; slug: string } | null>(null);

  useEffect(() => {
    getPublicEvents().then(list => {
      setEvents(list);
      setLoading(false);
    });
  }, []);

  return (
    <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-16 text-center select-none">
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-md flex flex-col items-center space-y-3 mb-12"
      >
        <h1 className="font-marcellus text-3xl sm:text-4xl font-black tracking-[0.25em] text-slate-100">
          <SecretKnockTarget onOpen={() => setSecretOpen(true)} className="cursor-default px-3 -mx-3 py-2 -my-2">
            403
          </SecretKnockTarget>
        </h1>
        <p className="text-[11px] sm:text-xs font-marcellus tracking-[0.3em] text-slate-500 uppercase">
          Elige tu ciudad
        </p>
        {/* Descripción real y visible de qué es 403 — antes esto vivía
            solo como texto oculto (sr-only), lo cual Google puede
            interpretar como "hidden text" si no hay nada visible
            equivalente. Ahora la idea central SÍ se ve, sutil y acorde
            al diseño; el detalle extendido (fecha exacta, etc.) se deja
            como sr-only, ya que ahí sí es solo información suplementaria
            para lectores de pantalla y buscadores. */}
        <p className="text-[10px] sm:text-[11px] text-slate-500 max-w-xs leading-relaxed">
          Experiencia privada y exclusiva, presente en varias ciudades del mundo. No se compra la
          entrada — se solicita acceso.
        </p>
        {notice && (
          <p className="text-[11px] text-amber-400/80 font-marcellus tracking-wide mt-2">{notice}</p>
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
          <p className="text-slate-600 text-xs font-marcellus tracking-widest">
            Aún no hay eventos configurados.
          </p>
        )}

        {events.map((ev, idx) => {
          const isOpen = ev.status === 'open';
          // Ciudad SOLD OUT: todas sus localidades marcadas agotadas en King.
          const citySoldOut = isOpen && !!ev.tiers?.length && ev.tiers.every(t => t.soldOut);
          const IconComp = isOpen ? EVENT_ICON_COMPONENTS[ev.icon] ?? Lock : Lock;
          return (
            <motion.div
              key={ev.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: idx * 0.06 }}
            >
              <Magnetic strength={isOpen ? 8 : 0} className="w-full">
                {/* <a href> real (no solo un <button onClick>) — así Google
                    puede descubrir y seguir el enlace a cada ciudad como
                    un enlace interno de verdad, no solo una acción de JS. */}
                <a
                  href={isOpen ? `/${ev.slug}` : undefined}
                  role={isOpen ? undefined : 'button'}
                  aria-label={isOpen ? undefined : `${ev.city}: abre pronto`}
                  tabIndex={isOpen ? undefined : 0}
                  onKeyDown={e => {
                    if (!isOpen && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setFlashlightCity(ev.city);
                    }
                  }}
                  onClick={e => {
                    if (!isOpen) {
                      e.preventDefault();
                      setFlashlightCity(ev.city);
                      return;
                    }
                    if (citySoldOut) {
                      e.preventDefault();
                      sound.playModalOpen();
                      setSoldOutCity({ city: ev.city, slug: ev.slug });
                      return;
                    }
                    e.preventDefault();
                    sound.playPortalTransition();
                    onSelectEvent(ev.slug);
                  }}
                  onMouseEnter={() => isOpen && sound.playButtonHover()}
                  className={`w-full py-4 px-6 rounded-md border font-marcellus text-sm font-semibold tracking-[0.25em] uppercase transition-all duration-300 flex items-center justify-center gap-3 ${
                    isOpen ? categoryEffectClass(ev.category) : ''
                  } ${
                    isOpen
                      ? 'bg-[#160609] border-red-900/60 hover:border-slate-300 text-slate-100 hover:text-white hover:bg-[#25080e] hover:shadow-[0_0_25px_rgba(225,29,72,0.35)] cursor-pointer'
                      : 'bg-black/30 border-slate-800 text-slate-600 hover:text-slate-400 hover:border-slate-700 cursor-pointer'
                  }`}
                >
                  <IconComp className="w-4 h-4 shrink-0" />
                  {isOpen ? (
                    <>
                      <ScrambleText text={ev.city} duration={600} />
                      {categoryLabel(ev.category) && (
                        <span className="text-[10px] tracking-wider opacity-70 normal-case">
                          ({categoryLabel(ev.category)})
                        </span>
                      )}
                      {citySoldOut && (
                        <span className="ml-1 px-2 py-0.5 rounded border border-[#c9a96e]/60 bg-[#722F37]/60 text-[9px] tracking-[0.25em] text-[#f3e7cf]">
                          SOLD OUT
                        </span>
                      )}
                    </>
                  ) : (
                    <span>{ev.city} (Abre pronto)</span>
                  )}
                </a>
              </Magnetic>
            </motion.div>
          );
        })}
      </div>

      {/* Patrocinadores (todos los que aplican a todas las ciudades) */}
      {!loading && <SponsorsStrip variant="compact" />}

      <SecretDoorReveal open={secretOpen} onClose={closeSecret} />
      <FlashlightReveal city={flashlightCity} onClose={closeFlashlight} />

      <AnimatePresence>
        {soldOutCity && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
            onClick={() => setSoldOutCity(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              onClick={e => e.stopPropagation()}
              className="relative w-full max-w-sm p-7 rounded-2xl border border-[#c9a96e]/40 bg-gradient-to-b from-[#1a0609] via-[#0b0204] to-black text-center shadow-[0_0_60px_rgba(114,47,55,0.45)]"
            >
              <button
                onClick={() => setSoldOutCity(null)}
                aria-label="Cerrar"
                className="absolute top-3 right-3 p-2 rounded-full text-slate-400 hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
              <p className="font-marcellus text-[11px] tracking-[0.4em] uppercase text-[#c9a96e]">{soldOutCity.city}</p>
              <h2 className="font-marcellus text-3xl font-black tracking-[0.2em] text-[#f3e7cf] mt-3">SOLD OUT</h2>
              <p className="font-marcellus text-[11px] tracking-[0.35em] uppercase text-[#c9a96e]/80 mt-2">No todos entran</p>
              <p className="text-xs text-slate-400 mt-5 leading-relaxed">
                Todas las entradas de {soldOutCity.city} se agotaron.
              </p>
              <button
                onClick={() => {
                  const slug = soldOutCity.slug;
                  setSoldOutCity(null);
                  sound.playPortalTransition();
                  onSelectEvent(slug);
                }}
                className="mt-6 w-full py-3 rounded-xl border border-[#c9a96e]/60 bg-[#722F37]/50 hover:bg-[#722F37]/80 text-[#f3e7cf] font-marcellus text-[11px] tracking-[0.25em] uppercase transition-all"
              >
                Ya tengo mi entrada
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
