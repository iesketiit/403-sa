import { useEffect, useState } from 'react';
import { EventConfig } from '../types';
import { supabase } from './supabaseClient';

// La ubicación secreta ya no viene con el evento (era pública): se pide
// aparte y el servidor solo la entrega si ya se reveló y la persona tiene
// entrada (o es Arconte / del equipo). Ver migration-ubicacion-protegida.sql.
interface LocationResult {
  revealed: boolean;
  access: boolean;
  venueName?: string;
  address?: string;
  coordinates?: string;
  lat?: number | null;
  lng?: number | null;
  hints?: string[];
}

export const useEventLocation = (eventConfig: EventConfig, userId?: string): EventConfig => {
  const [loc, setLoc] = useState<LocationResult | null>(null);
  // null = el SQL todavía no se ejecutó: se usa el evento tal cual (como antes).
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    if (!eventConfig.id) return;
    let alive = true;
    supabase.rpc('get_event_location', { p_event_id: eventConfig.id }).then(({ data, error }) => {
      if (!alive) return;
      if (error) {
        if (/get_event_location|schema cache|does not exist/i.test(error.message)) setUnsupported(true);
        setLoc(null);
        return;
      }
      setLoc(data as LocationResult);
    });
    return () => {
      alive = false;
    };
  }, [eventConfig.id, eventConfig.locationRevealed, userId]);

  if (unsupported) return eventConfig;
  if (!loc || !loc.access) {
    return {
      ...eventConfig,
      locationRevealed: false,
      secretVenueName: '',
      secretAddress: '',
      secretCoordinates: '',
      secretLat: undefined,
      secretLng: undefined,
      secretHints: [],
    };
  }
  return {
    ...eventConfig,
    locationRevealed: !!loc.revealed,
    secretVenueName: loc.venueName ?? '',
    secretAddress: loc.address ?? '',
    secretCoordinates: loc.coordinates ?? '',
    secretLat: loc.lat == null ? undefined : Number(loc.lat),
    secretLng: loc.lng == null ? undefined : Number(loc.lng),
    secretHints: Array.isArray(loc.hints) ? loc.hints : [],
  };
};
