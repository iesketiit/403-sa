import { EventConfig } from '../types';

// Ciudad SOLD OUT (botón "Marcar SOLD OUT" de King): todas sus localidades
// agotadas, o el aviso "% agotado" en 100. Con la ciudad así no se reciben
// solicitudes ni compras; quien ya tiene cuenta solo puede Acceder.
export const isCitySoldOut = (cfg: Pick<EventConfig, 'ticketTiers' | 'soldOutPercent'> | null | undefined): boolean =>
  !!cfg &&
  ((cfg.soldOutPercent ?? 0) >= 100 || (cfg.ticketTiers.length > 0 && cfg.ticketTiers.every(t => t.soldOut)));
