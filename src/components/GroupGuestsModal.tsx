import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Users, Instagram, Check, AlertCircle, QrCode } from 'lucide-react';
import { PurchasedTicket } from '../types';
import { updateGroupGuest } from '../utils/api';
import { sound } from '../utils/soundEngine';

// "Personas del palco": el titular llena el nombre y el Instagram de cada
// persona de su Palco / grupo. Cada entrada tiene su propio QR con ese
// nombre. El servidor valida todo (dueño, hasta 3 días antes, 1 cambio de nombre).

interface GroupGuestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tickets: PurchasedTicket[];
  /** false cuando ya faltan menos de 3 días para el evento. */
  editable: boolean;
  onSaved: (ticketId: string, name: string, instagram: string, holderNameChanges: number) => void;
  onOpenPass?: (ticket: PurchasedTicket) => void;
}

const PLACEHOLDER = /^Acompañante \d+ de /;

// Nombre que sale en el QR del titular (si lo cambió, el nuevo; si no, el del comprador).
const primaryName = (t: PurchasedTicket) => t.groupHolderName || t.buyerName;

export const isPlaceholderHolder = (t: PurchasedTicket) =>
  !t.groupHolderName || (PLACEHOLDER.test(t.groupHolderName) && (t.holderNameChanges ?? 0) === 0);

type RowState = { name: string; ig: string; busy: boolean; msg: { ok: boolean; text: string } | null };

export const GroupGuestsModal: React.FC<GroupGuestsModalProps> = ({
  isOpen,
  onClose,
  tickets,
  editable,
  onSaved,
  onOpenPass,
}) => {
  const [rows, setRows] = useState<Record<string, RowState>>({});

  const primary = tickets.find(t => t.isGroupPrimary) ?? tickets[0];
  const guests = tickets.filter(t => t.id !== primary?.id);

  useEffect(() => {
    if (!isOpen) return;
    const next: Record<string, RowState> = {};
    if (primary) {
      next[primary.id] = { name: primaryName(primary), ig: '', busy: false, msg: null };
    }
    for (const t of guests) {
      next[t.id] = {
        name: isPlaceholderHolder(t) ? '' : t.groupHolderName || '',
        ig: t.companion?.instagram || '',
        busy: false,
        msg: null,
      };
    }
    setRows(next);
    // Solo al abrir: no pisar lo que la persona está escribiendo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen || !primary) return null;

  const filled = guests.filter(t => !isPlaceholderHolder(t)).length;

  const patch = (id: string, p: Partial<RowState>) => setRows(prev => ({ ...prev, [id]: { ...prev[id], ...p } }));

  const save = async (t: PurchasedTicket) => {
    const row = rows[t.id];
    if (!row) return;
    const name = row.name.trim().replace(/\s+/g, ' ');
    if (name.split(' ').length < 2) {
      patch(t.id, { msg: { ok: false, text: 'Escribe nombre y apellido.' } });
      return;
    }
    const isPrimary = t.id === primary?.id;
    const current = isPrimary ? primaryName(t) : t.groupHolderName || '';
    const placeholder = !isPrimary && isPlaceholderHolder(t);
    const nameChanges = !placeholder && name.toLowerCase() !== current.toLowerCase();
    if (isPrimary && !nameChanges) {
      patch(t.id, { msg: { ok: true, text: 'Sin cambios' } });
      return;
    }
    if (
      nameChanges &&
      !window.confirm(
        `¿Cambiar "${current}" por "${name}"?\n\nEl nombre solo se puede cambiar UNA vez. En la puerta se pedirá el documento de esta persona.` +
          (isPrimary ? '\n\nTu cuenta y tu compra siguen a tu nombre: solo cambia el nombre de esta entrada.' : '')
      )
    )
      return;
    sound.playClick();
    patch(t.id, { busy: true, msg: null });
    const res = await updateGroupGuest(t.id, name, row.ig);
    if (!res.name) {
      sound.playGlitch();
      patch(t.id, { busy: false, msg: { ok: false, text: res.error || 'No se pudo guardar.' } });
      return;
    }
    sound.playSuccess();
    patch(t.id, { busy: false, name: res.name, ig: res.instagram || '', msg: { ok: true, text: 'Guardado' } });
    onSaved(t.id, res.name, res.instagram || '', res.holderNameChanges ?? 0);
  };

  const handleClose = () => {
    sound.playModalClose();
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="relative w-full max-w-lg bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-700/80 rounded-2xl shadow-[0_0_60px_rgba(160,141,111,0.3)] max-h-[90vh] flex flex-col overflow-hidden"
        >
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 z-20 p-2 rounded-full text-slate-300 hover:text-white bg-black/60 border border-slate-700/70 transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="overflow-y-auto p-5 sm:p-7">
            <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 tracking-widest uppercase mb-1">
              <Users className="w-4 h-4" />
              Personas del grupo
            </div>
            <h3 className="font-marcellus text-xl font-bold text-slate-100 mb-1 pr-8">{primary.tierName}</h3>
            <p className="text-xs text-slate-400 mb-1">
              Escribe el nombre (como en su documento) y el Instagram de cada persona. Cada una tiene su propio QR.
            </p>
            <p className="text-[11px] font-mono-code text-[#d8c7a3] mb-5">
              {filled} de {guests.length} personas listas
            </p>

            {(() => {
              const row = rows[primary.id];
              if (!row) return null;
              const nameLocked = (primary.holderNameChanges ?? 0) >= 1;
              const used = !!primary.checkedInAt || primary.status === 'used';
              const canEdit = editable && !used && (primary.status === 'valid' || primary.status === 'pending_verification');
              return (
                <div className="mb-3 p-3 rounded-xl bg-black/50 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-mono-code text-slate-500 uppercase tracking-widest">
                      Persona 1 · Titular
                      <span className="ml-2 text-slate-600 normal-case tracking-normal">· compró {primary.buyerName}</span>
                    </p>
                    {onOpenPass && primary.status === 'valid' && (
                      <button
                        type="button"
                        onClick={() => onOpenPass(primary)}
                        className="flex items-center gap-1 text-[10px] font-mono-code text-slate-400 hover:text-slate-100"
                        aria-label="Ver QR del titular"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Ver QR
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={row.name}
                    onChange={e => patch(primary.id, { name: e.target.value, msg: null })}
                    placeholder="Nombre y apellido"
                    maxLength={80}
                    disabled={!canEdit || nameLocked || row.busy}
                    className="w-full px-3 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-sm text-slate-100 placeholder-slate-600 outline-none disabled:opacity-50"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`flex items-center gap-1 text-[11px] ${
                        row.msg ? (row.msg.ok ? 'text-green-300' : 'text-red-300') : 'text-slate-500'
                      }`}
                    >
                      {row.msg ? (
                        <>
                          {row.msg.ok ? <Check className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                          {row.msg.text}
                        </>
                      ) : used ? (
                        'Ya ingresó al evento'
                      ) : nameLocked ? (
                        'Nombre ya cambiado'
                      ) : !editable ? (
                        'Los cambios cerraron 3 días antes del evento'
                      ) : (
                        '¿Esta entrada es para otra persona? Cambia el nombre (1 vez)'
                      )}
                    </span>
                    {canEdit && !nameLocked && (
                      <button
                        type="button"
                        onClick={() => save(primary)}
                        disabled={row.busy || !row.name.trim()}
                        className="shrink-0 px-4 py-2 rounded-lg bg-[#722F37]/40 hover:bg-[#722F37]/70 border border-[#a08d6f]/60 text-[#f3e7cf] font-marcellus text-[11px] font-bold uppercase tracking-widest disabled:opacity-40 transition-all"
                      >
                        {row.busy ? 'Guardando…' : 'Guardar'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-3">
              {guests.map((t, i) => {
                const row = rows[t.id];
                if (!row) return null;
                const placeholder = isPlaceholderHolder(t);
                const nameLocked = !placeholder && (t.holderNameChanges ?? 0) >= 1;
                const used = !!t.checkedInAt || t.status === 'used';
                const canEdit = editable && !used && (t.status === 'valid' || t.status === 'pending_verification');
                return (
                  <div key={t.id} className="p-3 rounded-xl bg-black/50 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-mono-code text-slate-500 uppercase tracking-widest">
                        Persona {i + 2}
                        {placeholder ? (
                          <span className="ml-2 text-amber-300 normal-case tracking-normal">· sin llenar</span>
                        ) : (
                          <span className="ml-2 text-green-300 normal-case tracking-normal">· lista</span>
                        )}
                      </p>
                      {onOpenPass && t.status === 'valid' && (
                        <button
                          type="button"
                          onClick={() => onOpenPass(t)}
                          className="flex items-center gap-1 text-[10px] font-mono-code text-slate-400 hover:text-slate-100"
                        >
                          <QrCode className="w-3.5 h-3.5" /> Ver QR
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={row.name}
                        onChange={e => patch(t.id, { name: e.target.value, msg: null })}
                        placeholder="Nombre y apellido"
                        maxLength={80}
                        disabled={!canEdit || nameLocked || row.busy}
                        className="w-full px-3 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-sm text-slate-100 placeholder-slate-600 outline-none disabled:opacity-50"
                      />
                      <div className="relative">
                        <Instagram className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
                        <input
                          type="text"
                          value={row.ig}
                          onChange={e => patch(t.id, { ig: e.target.value.replace(/\s/g, ''), msg: null })}
                          placeholder="@instagram"
                          maxLength={60}
                          autoCapitalize="none"
                          autoCorrect="off"
                          disabled={!canEdit || row.busy}
                          className="w-full pl-8 pr-3 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-sm text-slate-100 placeholder-slate-600 outline-none disabled:opacity-50"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex items-center gap-1 text-[11px] ${
                          row.msg ? (row.msg.ok ? 'text-green-300' : 'text-red-300') : 'text-slate-500'
                        }`}
                      >
                        {row.msg ? (
                          <>
                            {row.msg.ok ? <Check className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                            {row.msg.text}
                          </>
                        ) : used ? (
                          'Ya ingresó al evento'
                        ) : nameLocked ? (
                          'Nombre ya cambiado · solo puedes editar el Instagram'
                        ) : !editable ? (
                          'Los cambios cerraron 3 días antes del evento'
                        ) : placeholder ? (
                          ''
                        ) : (
                          'Puedes cambiar el nombre 1 vez'
                        )}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => save(t)}
                          disabled={row.busy || !row.name.trim()}
                          className="shrink-0 px-4 py-2 rounded-lg bg-[#722F37]/40 hover:bg-[#722F37]/70 border border-[#a08d6f]/60 text-[#f3e7cf] font-marcellus text-[11px] font-bold uppercase tracking-widest disabled:opacity-40 transition-all"
                        >
                          {row.busy ? 'Guardando…' : 'Guardar'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
