import React, { useState } from 'react';
import { Gift, Coins, Ticket } from 'lucide-react';
import { checkPromoCode, redeemPromoSaldo, PromoCheck } from '../utils/api';
import { formatMoney } from '../utils/money';
import { sound } from '../utils/soundEngine';

interface PrizeCodeBoxProps {
  eventId: string;
  currency: string;
  /** Se canjeó Saldo 403: refrescar la cuenta. */
  onSaldoRedeemed: () => void;
  /** Código de compra (2×1, descuento): abrir la compra con el código puesto. */
  onUseInPurchase: (code: string) => void;
}

const describe = (p: PromoCheck, currency: string) =>
  p.kind === 'two_for_one'
    ? '2×1: compras 1 entrada y recibes 2 de la misma localidad.'
    : p.kind === 'fixed'
      ? `${formatMoney(p.value ?? 0, currency)} de descuento en tu compra.`
      : p.kind === 'percent'
        ? `${p.value}% de descuento en tu compra.`
        : `${formatMoney(p.value ?? 0, currency)} para tu Saldo 403.`;

// "¿Tienes un código de premio?" en la cuenta del invitado.
export const PrizeCodeBox: React.FC<PrizeCodeBoxProps> = ({ eventId, currency, onSaldoRedeemed, onUseInPurchase }) => {
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<PromoCheck | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const check = async () => {
    if (!code.trim()) return;
    sound.playClick();
    setChecking(true);
    setMsg(null);
    setFound(null);
    const p = await checkPromoCode(code, eventId);
    setChecking(false);
    if (!p.valid) {
      setMsg({ ok: false, text: p.message || 'Código no reconocido o expirado.' });
      sound.playGlitch();
      return;
    }
    setFound(p);
  };

  const redeem = async () => {
    if (!found?.code) return;
    setChecking(true);
    const res = await redeemPromoSaldo(found.code);
    setChecking(false);
    if (res.error) {
      setMsg({ ok: false, text: res.error });
      sound.playGlitch();
      return;
    }
    sound.playSuccess();
    setMsg({ ok: true, text: `Listo: +${formatMoney(res.added ?? 0, currency)} en tu Saldo 403. Úsalo al comprar tu entrada.` });
    setFound(null);
    setCode('');
    onSaldoRedeemed();
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl border border-slate-800 bg-gradient-to-r from-[#140407] to-black">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2 sm:w-56 shrink-0">
          <Gift className="w-5 h-5 text-gold/80" />
          <div>
            <p className="font-marcellus text-sm text-slate-100">¿Tienes un código de premio?</p>
            <p className="text-[10px] text-slate-500">2×1, descuentos o Saldo 403</p>
          </div>
        </div>
        <div className="flex gap-2 flex-1">
          <input
            value={code}
            onChange={e => {
              setCode(e.target.value.toUpperCase());
              setFound(null);
              setMsg(null);
            }}
            onKeyDown={e => e.key === 'Enter' && check()}
            placeholder="Escribe tu código"
            className="flex-1 min-w-0 px-3 py-2.5 bg-black/60 border border-slate-800 focus:border-gold/50 rounded-lg text-xs font-mono-code uppercase text-slate-100 outline-none"
          />
          <button
            onClick={check}
            disabled={checking || !code.trim()}
            className="px-4 py-2 rounded-lg bg-red-950/80 border border-slate-700 hover:border-gold/50 text-slate-200 text-xs font-marcellus tracking-wide disabled:opacity-50"
          >
            {checking && !found ? 'Verificando...' : 'Revisar'}
          </button>
        </div>
      </div>

      {found && (
        <div className="mt-4 p-3 rounded-xl border border-gold/40 bg-gold/5 flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="flex-1 text-xs text-gold-soft flex items-center gap-2">
            {found.kind === 'saldo' ? <Coins className="w-4 h-4 shrink-0" /> : <Ticket className="w-4 h-4 shrink-0" />}
            <span>
              <strong className="font-code tracking-wider">{found.code}</strong> · {describe(found, currency)}
            </span>
          </p>
          {found.kind === 'saldo' ? (
            <button
              onClick={redeem}
              disabled={checking}
              className="px-5 py-2.5 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-cream text-[11px] font-marcellus tracking-widest uppercase disabled:opacity-60"
            >
              {checking ? 'Canjeando...' : 'Canjear saldo'}
            </button>
          ) : (
            <button
              onClick={() => {
                sound.playClick();
                onUseInPurchase(found.code!);
              }}
              className="px-5 py-2.5 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-cream text-[11px] font-marcellus tracking-widest uppercase"
            >
              Comprar con este código
            </button>
          )}
        </div>
      )}

      {msg && <p className={`mt-3 text-xs ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>{msg.text}</p>}
    </div>
  );
};
