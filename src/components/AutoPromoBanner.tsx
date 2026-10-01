import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Zap } from 'lucide-react';
import { getAutoPromos, AutoPromo } from '../utils/api';
import { EventConfig } from '../types';
import { formatMoney } from '../utils/money';
import { sound } from '../utils/soundEngine';

interface AutoPromoBannerProps {
  eventConfig: EventConfig;
  /** Abrir la compra con esa localidad y cantidad. */
  onBuy: (tierId: string, quantity: 1 | 2 | 3) => void;
}

const formatEnd = (iso: string) =>
  new Date(iso).toLocaleString('es-EC', { timeZone: 'America/Guayaquil', weekday: 'long', day: 'numeric', month: 'long' });

// Aviso de las promociones automáticas activadas en King (ej. 2×1 en Nobleza).
export const AutoPromoBanner: React.FC<AutoPromoBannerProps> = ({ eventConfig, onBuy }) => {
  const [promos, setPromos] = useState<AutoPromo[]>([]);

  useEffect(() => {
    if (!eventConfig.id) return;
    let alive = true;
    getAutoPromos(eventConfig.id).then(list => {
      if (alive) setPromos(list.filter(p => p.availableForMe));
    });
    return () => {
      alive = false;
    };
  }, [eventConfig.id]);

  const tiers = eventConfig.ticketTiers.filter(t => !t.isGroupTier);
  const items = promos
    .map(p => {
      const tier = p.tierIds.length ? tiers.find(t => p.tierIds.includes(t.id)) : tiers[0];
      return tier ? { p, tier } : null;
    })
    .filter(Boolean) as { p: AutoPromo; tier: (typeof tiers)[number] }[];

  if (items.length === 0) return null;

  return (
    <div className="space-y-3">
      {items.map(({ p, tier }) => {
        const is2x1 = p.kind === 'two_for_one';
        const title = is2x1
          ? `2×1 en ${tier.name}`
          : p.kind === 'percent'
            ? `${p.value}% menos${p.tierIds.length ? ` en ${tier.name}` : ''}`
            : `${formatMoney(p.value, eventConfig.currency)} menos${p.tierIds.length ? ` en ${tier.name}` : ''}`;
        return (
          <motion.div
            key={p.code}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden p-5 sm:p-6 rounded-2xl border border-gold/60 bg-gradient-to-r from-[#2a0c10] via-[#140407] to-black shadow-[0_0_40px_rgba(212,175,55,0.15)]"
          >
            <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-gold/10 blur-3xl pointer-events-none" />
            <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1">
                <p className="flex items-center gap-2 text-[10px] font-marcellus tracking-[0.3em] uppercase text-gold">
                  <Zap className="w-3.5 h-3.5" /> Solo por tiempo limitado
                </p>
                <h3 className="font-marcellus text-2xl sm:text-3xl text-cream mt-1">{title}</h3>
                <p className="text-xs text-slate-300 mt-1">
                  {is2x1
                    ? `Pagas 1 entrada ${tier.name} (${formatMoney(tier.price, eventConfig.currency)}) y entran 2.`
                    : 'El descuento se aplica solo al pagar, sin códigos.'}
                  {p.expiresAt ? ` Hasta el ${formatEnd(p.expiresAt)}.` : ''}
                </p>
              </div>
              <button
                onClick={() => {
                  sound.playClick();
                  onBuy(tier.id, is2x1 ? 2 : 1);
                }}
                className="shrink-0 px-6 py-3 rounded-xl bg-wine hover:bg-wine-bright border border-gold/50 text-cream font-marcellus text-xs tracking-[0.25em] uppercase transition-all"
              >
                {is2x1 ? 'Quiero el 2×1' : 'Comprar ahora'}
              </button>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
};
