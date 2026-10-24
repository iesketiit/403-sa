import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ShieldQuestion, Crown, Lock, MapPin, Newspaper, CalendarDays, CheckCircle2 } from 'lucide-react';
import { getPublicEvents } from '../utils/api';
import { PublicEventSummary, ScreenView } from '../types';
import { EVENT_ICON_COMPONENTS } from '../utils/eventIcons';
import { sound } from '../utils/soundEngine';
import { formatMoney } from '../utils/money';
import { RowSkeleton } from '../components/Skeleton';

interface AboutViewProps {
  onNavigate: (screen: ScreenView) => void;
  onSelectEvent: (slug: string) => void;
}

// "Conócenos" — página real y siempre disponible que explica qué es 403 y
// en qué ciudades está activo ahora mismo. La lista de ciudades se lee en
// vivo de la base de datos, así que cuando se agrega una ciudad nueva en
// King, aparece aquí sola, sin tocar código.
export const AboutView: React.FC<AboutViewProps> = ({ onNavigate, onSelectEvent }) => {
  const [events, setEvents] = useState<PublicEventSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPublicEvents()
      .then(setEvents)
      .finally(() => setLoading(false));
  }, []);

  const openEvents = events.filter(e => e.status === 'open');
  const comingSoon = events.filter(e => e.status === 'coming_soon');

  return (
    <div className="relative z-10 min-h-screen px-4 sm:px-8 py-16 sm:py-24 max-w-3xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <button
          onClick={() => {
            sound.playClick();
            onNavigate('select-event');
          }}
          className="text-[11px] font-mono-code text-slate-500 hover:text-slate-300 tracking-widest uppercase mb-10 transition-colors"
        >
          ← Volver
        </button>

        <h1 className="font-marcellus text-3xl sm:text-4xl font-black text-slate-100 mb-2">403</h1>
        <p className="text-xs font-marcellus tracking-[0.25em] text-slate-500 uppercase mb-10">
          Acceso denegado, hasta que te lo ganes
        </p>

        <div className="space-y-5 text-slate-300 text-sm sm:text-base leading-relaxed mb-14">
          <p>
            <strong className="text-slate-100">403</strong> organiza experiencias y eventos presenciales
            exclusivos de Halloween, presentes en varias ciudades del mundo. No se compra la entrada
            directamente — primero se solicita acceso, un equipo revisa cada solicitud, y las personas
            aprobadas son quienes pueden comprar su entrada.
          </p>
          <p>
            El nombre viene del código de error HTTP <strong className="text-slate-100">403 "Forbidden"</strong>{' '}
            (acceso denegado): el acceso se gana, no se compra, igual que un servidor niega el paso
            hasta que tienes autorización.
          </p>
          <p>
            La comunidad de 403 —la <strong className="text-red-400">Corte</strong>— se divide en
            niveles según cercanía y estatus: Solicitante, Aceptado, Arconte y Rey.
          </p>
        </div>

        {/* Ciudades activas — se lee en vivo de la base de datos */}
        <div className="mb-14">
          <div className="flex items-center gap-2 mb-4">
            <MapPin className="w-4 h-4 text-red-400" />
            <h2 className="font-marcellus text-sm font-bold tracking-widest uppercase text-slate-200">
              Ciudades disponibles ahora
            </h2>
          </div>

          {loading && (
            <div className="flex flex-col gap-3" aria-label="Cargando ciudades">
              <RowSkeleton />
              <RowSkeleton />
            </div>
          )}

          {!loading && openEvents.length === 0 && (
            <p className="text-slate-600 text-xs font-mono-code">
              No hay ciudades habilitadas en este momento — vuelve pronto.
            </p>
          )}

          <div className="grid gap-3">
            {openEvents.map(ev => {
              const IconComp = EVENT_ICON_COMPONENTS[ev.icon] ?? Crown;
              return (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-800 bg-black/40 hover:border-red-900/60 transition-all overflow-hidden"
                >
                  <a
                    href={`/${ev.slug}`}
                    onClick={e => {
                      e.preventDefault();
                      sound.playClick();
                      onSelectEvent(ev.slug);
                    }}
                    className="flex items-center gap-3 p-4 hover:bg-red-950/10 transition-all"
                  >
                    <IconComp className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="font-marcellus text-sm text-slate-100">{ev.city}</span>
                    <span className="ml-auto text-[10px] font-mono-code text-slate-500 uppercase">
                      Solicitar acceso →
                    </span>
                  </a>

                  {/* Fecha y localidades — información pública, visible sin
                      necesidad de solicitar acceso ni iniciar sesión. */}
                  {(ev.targetDate || (ev.tiers && ev.tiers.length > 0)) && (
                    <div className="px-4 pb-4 pt-1 border-t border-slate-900 space-y-2.5">
                      {ev.targetDate && (
                        <div className="flex items-center gap-2 text-[11px] text-slate-400">
                          <CalendarDays className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          <span className="capitalize">
                            {new Date(ev.targetDate).toLocaleDateString('es-ES', {
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      )}
                      {ev.tiers && ev.tiers.length > 0 && (
                        <div className="grid gap-1.5">
                          {[...ev.tiers].sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut)).map(t => (
                            <div
                              key={t.id}
                              className={`flex items-start justify-between gap-3 text-[11px] p-2 rounded-lg border ${
                                t.soldOut ? 'bg-[#722F37]/25 border-[#722F37]' : 'bg-black/40 border-slate-900'
                              }`}
                            >
                              <div>
                                <span className={`font-marcellus ${t.soldOut ? 'text-[#c25a66] line-through' : 'text-slate-300'}`}>
                                  {t.name}
                                </span>
                                {t.soldOut && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-[#722F37] text-[9px] tracking-widest uppercase text-[#f6efe2]">
                                    Agotado
                                  </span>
                                )}
                                {t.perks && t.perks.length > 0 && (
                                  <ul className="mt-1 space-y-0.5">
                                    {t.perks.map((perk, i) => (
                                      <li key={i} className="flex items-center gap-1 text-slate-500">
                                        <CheckCircle2 className="w-2.5 h-2.5 text-red-400 shrink-0" />
                                        {perk}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              <span className="font-mono-code text-slate-200 shrink-0">
                                {formatMoney(t.price, ev.currency || 'USD')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {comingSoon.length > 0 && (
            <div className="grid gap-3 mt-3">
              {comingSoon.map(ev => {
                const IconComp = EVENT_ICON_COMPONENTS[ev.icon] ?? Lock;
                return (
                  <div
                    key={ev.id}
                    className="flex items-center gap-3 p-4 rounded-xl border border-slate-900 bg-black/20 opacity-60"
                  >
                    <IconComp className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="font-marcellus text-sm text-slate-400">{ev.city}</span>
                    <span className="ml-auto text-[10px] font-mono-code text-slate-600 uppercase">
                      Abre pronto
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Galería estilo Instagram — imágenes reales de campaña, con link
            a la cuenta real. (Nota aparte para ti: esto NO es un feed en
            vivo sincronizado con Instagram — eso requiere conectar la
            Instagram Graph API con un token de tu cuenta de negocio. Esta
            galería es curada a mano; te explico abajo cómo hacerla en
            vivo si la quieres.) */}
        <div className="mb-14">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-marcellus text-sm font-bold tracking-widest uppercase text-slate-200">
              Síguenos
            </h2>
            <a
              href="https://instagram.com/events.403"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-mono-code text-red-400 hover:text-red-300 uppercase tracking-widest"
            >
              @events.403 →
            </a>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {['/blog/mascara-corona-sella.webp', '/blog/velos-corte-ibarra-1.webp', '/blog/sobres-lacre-403.webp',
              '/blog/copas-ceremonia-empezar.webp', '/blog/trono-rey-llegara.webp', '/blog/telefono-no-todos-entran.webp'].map((src, i) => (
              <a
                key={i}
                href="https://instagram.com/events.403"
                target="_blank"
                rel="noopener noreferrer"
                className="aspect-square overflow-hidden rounded-lg border border-slate-800 hover:opacity-80 transition-opacity"
              >
                <img src={src} alt="403 en Instagram" loading="lazy" className="w-full h-full object-cover" />
              </a>
            ))}
          </div>
        </div>

        {/* Enlace al blog */}
        <button
          onClick={() => {
            sound.playClick();
            onNavigate('blog');
          }}
          className="w-full flex items-center gap-3 p-4 rounded-xl border border-amber-800/40 bg-amber-950/10 hover:bg-amber-950/20 transition-all text-left"
        >
          <Newspaper className="w-4 h-4 text-amber-300 shrink-0" />
          <div>
            <span className="font-marcellus text-sm text-slate-100 block">
              Datos curiosos sobre 403
            </span>
            <span className="text-[11px] text-slate-500">
              La historia detrás de cada símbolo de la marca
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2 mt-10 text-slate-600">
          <ShieldQuestion className="w-3.5 h-3.5" />
          <p className="text-[11px] font-mono-code">
            ¿Tienes dudas? Escríbenos por WhatsApp desde cualquier página del sitio.
          </p>
        </div>
      </motion.div>
    </div>
  );
};
