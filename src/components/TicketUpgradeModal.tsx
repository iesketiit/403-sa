import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Crown, ArrowUpRight, Landmark, Copy, Hash, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { BankAccount, EventConfig, PurchasedTicket, TicketUpgrade, TierAvailability, UserAccount } from '../types';
import { getTierAvailability, requestTicketUpgrade, cancelTicketUpgrade } from '../utils/api';
import { formatMoney } from '../utils/money';
import { sound } from '../utils/soundEngine';
import { TransferReceiptUploader } from './TransferReceiptUploader';
import { DlocalGoWidget, DocumentType } from './DlocalGoWidget';

const DOCUMENT_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: 'CI', label: 'Cédula' },
  { value: 'PASSPORT', label: 'Pasaporte' },
  { value: 'RUC', label: 'RUC' },
  { value: 'OTRO', label: 'Otro' },
];

interface TicketUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: PurchasedTicket | null;
  eventConfig: EventConfig;
  bankAccounts: BankAccount[];
  currentUser: UserAccount;
  /** Mejora ya en curso para esta entrada (transferencia en revisión). */
  pendingUpgrade?: TicketUpgrade;
  /** Se creó, cambió o canceló una solicitud de mejora. */
  onUpgradeChanged: (upgrade: TicketUpgrade | null, ticketId: string) => void;
  /** La mejora quedó aplicada (pago con tarjeta aprobado). */
  onUpgraded: (ticketId: string, toTier: string, toTierName: string) => void;
}

// Mejorar la entrada a una localidad superior pagando SOLO la diferencia
// (precios actuales de cada localidad). Transferencia: queda en revisión
// en King. Tarjeta: se aprueba sola con dLocal Go.
export const TicketUpgradeModal: React.FC<TicketUpgradeModalProps> = ({
  isOpen,
  onClose,
  ticket,
  eventConfig,
  bankAccounts,
  currentUser,
  pendingUpgrade,
  onUpgradeChanged,
  onUpgraded,
}) => {
  const tiers = eventConfig.ticketTiers;
  const currency = eventConfig.currency || 'USD';
  // La entrada actual puede ser de una localidad exclusiva.
  const fromTier = [...tiers, ...(eventConfig.exclusiveTiers ?? [])].find(t => t.id === ticket?.ticketTier);
  const fromPrice = fromTier?.price ?? 0;

  const options = useMemo(
    () => tiers.filter(t => !t.isGroupTier && t.price > fromPrice && t.id !== ticket?.ticketTier),
    [tiers, fromPrice, ticket?.ticketTier]
  );

  const [toTier, setToTier] = useState<string>('');
  const [availability, setAvailability] = useState<Record<string, TierAvailability | null>>({});
  const [method, setMethod] = useState<'transfer' | 'card'>('transfer');
  const [bankAccountId, setBankAccountId] = useState<string>('');
  const [transferBank, setTransferBank] = useState<'' | 'pichincha' | 'otro'>('');
  const [docType, setDocType] = useState<DocumentType>('CI');
  const [docNumber, setDocNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [upgrade, setUpgrade] = useState<TicketUpgrade | null>(pendingUpgrade ?? null);
  const [approved, setApproved] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setUpgrade(pendingUpgrade ?? null);
    setApproved(false);
    setError('');
    setToTier(prev => prev || options[0]?.id || '');
    setBankAccountId(prev => prev || bankAccounts[0]?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pendingUpgrade?.id]);

  useEffect(() => {
    if (!isOpen || !eventConfig.id) return;
    let cancelled = false;
    options
      .filter(t => t.capacity && t.capacity > 0)
      .forEach(t => {
        getTierAvailability(eventConfig.id, t.id).then(av => {
          if (!cancelled) setAvailability(prev => ({ ...prev, [t.id]: av }));
        });
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, eventConfig.id, options]);

  if (!isOpen || !ticket) return null;

  const target = tiers.find(t => t.id === toTier);
  const diff = target ? Math.max(0, target.price - fromPrice) : 0;
  const cardFee = method === 'card' ? Math.round(diff * (eventConfig.cardFeePercent || 0)) / 100 : 0;
  const total = diff + cardFee;
  const targetSoldOut = (id: string) => {
    const av = availability[id];
    return !!av && av.available !== null && av.available < 1;
  };
  const selectedAccount = bankAccounts.find(a => a.id === (upgrade?.bankAccountId ?? bankAccountId));
  const holderName = ticket.groupHolderName || ticket.buyerName;
  const [firstName, ...rest] = currentUser.fullName.trim().split(/\s+/);

  const copy = (text: string, key: string) => {
    sound.playClick();
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const handleClose = () => {
    sound.playModalClose();
    onClose();
  };

  const handleRequest = async () => {
    setError('');
    if (!target) return setError('Elige a qué localidad quieres pasar.');
    if (targetSoldOut(target.id)) return setError('Esa localidad está agotada.');
    if (method === 'transfer') {
      if (!bankAccountId) return setError('Elige la cuenta a la que vas a transferir.');
      if (!transferBank) return setError('Elige desde qué banco transfieres.');
    } else if (!docNumber.trim()) {
      return setError('Ingresa el documento del titular de la tarjeta.');
    }
    sound.playClick();
    setBusy(true);
    const res = await requestTicketUpgrade({
      ticketId: ticket.id,
      toTier: target.id,
      method,
      bankAccountId: method === 'transfer' ? bankAccountId : undefined,
      transferBank: method === 'transfer' && transferBank ? transferBank : undefined,
    });
    setBusy(false);
    if (!res.data) {
      sound.playGlitch();
      return setError(res.error || 'No se pudo solicitar la mejora.');
    }
    setUpgrade(res.data);
    if (res.data.method === 'transfer') onUpgradeChanged(res.data, ticket.id);
  };

  const handleCancel = async () => {
    if (!upgrade) return;
    if (!window.confirm('¿Cancelar esta solicitud de mejora?')) return;
    setBusy(true);
    await cancelTicketUpgrade(upgrade.id);
    setBusy(false);
    setUpgrade(null);
    onUpgradeChanged(null, ticket.id);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="relative w-full max-w-lg bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-700/80 rounded-2xl shadow-[0_0_60px_rgba(160,141,111,0.3)] max-h-[92vh] flex flex-col overflow-hidden"
        >
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 z-20 p-2 rounded-full text-slate-300 hover:text-white bg-black/60 border border-slate-700/70 hover:border-slate-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="overflow-y-auto p-5 sm:p-7 space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 tracking-widest uppercase mb-1">
                <Crown className="w-4 h-4" />
                Mejorar entrada
              </div>
              <h3 className="font-marcellus text-xl font-bold text-slate-100 pr-8">{holderName}</h3>
              <p className="text-xs text-slate-400 mt-1">
                Hoy: <strong className="text-slate-200">{ticket.tierName}</strong>. Pagas solo la diferencia y tu QR sigue siendo el mismo.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-950/80 border border-red-500/50 flex items-center gap-2 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                {error}
              </div>
            )}

            {approved ? (
              <div className="p-5 rounded-xl bg-green-950/30 border border-green-700/40 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-green-400 mx-auto" />
                <p className="font-marcellus text-lg text-slate-100">¡Listo! Ya eres {upgrade?.toTierName}.</p>
                <p className="text-xs text-slate-400">Tu entrada y tu QR ya muestran la nueva localidad.</p>
              </div>
            ) : upgrade && upgrade.method === 'transfer' ? (
              /* Transferencia en curso: datos, referencia y comprobante */
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-black/50 border border-slate-800 text-xs space-y-1.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-marcellus font-bold text-slate-300 mb-1">
                    <Landmark className="w-3.5 h-3.5 text-red-400" />
                    Transfiere la diferencia
                  </p>
                  <p className="text-slate-300">
                    Mejora: <strong className="text-white">{upgrade.fromTierName} → {upgrade.toTierName}</strong>
                  </p>
                  {selectedAccount && (
                    <>
                      <p className="text-slate-300">Banco: <strong className="text-white">{selectedAccount.bankName}</strong></p>
                      {selectedAccount.accountHolder && (
                        <p className="text-slate-300">Titular: <strong className="text-white">{selectedAccount.accountHolder}</strong></p>
                      )}
                      <p className="text-slate-300 flex items-center gap-1.5">
                        Cuenta: <strong className="text-white font-code">{selectedAccount.accountNumber}</strong>
                        <button type="button" onClick={() => copy(selectedAccount.accountNumber, 'acc')} className="p-1 rounded border border-slate-700 text-slate-300">
                          <Copy className="w-3 h-3" />
                        </button>
                        {copied === 'acc' && <span className="text-[10px] text-green-400">Copiado</span>}
                      </p>
                      <p className="text-slate-300">Cédula: <strong className="text-white font-code">{selectedAccount.documentId}</strong></p>
                    </>
                  )}
                  <p className="text-slate-300 flex items-center gap-1.5">
                    Monto exacto: <strong className="text-white">{formatMoney(upgrade.amount, upgrade.currency)}</strong>
                    <button type="button" onClick={() => copy(upgrade.amount.toFixed(2), 'amt')} className="p-1 rounded border border-slate-700 text-slate-300">
                      <Copy className="w-3 h-3" />
                    </button>
                    {copied === 'amt' && <span className="text-[10px] text-green-400">Copiado</span>}
                  </p>
                  {upgrade.paymentReference && (
                    <p className="text-slate-300 flex items-center gap-1.5">
                      <Hash className="w-3 h-3" />
                      Descripción: <strong className="text-[#d8c7a3] font-code tracking-widest">{upgrade.paymentReference}</strong>
                    </p>
                  )}
                </div>
                <TransferReceiptUploader
                  kind="upgrade"
                  ticketId={upgrade.id}
                  receiptPath={upgrade.receiptPath}
                  onUploaded={(receiptPath, receiptUploadedAt) => {
                    const updated = { ...upgrade, receiptPath, receiptUploadedAt };
                    setUpgrade(updated);
                    onUpgradeChanged(updated, ticket.id);
                  }}
                />
                <p className="text-[10px] text-slate-500 font-mono-code text-center">
                  Sin comprobante, la solicitud vence en 48 horas. Tu entrada actual sigue válida mientras tanto.
                </p>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={busy}
                  className="w-full text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-200 disabled:opacity-50"
                >
                  Cancelar solicitud de mejora
                </button>
              </div>
            ) : upgrade && upgrade.method === 'card' ? (
              /* Tarjeta: formulario de dLocal Go */
              <div className="space-y-3">
                <p className="text-xs text-slate-300">
                  Total con tarjeta: <strong className="text-white">{formatMoney(upgrade.amount, upgrade.currency)}</strong>
                  {upgrade.cardFee > 0 && (
                    <span className="text-slate-500"> (incluye {formatMoney(upgrade.cardFee, upgrade.currency)} de IVA por tarjeta)</span>
                  )}
                </p>
                <div className="relative p-[2px] rounded-2xl bg-gradient-to-br from-red-600/60 via-red-900/40 to-red-600/60">
                  <div className="relative p-4 rounded-[15px] bg-black/90">
                    <p className="flex items-center justify-center gap-1.5 text-[10px] font-mono-code tracking-widest text-red-300 uppercase mb-3">
                      <ShieldCheck className="w-3 h-3" />
                      Cámara de Pago Protegida
                    </p>
                    <DlocalGoWidget
                      upgradeId={upgrade.id}
                      buyerEmail={currentUser.email}
                      buyerFirstName={firstName || currentUser.fullName}
                      buyerLastName={rest.join(' ') || firstName}
                      documentType={docType}
                      documentNumber={docNumber}
                      onApproved={() => {
                        sound.playSuccess();
                        setApproved(true);
                        onUpgraded(ticket.id, upgrade.toTier, upgrade.toTierName || upgrade.toTier);
                      }}
                      onRejected={reason => {
                        sound.playGlitch();
                        setError(`Tu tarjeta no fue aprobada (${reason}). El formulario ya está listo: prueba con otra tarjeta.`);
                      }}
                      onError={message => {
                        sound.playGlitch();
                        setError(message);
                      }}
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 font-mono-code text-center">
                  Procesado por dLocal Go · 403 Events nunca almacena tu número de tarjeta.
                </p>
              </div>
            ) : options.length === 0 ? (
              <p className="text-xs text-slate-400 p-4 rounded-lg bg-black/40 border border-slate-800">
                Ya tienes la localidad más alta disponible. NO TODOS ENTRAN — y tú ya estás arriba.
              </p>
            ) : (
              /* Elegir localidad y método */
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-2">
                    1. ¿A qué localidad?
                  </label>
                  <div className="space-y-2">
                    {options.map(t => {
                      const soldOut = targetSoldOut(t.id);
                      const active = toTier === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={soldOut}
                          onClick={() => {
                            sound.playClick();
                            setToTier(t.id);
                          }}
                          className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                            active ? 'border-[#a08d6f] bg-red-950/50' : 'border-slate-800 bg-black/40 hover:border-slate-600'
                          }`}
                        >
                          <span className="flex items-center gap-2 text-sm font-bold text-slate-100">
                            <ArrowUpRight className="w-4 h-4 text-[#d8c7a3]" />
                            {t.name}
                          </span>
                          <span className="text-[11px] font-mono-code text-slate-300">
                            {soldOut ? 'AGOTADO' : `+${formatMoney(t.price - fromPrice, currency)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-2">
                    2. Método de pago
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['transfer', 'card'] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setMethod(m);
                        }}
                        className={`py-3 rounded-lg border text-xs font-marcellus tracking-wide transition-all ${
                          method === m ? 'bg-red-950/60 border-red-600/60 text-red-100' : 'border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        {m === 'transfer' ? 'Transferencia' : 'Tarjeta'}
                      </button>
                    ))}
                  </div>
                </div>

                {method === 'transfer' ? (
                  <div className="space-y-3">
                    {bankAccounts.length > 1 && (
                      <label className="block text-[11px] font-mono-code text-slate-400 -mb-1.5">¿A qué cuenta de 403 transfieres?</label>
                    )}
                    {bankAccounts.length > 1 && (
                      <div className="grid grid-cols-2 gap-2">
                        {bankAccounts.map(acc => (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => setBankAccountId(acc.id)}
                            className={`py-2 px-3 rounded-lg border text-xs font-mono-code transition-all ${
                              bankAccountId === acc.id ? 'border-slate-400 bg-red-950/60 text-slate-100' : 'border-slate-800 bg-black/40 text-slate-400'
                            }`}
                          >
                            {acc.bankName}
                          </button>
                        ))}
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-mono-code text-slate-400 mb-1.5">¿Desde qué banco transfieres?</label>
                      <div className="grid grid-cols-2 gap-2">
                        {([
                          ['pichincha', 'Banco Pichincha'],
                          ['otro', 'Otro banco'],
                        ] as const).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setTransferBank(value)}
                            className={`py-2 px-3 rounded-lg border text-xs font-mono-code transition-all ${
                              transferBank === value ? 'border-slate-400 bg-red-950/60 text-slate-100' : 'border-slate-800 bg-black/40 text-slate-400'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono-code text-slate-400 mb-1">Tipo de documento *</label>
                      <select
                        value={docType}
                        onChange={e => setDocType(e.target.value as DocumentType)}
                        className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      >
                        {DOCUMENT_TYPE_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono-code text-slate-400 mb-1">Número de documento *</label>
                      <input
                        type="text"
                        value={docNumber}
                        onChange={e => setDocNumber(e.target.value)}
                        placeholder="Del titular de la tarjeta"
                        className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-gradient-to-r from-red-950/80 to-black border border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] text-slate-400 font-mono-code block">DIFERENCIA A PAGAR</span>
                    <span className="font-marcellus text-2xl font-black text-slate-100">{formatMoney(total, currency)}</span>
                    {cardFee > 0 && (
                      <span className="block text-[10px] text-amber-300 font-mono-code">
                        Incluye {formatMoney(cardFee, currency)} de IVA por tarjeta
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRequest}
                    disabled={busy || !target}
                    className="px-5 py-3 bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-extrabold uppercase tracking-widest rounded-xl transition-all disabled:opacity-50"
                  >
                    {busy ? 'Un momento...' : method === 'card' ? 'Continuar al pago' : 'Solicitar mejora'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
