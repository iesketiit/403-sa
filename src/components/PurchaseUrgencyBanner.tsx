import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CreditCard, Lock, AlertTriangle, MessageCircle } from 'lucide-react';
import { EventConfig } from '../types';
import { getMyPurchaseDeadline } from '../utils/api';
import { formatMoney, formatPhaseDate } from '../utils/money';
import { sound } from '../utils/soundEngine';

interface Props {
  eventConfig: EventConfig;
  onBuy: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

// Aviso fijo para el aprobado que TODAVÍA no compra: deja claro que la
// aprobación no es la entrada, muestra la cuenta regresiva real de su plazo
// personal (el mismo que bloquea la compra en la base de datos), el precio
// "desde" y la preventa activa. Todo con datos reales — nada inventado.
export const PurchaseUrgencyBanner: React.FC<Props> = ({ eventConfig, onBuy }) => {
  const [deadline, setDeadline] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    getMyPurchaseDeadline(eventConfig.id).then(setDeadline);
  }, [eventConfig.id]);

  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);

  const deadlineMs = deadline ? new Date(deadline).getTime() : null;
  const remaining = deadlineMs != null ? deadlineMs - now : null;
  const expired = remaining != null && remaining <= 0;

  let deadlineLabel = '';
  if (deadline) {
    try {
      const d = new Date(deadline);
      const tz = eventConfig.timezone;
      const date = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(d);
      const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).format(d);
      deadlineLabel = `${date}, ${time}`;
    } catch {
      deadlineLabel = new Date(deadline).toLocaleString('es-ES');
    }
  }

  const individualPrices = eventConfig.ticketTiers
    .filter(t => !t.isGroupTier && t.price > 0)
    .map(t => t.price);
  const lowestPrice = individualPrices.length ? Math.min(...individualPrices) : null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const activePresale = eventConfig.ticketTiers.find(
    t => t.phaseStartDate && t.phaseEndDate && todayStr >= t.phaseStartDate && todayStr <= t.phaseEndDate
  );

  const parts =
    remaining != null && remaining > 0
      ? [
          { v: Math.floor(remaining / 86400000), l: 'DÍAS' },
          { v: Math.floor((remaining % 86400000) / 3600000), l: 'HORAS' },
          { v: Math.floor((remaining % 3600000) / 60000), l: 'MIN' },
          { v: Math.floor((remaining % 60000) / 1000), l: 'SEG' },
        ]
      : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative mb-8 p-6 sm:p-8 rounded-2xl border border-[#722F37] bg-gradient-to-br from-[#2a0810] via-[#12030a] to-black shadow-[0_0_45px_rgba(114,47,55,0.45)] overflow-hidden"
    >
      <motion.div
        animate={{ opacity: [0.15, 0.35, 0.15] }}
        transition={{ duration: 2.4, repeat: Infinity }}
        className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-red-600/20 blur-3xl pointer-events-none"
      />

      <div className="relative flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-10">
        <div className="flex-1">
          <div className="flex items-center gap-2 text-[11px] font-mono-code tracking-[0.25em] text-red-400 mb-2">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            ACCESO APROBADO · ENTRADA PENDIENTE
          </div>
          <h2 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100 leading-tight">
            Tu aprobación <span className="text-red-400">NO</span> es tu entrada.
          </h2>
          <p className="text-sm text-slate-300 mt-2">
            Sin entrada comprada, no cruzas la puerta el día del evento.
          </p>

          <div className="mt-4 space-y-1.5 text-sm text-slate-300">
            {lowestPrice != null && (
              <p>
                🎟️ Entradas desde{' '}
                <strong className="text-slate-100">{formatMoney(lowestPrice, eventConfig.currency)}</strong>
              </p>
            )}
            {activePresale?.phaseEndDate && (
              <p className="flex items-start gap-1.5">
                <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Precio de {activePresale.phaseLabel || 'preventa'} congelado solo hasta el{' '}
                  <strong className="text-amber-200">{formatPhaseDate(activePresale.phaseEndDate)}</strong>. Después
                  sube.
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="lg:w-[360px] shrink-0">
          {parts && (
            <>
              <p className="text-[10px] font-mono-code tracking-[0.3em] text-slate-400 mb-2">TU CUPO VENCE EN</p>
              <div className="grid grid-cols-4 gap-2">
                {parts.map(p => (
                  <div key={p.l} className="rounded-lg border border-red-900/60 bg-black/60 py-2.5 text-center">
                    <span className="block font-mono-code text-2xl sm:text-3xl font-bold text-slate-100 tabular-nums">
                      {pad(p.v)}
                    </span>
                    <span className="block text-[9px] font-mono-code tracking-[0.2em] text-slate-500">{p.l}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                Vence el <strong className="text-slate-200">{deadlineLabel}</strong>. Si no compras a tiempo, pierdes tu
                aprobación y tu cupo pasa a otra persona.
              </p>
            </>
          )}

          {expired ? (
            <div className="p-4 rounded-xl border border-red-800 bg-red-950/40 text-sm text-red-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Tu plazo para comprar venció. Si todavía quieres entrar, escríbenos al WhatsApp +593 99 737 8787 o por
                  Instagram @events.403.
                </span>
              </div>
              <a
                href={`https://wa.me/593997378787?text=${encodeURIComponent(
                  `Hola, mi plazo para comprar en 403${eventConfig.city ? ' ' + eventConfig.city : ''} venció y todavía quiero entrar.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => sound.playClick()}
                className="mt-4 w-full min-h-[48px] px-6 py-3.5 rounded-md bg-[#722F37] hover:bg-[#8a3942] border border-red-400/40 text-white font-marcellus text-xs sm:text-sm font-bold tracking-[0.25em] uppercase flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(225,29,72,0.35)] transition-all"
              >
                <MessageCircle className="w-4 h-4" />
                Escribir por WhatsApp
              </a>
            </div>
          ) : (
            <button
              onClick={() => {
                sound.playClick();
                onBuy();
              }}
              className="mt-4 w-full min-h-[48px] px-6 py-3.5 rounded-md bg-[#722F37] hover:bg-[#8a3942] border border-red-400/40 text-white font-marcellus text-xs sm:text-sm font-bold tracking-[0.25em] uppercase flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(225,29,72,0.35)] transition-all cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              Comprar mi entrada ahora
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};
