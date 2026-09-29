import React from 'react';
import { sponsorsFor } from '../data/sponsors';

interface SponsorsStripProps {
  citySlug?: string;
  /** "landing" = página pública de la ciudad; "panel" = dentro de la cuenta;
   *  "compact" = debajo de la lista de ciudades (sin fondo propio). */
  variant?: 'landing' | 'panel' | 'compact';
}

// Franja de patrocinadores: logos en blanco, todos con el mismo peso visual
// (los anchos se achican y los altos/cuadrados crecen un poco).
export const SponsorsStrip: React.FC<SponsorsStripProps> = ({ citySlug, variant = 'landing' }) => {
  const list = sponsorsFor(citySlug);
  if (list.length === 0) return null;
  const base = variant === 'landing' ? 44 : variant === 'compact' ? 32 : 34;

  return (
    <section
      aria-label="Patrocinadores"
      className={
        variant === 'landing'
          ? 'py-16 sm:py-20 px-5 border-t border-white/10 bg-black'
          : variant === 'compact'
            ? 'w-full max-w-3xl mt-16 sm:mt-20'
            : 'p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800'
      }
    >
      <div className="max-w-5xl mx-auto text-center">
        <p className="text-[10px] sm:text-xs tracking-[0.4em] uppercase text-gold/80 mb-2">Aliados de la corte</p>
        <div className={`w-16 h-px bg-gold/40 mx-auto ${variant === 'compact' ? 'mb-7' : 'mb-10'}`} />
        <ul
          className={`flex flex-wrap items-center justify-center ${
            variant === 'compact' ? 'gap-x-8 gap-y-6 sm:gap-x-10' : 'gap-x-10 gap-y-8 sm:gap-x-14'
          }`}
        >
          {list.map(s => {
            // Mismo "área" visual para todos: alto = base × √(1.6 / proporción).
            const h = Math.round(Math.min(base * 1.5, Math.max(base * 0.62, base * Math.sqrt(1.6 / s.aspect))));
            const img = (
              <img
                src={s.logo}
                alt={s.name}
                loading="lazy"
                decoding="async"
                style={{ height: h, width: Math.round(h * s.aspect) }}
                className="opacity-70 hover:opacity-100 transition-opacity duration-300"
              />
            );
            return (
              <li key={s.name}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.name}>
                    {img}
                  </a>
                ) : (
                  img
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
