import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Ticket, 
  User, 
  Info, 
  MapPin, 
  ShieldCheck, 
  Sparkles, 
  Lock, 
  Unlock, 
  QrCode, 
  CheckCircle2, 
  Users, 
  Clock, 
  Volume2, 
  Wine, 
  Eye, 
  Radio, 
  Compass, 
  CreditCard,
  Stamp,
  Share2,
  MessageCircle,
  Landmark
} from 'lucide-react';
import { Countdown } from '../components/Countdown';
import { TicketGatewayModal } from '../components/TicketGatewayModal';
import { DigitalPassModal, PassData } from '../components/DigitalPassModal';
import { generateGoogleCalendarUrl, downloadIcsFile } from '../utils/calendar';
import { buildWhatsAppProofLink } from '../utils/whatsapp';
import { UserAccount, EventConfig, PurchasedTicket, CompanionData, ScreenView, BankAccount } from '../types';
import { getPurchasedTickets, updateProfile, changePassword, getBankAccounts } from '../utils/api';
import { formatMoney, formatPhaseDate } from '../utils/money';
import { TiltCard } from '../components/TiltCard';
import { sound } from '../utils/soundEngine';

// Registro local (por navegador) de qué pases ya mostraron la animación de
// "sello" al pasar a válidos, para no repetirla en cada recarga de página.
const STAMP_STORAGE_KEY = '403_stamped_valid_tickets';

const loadStampedTicketIds = (): Set<string> => {
  try {
    const raw = localStorage.getItem(STAMP_STORAGE_KEY);
    return raw ? new Set<string>(JSON.parse(raw)) : new Set<string>();
  } catch {
    return new Set<string>();
  }
};

const persistStampedTicketIds = (ids: Set<string>) => {
  try {
    localStorage.setItem(STAMP_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Almacenamiento no disponible (modo privado, etc.) — no es crítico,
    // simplemente se repetiría la animación en la próxima visita.
  }
};

interface GuestDashboardProps {
  currentUser: UserAccount;
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
  onUserUpdated: (user: UserAccount) => void;
  onSwitchEvent: () => void;
}

export const GuestDashboard: React.FC<GuestDashboardProps> = ({
  currentUser,
  eventConfig,
  onNavigate,
  onUserUpdated,
  onSwitchEvent,
}) => {
  // Cuentas bancarias de este evento — se cargan una vez y se usan para
  // mostrar los datos correctos de transferencia mientras una compra sigue
  // "en verificación" (antes era una sola cuenta fija para todos los
  // eventos, sin importar cuál eligió el comprador al pagar).
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);

  // Pases que ya mostraron su animación de "sello de aprobado" — se
  // guardan por navegador para que solo se vea una vez por pase.
  const [stampedTicketIds, setStampedTicketIds] = useState<Set<string>>(() => loadStampedTicketIds());
  const markTicketStamped = (id: string) => {
    setStampedTicketIds((prev: Set<string>) => {
      if (prev.has(id)) return prev;
      const next = new Set<string>(prev);
      next.add(id);
      persistStampedTicketIds(next);
      return next;
    });
  };

  useEffect(() => {
    getBankAccounts(eventConfig.id).then(setBankAccounts);
  }, [eventConfig.id]);

  const [activeTab, setActiveTab] = useState<'tickets' | 'data' | 'event'>('tickets');
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<string>(eventConfig.ticketTiers[0]?.id ?? 'VIP');
  const [selectedQty, setSelectedQty] = useState<1 | 2>(1);
  const [userTickets, setUserTickets] = useState<PurchasedTicket[]>([]);
  const [selectedPassForModal, setSelectedPassForModal] = useState<PassData | null>(null);
  const [isPassModalOpen, setIsPassModalOpen] = useState(false);

  useEffect(() => {
    getPurchasedTickets(currentUser.id).then(setUserTickets);
  }, [currentUser.id]);

  const handleOpenPassModal = (ticket: PurchasedTicket) => {
    sound.playClick();
    setSelectedPassForModal({
      id: ticket.id,
      holderName: ticket.buyerName,
      tierName: ticket.tierName,
      code: ticket.qrPayload || `403-${ticket.id}`,
      // La ciudad del PASE es la del evento donde compró esta entrada, no
      // la de su perfil (que puede ser de otra ciudad si viene de una
      // solicitud anterior, o simplemente no coincidir).
      city: eventConfig.city,
      dateIso: eventConfig.targetDate,
      companionName: ticket.companion?.fullName,
      venueName: eventConfig.locationRevealed ? eventConfig.secretVenueName : 'Ubicación Secreta — Revelación Próxima',
      icon: eventConfig.icon,
    });
    setIsPassModalOpen(true);
  };

  // User Profile & Companion Data State
  const [personalData, setPersonalData] = useState({
    fullName: currentUser.fullName,
    city: currentUser.city,
    phone: currentUser.phone,
    instagram: currentUser.instagram,
    tiktok: currentUser.tiktok || '',
  });

  const [companionData, setCompanionData] = useState<CompanionData>({
    fullName: '',
    documentId: '',
    email: '',
    phone: '',
    instagram: '',
  });

  const [dataSavedSuccess, setDataSavedSuccess] = useState(false);

  // Cambio de contraseña (la temporal que llega por correo al aprobar)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Las contraseñas no coinciden.' });
      sound.playGlitch();
      return;
    }

    setIsChangingPassword(true);
    const { success, error } = await changePassword(newPassword);
    setIsChangingPassword(false);

    if (success) {
      sound.playSuccess();
      setPasswordMsg({ type: 'success', text: 'Contraseña actualizada con éxito.' });
      setNewPassword('');
      setConfirmPassword('');
    } else {
      sound.playGlitch();
      setPasswordMsg({ type: 'error', text: error || 'No se pudo cambiar la contraseña.' });
    }
  };

  const handleSaveData = async (e: React.FormEvent) => {
    e.preventDefault();

    const updatedUser = await updateProfile(currentUser.id, {
      fullName: personalData.fullName,
      city: personalData.city,
      phone: personalData.phone,
      instagram: personalData.instagram,
      tiktok: personalData.tiktok,
    });

    if (updatedUser) {
      sound.playSuccess();
      onUserUpdated(updatedUser);
      setDataSavedSuccess(true);
      setTimeout(() => setDataSavedSuccess(false), 3000);
    } else {
      sound.playGlitch();
    }
  };

  const handleTicketPurchased = (newTicket: PurchasedTicket) => {
    setUserTickets(prev => [newTicket, ...prev]);
    if (newTicket.companion) {
      setCompanionData(newTicket.companion);
    }
  };

  // Solo cuenta compras que no fueron rechazadas (si te rechazan el pago,
  // puedes volver a intentar). IMPORTANTE: el bloqueo es a partir de la
  // Solo cuenta compras que no fueron rechazadas (si te rechazan el pago,
  // puedes volver a intentar). Se permite una PRIMERA compra libre (1 o 2
  // entradas juntas) y, si esa primera compra fue de solo 1 entrada, se
  // habilita una SEGUNDA compra — pero esa segunda siempre es "agregar a tu
  // acompañante" (forceCompanionMode en el modal: fuerza quantity=1 y pide
  // sus datos obligatoriamente). Así el requisito del acompañante nunca se
  // puede saltar, sin importar si las 2 entradas se compran juntas o en
  // dos pasos separados.
  // Un intento de pago con tarjeta que nunca se completó (sin cuenta
  // bancaria asociada, porque nunca fue una transferencia) NO debe
  // contar para el límite — de lo contrario, alguien cuyo pago con
  // tarjeta falló quedaría bloqueado para siempre sin poder reintentar.
  // Una transferencia pendiente real (con cuenta bancaria elegida) SÍ
  // cuenta, porque ahí sí hay un compromiso de pago en revisión.
  const activeTickets = userTickets.filter(
    t => t.status === 'valid' || t.status === 'used' || (t.status === 'pending_verification' && !!t.bankAccountId)
  );
  const totalTicketsBought = activeTickets.reduce((acc, t) => acc + t.quantity, 0);
  const hasReachedTicketLimit = totalTicketsBought >= 2;

  // Un intento de pago con tarjeta que nunca se completó no debe ni
  // aparecer en la lista de pases — para quien lo ve, es como si nunca
  // hubiera pasado, y puede reintentar con normalidad sin ver un
  // registro confuso de un pago que jamás se cobró.
  const visibleTickets = userTickets.filter(
    t => t.status !== 'pending_verification' || !!t.bankAccountId
  );
  const isBuyingCompanionTicket = totalTicketsBought === 1;

  const isUncensored = eventConfig.slug === 'uncensored';

  return (
    <div
      className={`relative z-10 min-h-[calc(100vh-76px)] max-w-6xl mx-auto px-4 sm:px-6 py-8 ${
        isUncensored ? 'bg-black' : ''
      }`}
      style={isUncensored ? { filter: 'hue-rotate(18deg) saturate(1.2) brightness(0.96)' } : undefined}
    >
      {isUncensored && (
        <div className="mb-4 flex items-center justify-center gap-3">
          <span className="text-[11px] font-bold tracking-[0.3em] text-[#DC3A16] uppercase">
            403 × DVOID — UNCENSORED
          </span>
          <button
            onClick={onSwitchEvent}
            className="text-[10px] tracking-[0.2em] text-slate-400 hover:text-slate-200 underline underline-offset-4 transition-colors"
          >
            Salir
          </button>
        </div>
      )}
      {/* Top Banner: Welcome to Approved Guest */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-[#200408] via-[#120204] to-black border border-slate-800 shadow-[0_0_40px_rgba(160,141,111,0.2)] mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 mb-1">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span>ACCESO AUTORIZADO // INVITADO EXCLUSIVO</span>
          </div>
          <h1 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100">
            Bienvenido, {currentUser.fullName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-mono-code">
            Credencial: <strong className="text-slate-200">{currentUser.invitationCode}</strong> · Ciudad: <strong className="text-slate-300">{currentUser.city}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-black/60 border border-slate-800 font-mono-code text-right">
            <span className="text-[10px] text-slate-400 uppercase block">ENTRADAS ADQUIRIDAS</span>
            <span className="text-lg font-bold text-slate-100">
              {totalTicketsBought} / 2 MÁXIMO
            </span>
          </div>
        </div>
      </motion.div>

      {/* 3 Main Apartados Navigation Tabs with Gold Edge */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
        {/* Tab 1: Compra tu entrada */}
        <button
          id="guest-tab-tickets-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('tickets');
          }}
          className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'tickets'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(226,232,240,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-lg border ${
              activeTab === 'tickets' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <Ticket className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono-code text-slate-400 block uppercase">APARTADO 1</span>
              <span className="font-marcellus text-sm font-bold text-slate-100 group-hover:text-white transition-colors">
                Compra tu Entrada
              </span>
            </div>
          </div>
        </button>

        {/* Tab 2: Tus datos / Acompañante */}
        <button
          id="guest-tab-data-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('data');
          }}
          className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'data'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(226,232,240,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-lg border ${
              activeTab === 'data' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <User className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono-code text-slate-400 block uppercase">APARTADO 2</span>
              <span className="font-marcellus text-sm font-bold text-slate-100 group-hover:text-white transition-colors">
                Tus Datos / Acompañante
              </span>
            </div>
          </div>
        </button>

        {/* Tab 3: Sobre el evento */}
        <button
          id="guest-tab-event-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('event');
          }}
          className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'event'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(226,232,240,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-lg border ${
              activeTab === 'event' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <Info className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono-code text-slate-400 block uppercase">APARTADO 3</span>
              <span className="font-marcellus text-sm font-bold text-slate-100 group-hover:text-white transition-colors">
                Sobre el Evento 403
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Tab Content Container */}
      <AnimatePresence mode="wait">
        {/* ========================================================================= */}
        {/* APARTADO 1: COMPRA TU ENTRADA                                             */}
        {/* ========================================================================= */}
        {activeTab === 'tickets' && (
          <motion.div
            key="tab-tickets"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4 }}
            className="space-y-8"
          >
            {/* Purchase CTA Card */}
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)]">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
                <div>
                  <span className="text-xs font-marcellus tracking-widest text-slate-400 uppercase block mb-1">
                    // PASARELA DE ADQUISICIÓN SEGURA
                  </span>
                  <h2 className="font-marcellus text-2xl font-bold text-slate-100">
                    Reserva tu Cupo en el Ritual 403
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Puedes adquirir <strong className="text-slate-100">1 entrada individual</strong>, o si más adelante quieres llevar a alguien, puedes <strong className="text-slate-100">agregar su entrada después</strong> completando sus datos.
                  </p>
                </div>

                {!hasReachedTicketLimit ? (
                  <button
                    id="guest-open-buy-ticket-btn"
                    onClick={() => {
                      sound.playClick();
                      setIsGatewayOpen(true);
                    }}
                    className="px-6 py-3 bg-[#1f0509] hover:bg-[#320810] border border-red-900/80 hover:border-slate-300 text-slate-100 hover:text-white font-marcellus text-xs font-semibold tracking-[0.25em] uppercase rounded-md flex items-center gap-2 cursor-pointer transition-all duration-300 hover:shadow-[0_0_20px_rgba(225,29,72,0.3)]"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-red-400" />
                    <span>{isBuyingCompanionTicket ? 'AGREGAR ACOMPAÑANTE' : 'COMPRAR ENTRADA'}</span>
                  </button>
                ) : (
                  <div className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 font-mono-code text-xs">
                    ✓ Ya tienes tus {totalTicketsBought} entradas
                  </div>
                )}
              </div>

              {/* Ticket Tiers Presentation */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                {eventConfig.ticketTiers.map((t, idx) => {
                  const isFeatured = idx === eventConfig.ticketTiers.length - 1 && eventConfig.ticketTiers.length > 1;
                  return (
                    <TiltCard key={t.id} maxTilt={5}>
                    <div
                      className={
                        isFeatured
                          ? 'lift-card p-5 rounded-xl bg-gradient-to-br from-[#140407] to-black border border-slate-700 shadow-[0_0_20px_rgba(225,29,72,0.2)] flex flex-col justify-between relative overflow-hidden foil-sheen foil-sheen-auto'
                          : 'lift-card p-5 rounded-xl bg-black/50 border border-slate-800 hover:border-slate-500 transition-all flex flex-col justify-between relative overflow-hidden foil-sheen'
                      }
                    >
                      <div>
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <span className="font-marcellus text-lg font-bold text-slate-100 block">{t.name}</span>
                          </div>
                          <span className={`font-mono-code text-xl font-bold ${isFeatured ? 'text-slate-100' : 'text-slate-200'}`}>
                            {formatMoney(t.price, eventConfig.currency)}
                          </span>
                        </div>
                        {t.phaseLabel && (
                          <p className="text-[10px] font-mono-code text-amber-400/80 uppercase tracking-wide mb-1.5">
                            {t.phaseLabel}
                            {t.phaseStartDate && t.phaseEndDate && (
                              <> · {formatPhaseDate(t.phaseStartDate)} al {formatPhaseDate(t.phaseEndDate)}</>
                            )}
                          </p>
                        )}
                        {t.description && (
                          <p className="text-xs text-slate-400 leading-relaxed mb-3">{t.description}</p>
                        )}
                      </div>
                      <button
                        disabled={hasReachedTicketLimit}
                        onClick={() => {
                          sound.playClick();
                          setSelectedTier(t.id);
                          setIsGatewayOpen(true);
                        }}
                        className={
                          isFeatured
                            ? 'w-full py-2.5 bg-gradient-to-r from-red-900 to-black hover:from-red-800 hover:to-slate-900 border border-slate-700 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-bold rounded-lg transition-all disabled:opacity-40'
                            : 'w-full py-2.5 bg-red-950/80 border border-slate-700 hover:border-slate-300 text-slate-200 font-marcellus text-xs font-bold rounded-lg transition-all disabled:opacity-40'
                        }
                      >
                        Seleccionar {t.name} ({formatMoney(t.price, eventConfig.currency)})
                      </button>
                    </div>
                    </TiltCard>
                  );
                })}
              </div>
            </div>

            {/* List of Purchased Tickets */}
            <div>
              <h3 className="font-marcellus text-lg font-bold text-slate-200 mb-4 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-red-400" />
                Tus Pases Emitidos ({visibleTickets.length})
              </h3>

              {visibleTickets.length === 0 ? (
                <div className="p-8 rounded-2xl bg-black/40 border border-slate-800 text-center">
                  <Ticket className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                  <h4 className="font-marcellus text-base font-bold text-slate-300">Aún no has adquirido tu entrada</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                    Haz clic en "Comprar Entrada" para procesar tu pase a través de la pasarela cifrada.
                  </p>
                  <button
                    onClick={() => {
                      sound.playClick();
                      setIsGatewayOpen(true);
                    }}
                    className="px-6 py-2.5 bg-red-950 border border-slate-700 text-slate-200 font-marcellus text-xs font-bold rounded-lg hover:border-slate-300"
                  >
                    Abrir Pasarela
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleTickets.map(ticket => (
                    <div
                      key={ticket.id}
                      className="lift-card p-5 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-700 shadow-[0_0_25px_rgba(225,29,72,0.15)] relative overflow-hidden"
                    >
                      {/* Sello animado — se muestra una sola vez, la primera vez que este
                          pase se ve como válido, y luego queda marcado por navegador. */}
                      {ticket.status === 'valid' && !stampedTicketIds.has(ticket.id) && (
                        <motion.div
                          initial={{ opacity: 0, scale: 2.4, rotate: -20 }}
                          animate={{ opacity: [0, 1, 1, 0], scale: [2.4, 1, 1, 1], rotate: [-20, -12, -12, -12] }}
                          transition={{ duration: 1.6, times: [0, 0.25, 0.75, 1], ease: 'easeOut' }}
                          onAnimationComplete={() => markTicketStamped(ticket.id)}
                          className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none bg-black/30"
                        >
                          <div className="flex flex-col items-center gap-1.5 px-7 py-4 rounded-lg border-4 border-[#a08d6f] text-[#a08d6f] -rotate-12">
                            <Stamp className="w-9 h-9" />
                            <span className="font-marcellus text-xs font-black tracking-[0.3em] uppercase">Aprobado</span>
                          </div>
                        </motion.div>
                      )}
                      <div className="flex justify-between items-start border-b border-slate-800 pb-3 mb-3">
                        <div>
                          <span className="font-marcellus font-bold text-slate-100 text-sm block">
                            {ticket.tierName}
                          </span>
                          <span className="text-[10px] font-mono-code text-slate-400">
                            Pase ID: {ticket.id}
                          </span>
                        </div>
                        {ticket.status === 'rejected' ? (
                          <span className="px-2 py-0.5 rounded bg-red-950 border border-red-700/60 text-red-300 text-[10px] font-mono-code font-bold">
                            ✕ RECHAZADO
                          </span>
                        ) : ticket.status === 'pending_verification' ? (
                          <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-700/60 text-amber-300 text-[10px] font-mono-code font-bold flex items-center gap-1.5">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-400" />
                            </span>
                            EN VERIFICACIÓN
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-green-950 border border-green-700/60 text-green-300 text-[10px] font-mono-code font-bold">
                            ✓ ACTIVO Y VÁLIDO
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 mb-3">
                        <div className="p-2 rounded-lg bg-black border border-slate-700 shrink-0">
                          <QrCode className="w-16 h-16 text-slate-200" />
                        </div>
                        <div className="text-xs space-y-1">
                          <p className="text-slate-300">
                            Titular: <strong className="text-white">{ticket.buyerName}</strong>
                          </p>
                          <p className="text-slate-300">
                            Cantidad: <strong className="text-slate-100">{ticket.quantity} {ticket.quantity === 1 ? 'Entrada' : 'Entradas'}</strong>
                          </p>
                          {ticket.companion && (
                            <p className="text-[11px] text-slate-400">
                              Acompañante: {ticket.companion.fullName}
                            </p>
                          )}
                          <p className="text-[10px] font-mono-code text-slate-500">
                            Comprado el: {new Date(ticket.purchaseDate).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      {ticket.status === 'pending_verification' ? (
                        <>
                          {ticket.bankAccountId ? (
                            /* Compra por transferencia — muestra los datos de
                               la cuenta que el comprador eligió al pagar. */
                            (() => {
                              const acc =
                                bankAccounts.find(a => a.id === ticket.bankAccountId) ?? bankAccounts[0];
                              if (!acc) return null;
                              return (
                                <div className="mb-3 p-3 rounded-lg bg-black/50 border border-slate-800 text-xs space-y-1.5">
                                  <div className="flex items-center gap-1.5 text-[11px] font-marcellus font-bold text-slate-300 mb-1">
                                    <Landmark className="w-3.5 h-3.5 text-red-400" />
                                    Datos para tu transferencia
                                  </div>
                                  <p className="text-slate-300">
                                    Banco: <strong className="text-white">{acc.bankName}</strong>
                                  </p>
                                  {acc.accountHolder && (
                                    <p className="text-slate-300">
                                      Titular: <strong className="text-white">{acc.accountHolder}</strong>
                                    </p>
                                  )}
                                  <p className="text-slate-300 flex items-center gap-1.5">
                                    Cuenta: <strong className="text-white font-mono-code">{acc.accountNumber}</strong>
                                  </p>
                                  <p className="text-slate-300">
                                    Cédula: <strong className="text-white font-mono-code">{acc.documentId}</strong>
                                  </p>
                                  <p className="text-slate-300">
                                    Total: <strong className="text-white">{formatMoney(ticket.totalPrice, ticket.currency)}</strong>
                                  </p>
                                  {acc.qrImageUrl && (
                                    <img
                                      src={acc.qrImageUrl}
                                      alt={`QR de pago — ${acc.bankName}`}
                                      className="w-16 h-16 rounded-lg object-cover border border-slate-700 mt-1"
                                    />
                                  )}
                                </div>
                              );
                            })()
                          ) : (
                            /* Intento de pago con tarjeta que no se completó
                               — nunca hay que mostrar datos de transferencia
                               aquí, porque esta compra nunca fue por ese
                               medio. */
                            <div className="mb-3 p-3 rounded-lg bg-red-950/30 border border-red-900/40 text-xs space-y-2">
                              <p className="text-red-200">
                                Tu pago con tarjeta no se completó. Puedes intentarlo de nuevo desde el botón
                                de comprar entrada.
                              </p>
                              <p className="text-slate-400">
                                Total pendiente: <strong className="text-white">{formatMoney(ticket.totalPrice, ticket.currency)}</strong>
                              </p>
                            </div>
                          )}

                          {/* Mientras está pendiente, ofrecer enviar el comprobante para acelerar
                              la aprobación — solo aplica a compras por transferencia. */}
                          {ticket.bankAccountId && (
                            <a
                              href={buildWhatsAppProofLink(
                                ticket,
                                (bankAccounts.find(a => a.id === ticket.bankAccountId) ?? bankAccounts[0])?.bankName
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => sound.playClick()}
                              className="w-full py-2.5 px-3 rounded-lg bg-green-700 hover:bg-green-600 text-white font-marcellus text-xs font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Enviar comprobante por WhatsApp</span>
                            </a>
                          )}
                        </>
                      ) : (
                        /* Download / View Digital HD Pass Button */
                        <button
                          onClick={() => handleOpenPassModal(ticket)}
                          disabled={ticket.status === 'rejected'}
                          className="w-full py-2.5 px-3 rounded-lg bg-black/60 hover:bg-red-950/80 border border-slate-700 hover:border-slate-300 text-slate-200 hover:text-white font-marcellus text-xs font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(226,232,240,0.08)] disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Stamp className="w-3.5 h-3.5 text-red-400" />
                          <span>Ver & Descargar Pase Digital HD</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* APARTADO 2: TUS DATOS / DATOS DE CON QUIÉN IRÁ                            */}
        {/* ========================================================================= */}
        {activeTab === 'data' && (
          <motion.div
            key="tab-data"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4 }}
            className="space-y-8"
          >
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)]">
              <div className="mb-6 pb-4 border-b border-slate-800">
                <span className="text-xs font-marcellus tracking-widest text-slate-400 uppercase block mb-1">
                  // APARTADO 2: EXPEDIENTE PERSONAL & ACOMPAÑANTE
                </span>
                <h2 className="font-marcellus text-2xl font-bold text-slate-100">
                  Tus Datos Registrados & Acompañante
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Mantén tus datos actualizados para el control biométrico en puerta y la acreditación de tu acompañante.
                </p>
              </div>

              {dataSavedSuccess && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 p-3 rounded-lg bg-green-950/80 border border-green-500/60 flex items-center gap-2 text-xs text-green-200"
                >
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                  <span>Datos actualizados con éxito en el registro 403.</span>
                </motion.div>
              )}

              <form onSubmit={handleSaveData} className="space-y-8">
                {/* Bloque 1: Tus Datos Personales */}
                <div>
                  <h3 className="text-sm font-marcellus font-bold text-slate-200 uppercase tracking-wider mb-4 flex items-center gap-2 pb-2 border-b border-slate-800">
                    <User className="w-4 h-4 text-red-400" />
                    1. Tus Datos Personales (Titular)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Nombre Completo</label>
                      <input
                        type="text"
                        required
                        value={personalData.fullName}
                        onChange={e => setPersonalData({ ...personalData, fullName: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Ciudad de Residencia</label>
                      <input
                        type="text"
                        required
                        value={personalData.city}
                        onChange={e => setPersonalData({ ...personalData, city: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Teléfono / WhatsApp</label>
                      <input
                        type="tel"
                        required
                        value={personalData.phone}
                        onChange={e => setPersonalData({ ...personalData, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Instagram (@usuario)</label>
                      <input
                        type="text"
                        required
                        value={personalData.instagram}
                        onChange={e => setPersonalData({ ...personalData, instagram: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Bloque 1.5: Cambiar Contraseña */}
                <div>
                  <h3 className="text-sm font-marcellus font-bold text-slate-200 uppercase tracking-wider mb-4 flex items-center gap-2 pb-2 border-b border-slate-800">
                    <Lock className="w-4 h-4 text-red-400" />
                    Cambiar tu Contraseña
                  </h3>
                  <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                    Si entraste con la contraseña temporal que te enviamos por correo, puedes cambiarla aquí por una que prefieras.
                  </p>

                  {passwordMsg && (
                    <div
                      className={`mb-3 p-3 rounded-lg border flex items-center gap-2 text-xs ${
                        passwordMsg.type === 'success'
                          ? 'bg-green-950/80 border-green-500/60 text-green-200'
                          : 'bg-red-950/80 border-red-500/50 text-red-200'
                      }`}
                    >
                      {passwordMsg.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 shrink-0" />
                      )}
                      <span>{passwordMsg.text}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-black/50 border border-slate-800">
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Nueva Contraseña</label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        placeholder="Mínimo 8 caracteres"
                        className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Confirmar Contraseña</label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Repite la contraseña"
                        className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        disabled={isChangingPassword || !newPassword || !confirmPassword}
                        onClick={handleChangePassword}
                        className="px-5 py-2.5 bg-[#1f0509] border border-slate-700 hover:border-slate-300 text-slate-200 font-marcellus text-xs font-bold uppercase tracking-wider rounded-xl transition-all disabled:opacity-50"
                      >
                        {isChangingPassword ? 'Actualizando...' : 'Actualizar Contraseña'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bloque 2: Datos de con quién irá (Acompañante) */}
                <div>
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800">
                    <h3 className="text-sm font-marcellus font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                      <Users className="w-4 h-4 text-red-400" />
                      2. Datos de con Quién Irá (Acompañante de tu Entrada)
                    </h3>
                    <span className="text-[10px] font-mono-code text-slate-400 bg-slate-900 px-2.5 py-0.5 rounded border border-slate-800">
                      Entradas: {totalTicketsBought}/2
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                    Si compraste 2 entradas o planeas asistir acompañado, registra los datos de tu invitado para emitir su credencial nominada.
                  </p>

                  <div className="p-4 rounded-xl bg-black/50 border border-slate-800 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-mono-code text-slate-400 mb-1">Nombre Completo del Acompañante</label>
                        <input
                          type="text"
                          value={companionData.fullName}
                          onChange={e => setCompanionData({ ...companionData, fullName: e.target.value })}
                          placeholder="Nombre y apellido"
                          className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-mono-code text-slate-400 mb-1">Documento de Identidad / C.C.</label>
                        <input
                          type="text"
                          value={companionData.documentId}
                          onChange={e => setCompanionData({ ...companionData, documentId: e.target.value })}
                          placeholder="C.C. o Pasaporte"
                          className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-mono-code text-slate-400 mb-1">Correo Electrónico</label>
                        <input
                          type="email"
                          value={companionData.email}
                          onChange={e => setCompanionData({ ...companionData, email: e.target.value })}
                          placeholder="correo@acompanante.com"
                          className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-mono-code text-slate-400 mb-1">WhatsApp / Teléfono</label>
                        <input
                          type="tel"
                          value={companionData.phone}
                          onChange={e => setCompanionData({ ...companionData, phone: e.target.value })}
                          autoComplete="off"
                          placeholder="123456789"
                          className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-mono-code text-slate-400 mb-1">Instagram (@usuario)</label>
                        <input
                          type="text"
                          value={companionData.instagram}
                          onChange={e => setCompanionData({ ...companionData, instagram: e.target.value })}
                          placeholder="@instagram_acompanante"
                          className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    id="guest-save-data-btn"
                    type="submit"
                    className="px-6 py-3 bg-[#1f0509] border border-slate-700 hover:border-slate-300 text-slate-200 font-marcellus text-xs font-bold uppercase tracking-wider rounded-xl transition-all"
                  >
                    Guardar Cambios en Registro
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* APARTADO 3: SOBRE EL EVENTO                                               */}
        {/* ========================================================================= */}
        {activeTab === 'event' && (
          <motion.div
            key="tab-event"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4 }}
            className="space-y-8"
          >
            {/* 1. Dynamic Countdown & City */}
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)] text-center">
              <span className="text-[10px] sm:text-xs font-marcellus tracking-[0.3em] text-slate-400 uppercase font-bold block mb-2">
                // CUENTA REGRESIVA OFICIAL 403
              </span>
              <h2 className="font-marcellus text-2xl sm:text-3xl font-bold text-slate-100 mb-2">
                {eventConfig.edition}
              </h2>
              <div className="flex items-center justify-center gap-2 text-xs font-mono-code text-slate-300 mb-6">
                <MapPin className="w-4 h-4 text-red-400" />
                <span>CIUDAD: <strong className="text-white">{eventConfig.city}</strong></span>
              </div>

              <div className="py-2">
                <Countdown targetDateIso={eventConfig.targetDate} />
              </div>
            </div>

            {/* 2. Lugar / Ubicación (Oculto hasta que el admin lo apruebe) */}
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.8)] relative overflow-hidden">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Compass className="w-5 h-5 text-slate-300" />
                  <h3 className="font-marcellus text-lg font-bold text-slate-100">
                    Lugar y Coordenadas del Encuentro
                  </h3>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-mono-code font-bold uppercase flex items-center gap-1.5 ${
                  eventConfig.locationRevealed
                    ? 'bg-slate-800 border border-slate-600 text-slate-200'
                    : 'bg-red-950 border border-red-800 text-red-400'
                }`}>
                  {eventConfig.locationRevealed ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-slate-200" />
                      UBICACIÓN DESBLOQUEADA
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-red-400" />
                      LUGAR OCULTO / CLASIFICADO
                    </>
                  )}
                </span>
              </div>

              {eventConfig.locationRevealed ? (
                /* Revealed Location */
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-4"
                >
                  <div className="p-4 rounded-xl bg-red-950/40 border border-slate-800 space-y-2">
                    <span className="text-[10px] font-mono-code text-slate-400 uppercase tracking-widest">
                      SANCTUM OFICIAL REVELADO:
                    </span>
                    <h4 className="font-marcellus text-xl font-bold text-slate-100">
                      {eventConfig.secretVenueName}
                    </h4>
                    <p className="text-xs text-slate-300 font-mono-code">
                      📍 Dirección Secreta: {eventConfig.secretAddress}
                    </p>
                    <p className="text-xs text-slate-200 font-mono-code">
                      📡 Coordenadas GPS: {eventConfig.secretCoordinates}
                    </p>
                  </div>

                  <div className="space-y-2 text-xs text-slate-300">
                    <span className="font-mono-code font-bold text-slate-400 uppercase text-[11px]">
                      Instrucciones de Llegada:
                    </span>
                    {eventConfig.secretHints.map((hint, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span className="text-red-400 font-mono-code">[{idx + 1}]</span>
                        <span>{hint}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              ) : (
                /* Hidden Classified Location */
                <div className="text-center py-6 space-y-4">
                  <div className="w-14 h-14 rounded-full bg-red-950/60 border border-red-800 mx-auto flex items-center justify-center shadow-[0_0_20px_rgba(160,141,111,0.3)]">
                    <Lock className="w-6 h-6 text-red-400" />
                  </div>
                  <div>
                    <h4 className="font-marcellus text-base sm:text-lg font-bold text-slate-200">
                      Coordenadas Restringidas por Protocolo 403
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto mt-1 leading-relaxed">
                      El lugar exacto permanecerá oculto y solo será revelado cuando el comité administrador lo apruebe antes del inicio del ritual.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-black/60 border border-slate-800 inline-block font-mono-code text-[11px] text-slate-400">
                    ESTADO: RADAR CIFRADO · ACCESO DISPONIBLE PRÓXIMAMENTE
                  </div>
                </div>
              )}
            </div>

            {/* 3. Qué Podrá Encontrar en el Evento */}
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800">
                <div>
                  <span className="text-[10px] font-marcellus text-slate-400 uppercase tracking-widest block">
                    // EXPERIENCIAS & RITUALES
                  </span>
                  <h3 className="font-marcellus text-xl font-bold text-slate-100">
                    ¿Qué Podrás Encontrar en el Evento 403?
                  </h3>
                </div>
                <Sparkles className="w-5 h-5 text-slate-400" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {eventConfig.whatToFindItems.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl border transition-all ${
                      item.locked
                        ? 'border-slate-900 bg-black/30 opacity-70'
                        : 'border-slate-800 bg-red-950/20 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded bg-red-950/60 border border-red-900 text-slate-300">
                          {idx === 0 && <Volume2 className="w-4 h-4" />}
                          {idx === 1 && <Wine className="w-4 h-4" />}
                          {idx === 2 && <Sparkles className="w-4 h-4" />}
                          {idx === 3 && <Eye className="w-4 h-4" />}
                          {idx === 4 && <Radio className="w-4 h-4" />}
                        </div>
                        <h4 className="font-marcellus text-xs sm:text-sm font-bold text-slate-100">
                          {item.title}
                        </h4>
                      </div>
                      {item.locked && (
                        <span className="px-2 py-0.5 rounded bg-red-950 border border-red-800 text-[9px] font-mono-code text-red-400 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> OCULTO
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed pl-8">
                      {item.locked
                        ? 'Detalle clasificado. Se desbloqueará junto con la revelación final del lugar.'
                        : item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ticket Payment Gateway Modal */}
      <TicketGatewayModal
        isOpen={isGatewayOpen}
        onClose={() => setIsGatewayOpen(false)}
        currentUser={currentUser}
        onTicketPurchased={handleTicketPurchased}
        initialTier={selectedTier}
        initialQuantity={selectedQty}
        ticketTiers={eventConfig.ticketTiers}
        eventId={eventConfig.id}
        currency={eventConfig.currency}
        forceCompanionMode={isBuyingCompanionTicket}
      />

      {/* Official Digital Pass Modal */}
      <DigitalPassModal
        isOpen={isPassModalOpen}
        onClose={() => setIsPassModalOpen(false)}
        pass={selectedPassForModal}
      />
    </div>
  );
};
