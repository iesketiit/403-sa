import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Drama, X, Check, Lock, ChevronLeft, ChevronRight } from 'lucide-react';
import { EventCharacter } from '../types';
import { getEventCharacters, getMyCharacterId, chooseCharacter } from '../utils/api';
import { SmartImage } from './SmartImage';
import { sound } from '../utils/soundEngine';

interface DressCodeSectionProps {
  eventId: string;
  userId: string;
  /** Tiene entrada aprobada o usada en este evento. */
  hasTicket: boolean;
  onChosenChange?: (character: EventCharacter | null) => void;
}

// Dress code personal: personajes de la ciudad (se crean en King). Todos los
// ven como guía; solo quien tiene entrada elige el suyo.
export const DressCodeSection: React.FC<DressCodeSectionProps> = ({ eventId, userId, hasTicket, onChosenChange }) => {
  const [characters, setCharacters] = useState<EventCharacter[]>([]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<EventCharacter | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([getEventCharacters(eventId), getMyCharacterId(eventId, userId)]).then(([list, mine]) => {
      if (!alive) return;
      setCharacters(list);
      setChosenId(mine && list.some(c => c.id === mine) ? mine : null);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [eventId, userId]);

  useEffect(() => {
    onChosenChange?.(characters.find(c => c.id === chosenId) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenId, characters]);

  if (!loaded || characters.length === 0) return null;

  const chosen = characters.find(c => c.id === chosenId) ?? null;

  const openCharacter = (c: EventCharacter) => {
    sound.playClick();
    setError('');
    setPhotoIdx(0);
    setOpen(c);
  };

  const handleChoose = async (c: EventCharacter) => {
    setSaving(true);
    setError('');
    const { error: err } = await chooseCharacter(c.id);
    setSaving(false);
    if (err) {
      setError(err);
      return;
    }
    sound.playClick();
    setChosenId(c.id);
  };

  return (
    <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
      <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800 gap-3">
        <div>
          <span className="text-[10px] font-marcellus text-slate-400 uppercase tracking-widest block">
            // DRESS CODE PERSONAL
          </span>
          <h3 className="font-marcellus text-xl font-bold text-slate-100">¿Quién serás en la corte?</h3>
        </div>
        <Drama className="w-5 h-5 text-gold/80 shrink-0" />
      </div>

      {chosen ? (
        <div className="mb-6 p-4 rounded-xl border border-gold/40 bg-gold/5 flex items-center gap-3">
          <Check className="w-4 h-4 text-gold shrink-0" />
          <p className="text-xs text-slate-200">
            Tu personaje: <strong className="font-marcellus text-gold-soft text-sm">{chosen.name}</strong>. Puedes cambiarlo
            cuando quieras antes del evento.
          </p>
        </div>
      ) : (
        <p className="text-xs text-slate-400 mb-6 leading-relaxed">
          {hasTicket
            ? 'Elige tu personaje y prepara tu look. Será parte de tu recuerdo de la noche.'
            : 'Inspírate con los personajes de esta noche. Al tener tu entrada podrás elegir el tuyo.'}
        </p>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        {characters.map(c => {
          const isMine = c.id === chosenId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => openCharacter(c)}
              className={`group relative text-left rounded-xl overflow-hidden border transition-all ${
                isMine ? 'border-gold/70 shadow-[0_0_24px_rgba(212,175,55,0.25)]' : 'border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="aspect-[3/4] bg-[#0d0507]">
                {c.imageUrls[0] ? (
                  <SmartImage
                    src={c.imageUrls[0]}
                    transform={{ width: 480, height: 640, resize: 'cover' }}
                    alt={c.name}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Drama className="w-10 h-10 text-slate-700" />
                  </div>
                )}
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-3">
                {c.palette.length > 0 && (
                  <div className="flex gap-1 mb-1.5">
                    {c.palette.map((p, i) => (
                      <span key={i} className="w-3 h-3 rounded-full border border-white/20" style={{ background: p }} />
                    ))}
                  </div>
                )}
                <p className="font-marcellus text-sm sm:text-base text-cream leading-tight">{c.name}</p>
                {c.tagline && <p className="text-[10px] sm:text-[11px] text-slate-300/80 line-clamp-2 mt-0.5">{c.tagline}</p>}
              </div>
              {isMine && (
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 border border-gold/60 text-[9px] font-marcellus tracking-widest text-gold uppercase">
                  Tu personaje
                </span>
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(null)}
          >
            <motion.div
              className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-800 bg-ink"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={e => e.stopPropagation()}
            >
              <button
                onClick={() => setOpen(null)}
                className="absolute top-3 right-3 z-20 p-2 rounded-full bg-black/60 border border-slate-700 text-slate-300 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>

              {open.imageUrls.length > 0 && (
                <div className="relative aspect-[4/5] bg-[#0d0507]">
                  <SmartImage
                    src={open.imageUrls[photoIdx]}
                    transform={{ width: 900, height: 1125, resize: 'cover' }}
                    alt={open.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-transparent" />
                  {open.imageUrls.length > 1 && (
                    <>
                      <button
                        onClick={() => setPhotoIdx(i => (i - 1 + open.imageUrls.length) % open.imageUrls.length)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 border border-slate-700 text-slate-200"
                        aria-label="Foto anterior"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setPhotoIdx(i => (i + 1) % open.imageUrls.length)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 border border-slate-700 text-slate-200"
                        aria-label="Foto siguiente"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <div className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
                        {open.imageUrls.map((_, i) => (
                          <span key={i} className={`h-1 rounded-full transition-all ${i === photoIdx ? 'w-5 bg-gold' : 'w-1.5 bg-white/40'}`} />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="p-6 space-y-5">
                <div>
                  <span className="text-[10px] font-marcellus tracking-[0.3em] text-gold/80 uppercase">Personaje</span>
                  <h4 className="font-marcellus text-2xl text-cream mt-1">{open.name}</h4>
                  {open.tagline && <p className="text-sm text-slate-300 mt-1">{open.tagline}</p>}
                </div>

                {open.palette.length > 0 && (
                  <div>
                    <span className="block text-[10px] tracking-widest uppercase text-slate-400 mb-2">Paleta</span>
                    <div className="flex gap-2 flex-wrap">
                      {open.palette.map((p, i) => (
                        <span key={i} className="flex items-center gap-1.5 px-2 py-1 rounded-full border border-slate-800 bg-black/50">
                          <span className="w-4 h-4 rounded-full border border-white/20" style={{ background: p }} />
                          <span className="text-[10px] text-slate-400 font-code uppercase">{p}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {open.description && <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{open.description}</p>}

                {open.tips.length > 0 && (
                  <div>
                    <span className="block text-[10px] tracking-widest uppercase text-slate-400 mb-2">Claves del look</span>
                    <ul className="space-y-1.5">
                      {open.tips.map((t, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-slate-200">
                          <span className="text-gold mt-0.5">✦</span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {error && <p className="text-xs text-red-400">{error}</p>}

                {hasTicket ? (
                  open.id === chosenId ? (
                    <div className="w-full py-3 rounded-xl border border-gold/50 bg-gold/10 text-center font-marcellus text-sm tracking-widest uppercase text-gold">
                      Este es tu personaje
                    </div>
                  ) : (
                    <button
                      onClick={() => handleChoose(open)}
                      disabled={saving}
                      className="w-full py-3 rounded-xl bg-wine hover:bg-wine-bright border border-gold/40 text-cream font-marcellus text-sm tracking-widest uppercase transition-all disabled:opacity-60"
                    >
                      {saving ? 'Guardando...' : chosenId ? 'Cambiar a este personaje' : 'Elegir este personaje'}
                    </button>
                  )
                ) : (
                  <div className="w-full py-3 rounded-xl border border-slate-800 bg-black/50 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <Lock className="w-3.5 h-3.5" />
                    Compra tu entrada para elegir tu personaje
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
