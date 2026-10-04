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
        {/* Logos en línea con text-wrap: balance: cuando no caben en una
            sola fila, el navegador reparte las filas parejas (4+4, 2+3+3…)
            en vez de dejar uno solo abajo. El margen negativo del ul
            compensa el medio espacio de los bordes, arriba, abajo y a los
            lados, para que el espaciado sea el mismo de antes. */}
        <ul
          className={`text-center text-balance leading-none ${
            variant === 'compact' ? '-mx-3.5 -my-3 sm:-mx-4' : variant === 'landing' ? '-mx-5 -my-4' : '-mx-5 -my-4 sm:-mx-6'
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
                className="block opacity-70 hover:opacity-100 transition-opacity duration-300"
              />
            );
            return (
              <li
                key={s.name}
                className={`inline-block align-middle ${
                  variant === 'compact'
                    ? 'mx-3.5 my-3 sm:mx-4'
                    : variant === 'landing'
                      ? 'mx-5 my-4 sm:mx-[22px]'
                      : 'mx-5 my-4 sm:mx-6'
                }`}
              >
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
