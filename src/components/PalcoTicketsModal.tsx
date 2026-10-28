import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Crown, QrCode, ShieldCheck, Clock } from 'lucide-react';
import { PurchasedTicket } from '../types';
import { sound } from '../utils/soundEngine';

interface PalcoTicketsModalProps {
  isOpen: boolean;
  onClose: () => void;
  tickets: PurchasedTicket[];
  onOpenPass: (ticket: PurchasedTicket) => void;
  /** Acciones por persona (opcionales): cambiar acompañante y mejorar localidad. */
  canRename?: (ticket: PurchasedTicket) => boolean;
  canUpgrade?: (ticket: PurchasedTicket) => boolean;
  /** Nombre de la localidad de una mejora en revisión para esa entrada. */
  pendingUpgradeFor?: (ticketId: string) => string | undefined;
  onRename?: (ticket: PurchasedTicket) => void;
  onUpgrade?: (ticket: PurchasedTicket) => void;
}

// Pantalla que se abre desde la tarjeta "Ver mis entradas de Palco" en el
// panel del invitado: muestra el nombre de cada persona del grupo y,
// tocando la suya, abre su pase/QR individual (reutiliza DigitalPassModal,
// que el padre ya controla con handleOpenPassModal).
export const PalcoTicketsModal: React.FC<PalcoTicketsModalProps> = ({
  isOpen,
  onClose,
  tickets,
  onOpenPass,
  canRename,
  canUpgrade,
  pendingUpgradeFor,
  onRename,
  onUpgrade,
}) => {
  if (!isOpen || tickets.length === 0) return null;

  const primary = tickets.find(t => t.isGroupPrimary) ?? tickets[0];
  const others = tickets.filter(t => t.id !== primary.id);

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
          exit={{ opacity: 0, scale: 0.94, y: 20 }}
          className="relative w-full max-w-md bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-700/80 rounded-2xl shadow-[0_0_60px_rgba(160,141,111,0.3)] max-h-[88vh] flex flex-col overflow-hidden"
        >
          <button
            onClick={handleClose}
            onMouseEnter={() => sound.playHover()}
            className="absolute top-4 right-4 z-20 p-2 rounded-full text-slate-300 hover:text-white bg-black/60 border border-slate-700/70 hover:border-slate-500 backdrop-blur-sm transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="overflow-y-auto p-6 sm:p-7">
            <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 tracking-widest uppercase mb-1">
              <Crown className="w-4 h-4 text-red-400" />
              Entradas del grupo
            </div>
            <h3 className="font-marcellus text-xl font-bold text-slate-100 mb-1">{primary.tierName}</h3>
            <p className="text-xs text-slate-400 mb-5">
              {tickets.length} {tickets.length === 1 ? 'persona' : 'personas'} — toca a cada quien para ver su entrada y su QR individual.
            </p>

            <div className="space-y-2.5">
              {[primary, ...others].map((ticket, idx) => {
                const holderName = ticket.groupHolderName || ticket.buyerName;
                const isPending = ticket.status === 'pending_verification';
                const isUsable = ticket.status === 'valid' || ticket.status === 'used';
                const showRename = !!onRename && !!canRename?.(ticket);
                const pendingUpgradeName = pendingUpgradeFor?.(ticket.id);
                const showUpgrade = !!onUpgrade && (!!pendingUpgradeName || !!canUpgrade?.(ticket));
                return (
                  <div key={ticket.id} className="rounded-xl bg-black/50 border border-slate-800 hover:border-slate-500 transition-all">
                  <button
                    type="button"
                    onClick={() => {
                      // Solo entradas aprobadas abren su QR (en verificación todavía no).
                      if (!isUsable) return;
                      sound.playClick();
                      onOpenPass(ticket);
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3.5 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-black border border-slate-700 shrink-0">
                        <QrCode className="w-5 h-5 text-slate-300" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-100 truncate">
                          {holderName}
                          {idx === 0 && <span className="ml-1.5 text-[10px] text-amber-300 font-mono-code">(Titular)</span>}
                        </p>
                        <p className="text-[10px] font-code text-slate-500">Pase ID: {ticket.id}</p>
                      </div>
                    </div>
                    {isPending ? (
                      <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950 border border-amber-700/60 text-amber-300 text-[10px] font-mono-code font-bold">
                        <Clock className="w-3 h-3" />
                        EN VERIFICACIÓN
                      </span>
                    ) : isUsable ? (
                      <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-green-950 border border-green-700/60 text-green-300 text-[10px] font-mono-code font-bold">
                        <ShieldCheck className="w-3 h-3" />
                        {ticket.status === 'used' ? 'USADO' : 'ACTIVO'}
                      </span>
                    ) : (
                      <span className="shrink-0 px-2 py-0.5 rounded bg-red-950 border border-red-700/60 text-red-300 text-[10px] font-mono-code font-bold">
                        {ticket.status === 'rejected' ? 'RECHAZADO' : 'NO VÁLIDO'}
                      </span>
                    )}
                  </button>
                  {(showRename || showUpgrade) && (
                    <div className="flex gap-2 px-3.5 pb-3">
                      {showUpgrade && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onUpgrade!(ticket);
                          }}
                          className={`flex-1 py-1.5 px-2 rounded-lg border text-[10px] font-marcellus font-bold tracking-wider uppercase transition-all ${
                            pendingUpgradeName
                              ? 'border-amber-600/50 bg-amber-950/30 text-amber-200'
                              : 'border-[#a08d6f]/60 text-[#d8c7a3] hover:border-[#d8c7a3]'
                          }`}
                        >
                          {pendingUpgradeName ? `Mejora a ${pendingUpgradeName} en revisión` : 'Mejorar entrada'}
                        </button>
                      )}
                      {showRename && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            onRename!(ticket);
                          }}
                          className="flex-1 py-1.5 px-2 rounded-lg border border-slate-700 text-slate-300 hover:border-slate-400 text-[10px] font-marcellus font-bold tracking-wider uppercase transition-all"
                        >
                          Cambiar nombre
                        </button>
                      )}
                    </div>
                  )}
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
