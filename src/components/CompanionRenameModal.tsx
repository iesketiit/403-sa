import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, UserCog, AlertCircle } from 'lucide-react';
import { PurchasedTicket } from '../types';
import { renameCompanionTicket } from '../utils/api';
import { sound } from '../utils/soundEngine';

interface CompanionRenameModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticket: PurchasedTicket | null;
  onRenamed: (ticketId: string, newName: string) => void;
}

// Cambiar el nombre de la entrada de un acompañante: 1 sola vez y hasta
// 48 horas antes del evento (el servidor valida todo).
export const CompanionRenameModal: React.FC<CompanionRenameModalProps> = ({ isOpen, onClose, ticket, onRenamed }) => {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName('');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen || !ticket) return null;

  const currentName = ticket.groupHolderName || ticket.buyerName;
  const isCourtesy = !!ticket.isAdminCourtesy || ticket.totalPrice === 0;

  const handleSave = async () => {
    setError('');
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.split(' ').length < 2) return setError('Escribe nombre y apellido completos.');
    if (
      !window.confirm(
        `¿Cambiar "${currentName}" por "${clean}"?\n\nSolo puedes hacerlo UNA vez por entrada. En la puerta se pedirá el documento de esta persona.`
      )
    )
      return;
    sound.playClick();
    setBusy(true);
    const res = await renameCompanionTicket(ticket.id, clean);
    setBusy(false);
    if (!res.name) {
      sound.playGlitch();
      return setError(res.error || 'No se pudo cambiar el nombre.');
    }
    sound.playSuccess();
    onRenamed(ticket.id, res.name);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="relative w-full max-w-sm bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-700/80 rounded-2xl p-6 shadow-[0_0_60px_rgba(160,141,111,0.3)]"
        >
          <button
            onClick={() => {
              sound.playModalClose();
              onClose();
            }}
            className="absolute top-4 right-4 p-2 rounded-full text-slate-300 hover:text-white bg-black/60 border border-slate-700/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 tracking-widest uppercase mb-1">
            <UserCog className="w-4 h-4" />
            {isCourtesy ? 'Nombre del pase' : 'Cambiar acompañante'}
          </div>
          <p className="text-xs text-slate-400 mb-4 pr-8">
            Entrada de <strong className="text-slate-200">{currentName}</strong>. Puedes cambiar el nombre una sola vez, hasta
            48 horas antes del evento. El QR sigue siendo el mismo.
            {isCourtesy && ' Puedes poner tu nombre o el de la persona que irá contigo.'}
          </p>

          <label className="block text-[11px] font-mono-code text-slate-400 mb-1">
            {isCourtesy ? 'Nombre y apellido de quien usará el pase' : 'Nombre y apellido de la nueva persona'}
          </label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Como aparece en su documento"
            maxLength={80}
            className="w-full px-3 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-sm text-slate-100 outline-none"
          />

          {error && (
            <p className="mt-3 flex items-start gap-1.5 text-[11px] text-red-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={busy || !name.trim()}
            className="mt-4 w-full py-3 bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-extrabold uppercase tracking-widest rounded-xl transition-all disabled:opacity-50"
          >
            {busy ? 'Guardando...' : 'Cambiar nombre'}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
