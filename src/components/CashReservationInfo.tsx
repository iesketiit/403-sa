import React from 'react';
import { Banknote, MapPin } from 'lucide-react';
import { CashPoint, PurchasedTicket } from '../types';
import { cashDeadline, CASH_EXPIRY_HOURS } from '../utils/api';
import { formatMoney } from '../utils/money';

interface Props {
  ticket: PurchasedTicket;
  cashPoints: CashPoint[];
  /** Personas de la compra (Palco / 2–3 juntas), solo informativo. */
  people?: number;
}

// Reserva para pagar en efectivo: dónde pagar, cuánto y hasta cuándo.
export const CashReservationInfo: React.FC<Props> = ({ ticket, cashPoints, people }) => {
  const pt = cashPoints.find(p => p.id === ticket.cashPointId);
  const until = cashDeadline(ticket).toLocaleString('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <div className="mb-3 p-3 rounded-lg bg-black/50 border border-gold/30 text-xs space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-marcellus font-bold text-slate-300 mb-1">
        <Banknote className="w-3.5 h-3.5 text-gold" />
        Reserva · paga en efectivo
      </div>
      {pt ? (
        <>
          <p className="text-slate-200 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-gold shrink-0" />
            <strong className="text-white">{pt.name}</strong>
          </p>
          {pt.address && <p className="text-slate-400 ml-5">{pt.address}</p>}
          {pt.hours && <p className="text-slate-500 ml-5">{pt.hours}</p>}
          {pt.mapsUrl && (
            <a
              href={pt.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-5 inline-block text-gold/80 underline underline-offset-2 hover:text-gold"
            >
              Ver en Google Maps
            </a>
          )}
        </>
      ) : (
        <p className="text-slate-400">En el local que elegiste al reservar.</p>
      )}
      <p className="text-slate-300">
        Total: <strong className="text-white">{formatMoney(ticket.totalPrice, ticket.currency)}</strong>
        {people && people > 1 ? ` · ${people} personas` : ''}
      </p>
      <p className="text-[#d8c7a3]">
        Paga antes del {until}. Lleva tu cédula; se activa apenas pagas.
      </p>
      <p className="text-[10px] text-slate-500">
        Si no pagas en {CASH_EXPIRY_HOURS} h, la reserva se libera.
      </p>
    </div>
  );
};
