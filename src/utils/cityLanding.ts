import { EventConfig } from '../types';

// Datos que usan las plantillas de la página pública de cada ciudad
// (Main Event / Secret Session). Todo sale del evento en King — el texto de
// la plantilla es fijo, solo cambian estos valores.

export const DEFAULT_MUSIC_GENRES = 'música urbana, reguetón, electrónica y funk brasileño';

const fmt = (date: Date, timeZone: string | undefined, opts: Intl.DateTimeFormatOptions): string => {
  try {
    return new Intl.DateTimeFormat('es-ES', { ...opts, timeZone }).format(date);
  } catch {
    // Zona horaria inválida o no soportada: cae a la del navegador.
    return new Intl.DateTimeFormat('es-ES', opts).format(date);
  }
};

export interface CityLandingData {
  city: string; // "Tulcán"
  cityUpper: string; // "TULCÁN"
  dateLong: string; // "31 DE OCTUBRE DE 2026"
  dayMonth: string; // "31 DE OCTUBRE"
  time: string; // "6:00 PM"
  purchaseDeadline: string; // "30 de octubre"
  minAge: number;
  genres: string; // "música urbana, reguetón, ..."
  genresCapitalized: string; // "Música urbana, reguetón, ..."
}

export function getCityLandingData(config: EventConfig): CityLandingData {
  const tz = config.timezone;
  const date = new Date(config.targetDate);

  const day = fmt(date, tz, { day: 'numeric' });
  const month = fmt(date, tz, { month: 'long' });
  const year = fmt(date, tz, { year: 'numeric' });

  // Hora en formato 12h "6:00 PM" (es-ES devuelve "p. m.", así que se arma a mano).
  const hour24 = Number(fmt(date, tz, { hour: 'numeric', hourCycle: 'h23' }));
  const minutes = fmt(date, tz, { minute: '2-digit' }).padStart(2, '0');
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  // El plazo de compra de una solicitud aprobada es las 23:59 del día
  // anterior al evento (misma regla que ya usa King) — se muestra ese día.
  const dayBefore = new Date(date.getTime() - 24 * 60 * 60 * 1000);
  const purchaseDeadline = `${fmt(dayBefore, tz, { day: 'numeric' })} de ${fmt(dayBefore, tz, { month: 'long' })}`;

  const genres = config.musicGenres?.trim() || DEFAULT_MUSIC_GENRES;

  return {
    city: config.city,
    cityUpper: config.city.toUpperCase(),
    dateLong: `${day} DE ${month} DE ${year}`.toUpperCase(),
    dayMonth: `${day} DE ${month}`.toUpperCase(),
    time: `${hour12}:${minutes} ${suffix}`,
    purchaseDeadline,
    minAge: config.minAge,
    genres,
    genresCapitalized: genres.charAt(0).toUpperCase() + genres.slice(1),
  };
}
