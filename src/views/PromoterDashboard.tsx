import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Ticket, 
  User, 
  Info, 
  Sparkles, 
  Award, 
  DollarSign, 
  Share2, 
  Send, 
  Copy, 
  Check, 
  AlertCircle, 
  CheckCircle2, 
  Users, 
  MapPin, 
  ShieldCheck, 
  Zap, 
  Clock, 
  Lock, 
  Unlock,
  Radio,
  QrCode,
  Landmark,
  Plane,
  MessageCircle
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Countdown } from '../components/Countdown';
import { TicketGatewayModal } from '../components/TicketGatewayModal';
import { TransferReceiptUploader } from '../components/TransferReceiptUploader';
import { CashReservationInfo } from '../components/CashReservationInfo';
import { TicketCardSkeleton } from '../components/Skeleton';
import { DigitalPassModal, PassData } from '../components/DigitalPassModal';
import { GroupGuestsModal, isPlaceholderHolder } from '../components/GroupGuestsModal';
import { generateGoogleCalendarUrl, downloadIcsFile } from '../utils/calendar';
import { UserAccount, EventConfig, PurchasedTicket, PromoterCourtesy, ScreenView, BankAccount, CashPoint } from '../types';
import { 
  getPurchasedTickets, 
  addPromoterCourtesy, 
  getPromoterCourtesies,
  refreshUser,
  getBankAccounts,
  getCashPoints,
  isTransferStale,
  getMyPurchasePasses,
} from '../utils/api';
import { sound } from '../utils/soundEngine';
import { useEventLocation } from '../utils/useEventLocation';
import { computeCourtesyTierCaps } from '../utils/courtesyTiers';
import { buildGoogleMapsUrl, buildAppleMapsUrl } from '../utils/maps';
import { formatMoney } from '../utils/money';

interface PromoterDashboardProps {
  currentUser: UserAccount;
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
  onUserUpdated: (user: UserAccount) => void;
}

// Niveles del plan de beneficios de Arcontes — mismos umbrales que la
// función de la base de datos que calcula la comisión real (esto es solo
// para mostrar el progreso; el cálculo que de verdad paga vive en el
// trigger de Supabase, no aquí).
interface PromoterTierInfo {
  tierName: string;
  raffleTickets: number;
  nextTierAt: number | null;
  nextTierTickets: number | null;
  salesUntilNext: number | null;
}

function getPromoterTierInfo(salesCount: number): PromoterTierInfo {
  if (salesCount >= 15) {
    return { tierName: 'Meta máxima', raffleTickets: 20, nextTierAt: null, nextTierTickets: null, salesUntilNext: null };
  }
  if (salesCount >= 12) {
    return { tierName: 'Rendimiento superior', raffleTickets: 12, nextTierAt: 15, nextTierTickets: 20, salesUntilNext: 15 - salesCount };
  }
  if (salesCount >= 8) {
    return { tierName: 'Buen rendimiento', raffleTickets: 7, nextTierAt: 12, nextTierTickets: 12, salesUntilNext: 12 - salesCount };
  }
  if (salesCount >= 5) {
    return { tierName: 'Meta de permanencia', raffleTickets: 3, nextTierAt: 8, nextTierTickets: 7, salesUntilNext: 8 - salesCount };
  }
  return { tierName: 'Arconte activo', raffleTickets: 1, nextTierAt: 5, nextTierTickets: 3, salesUntilNext: 5 - salesCount };
}

export const PromoterDashboard: React.FC<PromoterDashboardProps> = ({
  currentUser,
  eventConfig: rawEventConfig,
  onNavigate,
  onUserUpdated,
}) => {
  // Ubicación secreta: solo llega si ya se reveló y tiene entrada.
  const eventConfig = useEventLocation(rawEventConfig, currentUser.id);
  // Cuentas bancarias de este evento — igual que en GuestDashboard.
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [cashPoints, setCashPoints] = useState<CashPoint[]>([]);
  // Localidades exclusivas en las que King le dio pase de compra.
  const [passTierIds, setPassTierIds] = useState<string[]>([]);
  useEffect(() => {
    if (!eventConfig.id) return;
    getMyPurchasePasses(eventConfig.id).then(ps => setPassTierIds(ps.map(p => p.tierId)));
  }, [eventConfig.id, currentUser.id]);

  useEffect(() => {
    getBankAccounts(eventConfig.id).then(setBankAccounts);
    getCashPoints(eventConfig.id).then(setCashPoints);
  }, [eventConfig.id]);

  // Navigation tabs: Guest tabs + Arcontes panel
  const [activeTab, setActiveTab] = useState<'arcontes' | 'tickets' | 'data' | 'event'>('arcontes');
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Courtesy form state
  const [courtesyForm, setCourtesyForm] = useState({
    guestName: '',
    guestCity: currentUser.city || '',
    guestEmail: '',
    guestPhone: '',
    guestInstagram: '',
    guestTiktok: '',
    ticketTier: '',
  });

  const [isSubmittingCourtesy, setIsSubmittingCourtesy] = useState(false);
  const [courtesyError, setCourtesyError] = useState('');
  const [courtesySuccess, setCourtesySuccess] = useState<PromoterCourtesy | null>(null);

  // Digital Pass Modal State
  const [selectedPassForModal, setSelectedPassForModal] = useState<PassData | null>(null);
  const [isPassModalOpen, setIsPassModalOpen] = useState(false);

  // Tickets
  const [userTickets, setUserTickets] = useState<PurchasedTicket[]>([]);
  // Palco / grupo: una sola tarjeta por grupo; los datos de cada persona
  // se llenan en GroupGuestsModal.
  const [groupModalBatch, setGroupModalBatch] = useState<string | null>(null);
  const [ticketsLoading, setTicketsLoading] = useState(true);

  useEffect(() => {
    setTicketsLoading(true);
    getPurchasedTickets(currentUser.id).then(t => {
      setUserTickets(t);
      setTicketsLoading(false);
    });
  }, [currentUser.id]);

  // Cortesías emitidas (fuente real: tabla promoter_courtesies)
  const [courtesiesSent, setCourtesiesSent] = useState<PromoterCourtesy[]>([]);

  const loadCourtesies = () => {
    getPromoterCourtesies(currentUser.id).then(setCourtesiesSent);
  };

  useEffect(() => {
    loadCourtesies();
  }, [currentUser.id]);

  const promoterData = currentUser.promoterData || {
    code: 'ARCONTE-403-ALPHA',
    commissionRate: 0.10,
    totalSalesCount: 8,
    totalEarned: 120,
    maxCourtesies: 4,
    courtesiesSent: [],
  };

  const courtesiesCount = courtesiesSent.length;
  // Las cortesías se ganan vendiendo (regla en el servidor:
  // migration-cortesias-por-ventas.sql): 1 venta = 1, 2 = 2, 3 = 3, 5 = 4,
  // más las extra que regale el admin.
  const maxCourtesies = promoterData.maxCourtesies ?? 0;
  const isCourtesyLimitReached = courtesiesCount >= maxCourtesies;
  const salesCount = promoterData.totalSalesCount ?? 0;
  const nextCourtesyAt = [1, 2, 3, 5].find(n => n > salesCount);
  const salesForNextCourtesy = nextCourtesyAt ? nextCourtesyAt - salesCount : null;
  // Cuántas cortesías le corresponden a CADA localidad real del evento
  // (ej. "Vasallo": 2, "Nobleza": 1, "Corte": 1) — no un vip/general fijo.
  const courtesyTierCaps = computeCourtesyTierCaps(eventConfig.ticketTiers);
  const courtesiesUsedByTier = (tierName: string) =>
    courtesiesSent.filter(c => c.ticketTier === tierName).length;

  // Por defecto, arranca en la localidad más barata (donde suele haber
  // más cortesías disponibles) en cuanto se cargan las localidades reales.
  useEffect(() => {
    if (!courtesyForm.ticketTier && eventConfig.ticketTiers.length > 0) {
      const cheapest = [...eventConfig.ticketTiers].sort((a, b) => a.price - b.price)[0];
      setCourtesyForm(prev => ({ ...prev, ticketTier: cheapest.name }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventConfig.ticketTiers]);

  const handleOpenCourtesyPass = (c: PromoterCourtesy) => {
    sound.playClick();
    setSelectedPassForModal({
      id: c.id,
      holderName: c.guestName,
      tierName: 'CORTESÍA ARCONTE VIP',
      code: c.courtesyCode,
      // La ciudad del PASE es la del evento, no la que se escribió al crear
      // la cortesía (que puede no coincidir).
      city: eventConfig.city,
      dateIso: eventConfig.targetDate,
      venueName: eventConfig.locationRevealed ? eventConfig.secretVenueName : 'Ubicación Secreta — Revelación Próxima',
      icon: eventConfig.icon,
    });
    setIsPassModalOpen(true);
  };

  const handleExportCSV = () => {
    sound.playClick();
    const rows = [
      ['REPORTE DE EMBAJADOR ARCONTE 403'],
      ['Generado el', new Date().toLocaleString()],
      ['Promotor / Embajador', currentUser.fullName],
      ['Codigo de Promocion', promoterData.code],
      ['Comision', `${(promoterData.commissionRate * 100).toFixed(0)}%`],
      ['Entradas Vendidas', promoterData.totalSalesCount.toString()],
      ['Total Ganancias (USD)', `$${promoterData.totalEarned}`],
      [],
      ['REGISTRO DE CORTESIAS EMITIDAS (MAX 4)'],
      ['ID', 'Nombre Invitado', 'Ciudad', 'Correo', 'Telefono', 'Instagram', 'Codigo Cortesia', 'Fecha Emision'],
      ...courtesiesSent.map(c => [
        c.id,
        c.guestName,
        c.guestCity,
        c.guestEmail,
        c.guestPhone,
        c.guestInstagram,
        c.courtesyCode,
        new Date(c.createdAt).toLocaleDateString()
      ])
    ];

    const csvContent = "data:text/csv;charset=utf-8," + rows.map(e => e.map(cell => `"${(cell || '').replace(/"/g, '""')}"`).join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Balance_Arconte_${promoterData.code}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    sound.playSuccess();
  };

  const handleCopyCode = () => {
    sound.playClick();
    navigator.clipboard.writeText(promoterData.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleCopyInviteLink = () => {
    sound.playClick();
    const shareText = `🗝️ Has sido postulado para el evento clandestino 403 (${eventConfig.city}). Usa mi código de Arconte "${promoterData.code}" para acceder y obtener 10% OFF en tu entrada VIP. Accede aquí: ${window.location.origin}`;
    navigator.clipboard.writeText(shareText);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleSendCourtesy = async (e: React.FormEvent) => {
    e.preventDefault();
    setCourtesyError('');

    if (isCourtesyLimitReached) {
      setCourtesyError(`Has alcanzado el límite máximo de ${maxCourtesies} cortesías.`);
      sound.playGlitch();
      return;
    }

    if (!courtesyForm.guestName.trim() || !courtesyForm.guestCity.trim() || !courtesyForm.guestEmail.trim() || !courtesyForm.guestPhone.trim() || !courtesyForm.guestInstagram.trim()) {
      setCourtesyError('Todos los campos son obligatorios excepto TikTok.');
      sound.playGlitch();
      return;
    }

    if (
      courtesyForm.ticketTier &&
      courtesiesUsedByTier(courtesyForm.ticketTier) >= (courtesyTierCaps[courtesyForm.ticketTier] ?? 0)
    ) {
      setCourtesyError(`Ya usaste todas tus cortesías disponibles de "${courtesyForm.ticketTier}". Elige otra localidad.`);
      sound.playGlitch();
      return;
    }

    sound.playClick();
    setIsSubmittingCourtesy(true);

    const res = await addPromoterCourtesy({
      guestName: courtesyForm.guestName.trim(),
      guestCity: courtesyForm.guestCity.trim(),
      guestEmail: courtesyForm.guestEmail.trim().toLowerCase(),
      guestPhone: courtesyForm.guestPhone.trim(),
      guestInstagram: courtesyForm.guestInstagram.trim(),
      guestTiktok: courtesyForm.guestTiktok.trim() || undefined,
      ticketTier: courtesyForm.ticketTier,
    });

    setIsSubmittingCourtesy(false);

    if (res.success && res.courtesy) {
      sound.playSuccess();
      setCourtesySuccess({
        id: res.courtesy.id,
        promoterId: currentUser.id,
        promoterCode: promoterData.code,
        guestName: courtesyForm.guestName.trim(),
        guestCity: courtesyForm.guestCity.trim(),
        guestEmail: courtesyForm.guestEmail.trim().toLowerCase(),
        guestPhone: courtesyForm.guestPhone.trim(),
        guestInstagram: courtesyForm.guestInstagram.trim(),
        guestTiktok: courtesyForm.guestTiktok.trim() || undefined,
        ticketTier: courtesyForm.ticketTier,
        courtesyCode: res.courtesy.courtesyCode,
        status: 'aprobada_automatica',
        createdAt: new Date().toISOString(),
      });

      // Refresh user state from Supabase
      const refreshed = await refreshUser(currentUser.id);
      if (refreshed) {
        onUserUpdated(refreshed);
      }
      loadCourtesies();

      // Reset form
      setCourtesyForm({
        guestName: '',
        guestCity: currentUser.city || '',
        guestEmail: '',
        guestPhone: '',
        guestInstagram: '',
        guestTiktok: '',
        ticketTier: [...eventConfig.ticketTiers].sort((a, b) => a.price - b.price)[0]?.name ?? '',
      });

      try {
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#f3e7cf', '#a08d6f', '#e8cf8f', '#331413'],
        });
      } catch {
        // Fallback
      }
    } else {
      sound.playGlitch();
      setCourtesyError(res.error || 'Error al emitir cortesía.');
    }
  };

  return (
    <div className="relative z-10 min-h-[calc(100vh-76px)] max-w-6xl mx-auto px-4 sm:px-6 py-8">
      {/* Top Banner: Welcome Arconte Promoter */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-[#200408] via-[#120204] to-black border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.25)] mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 mb-1">
            <Zap className="w-4 h-4 text-red-400" />
            <span className="font-bold tracking-widest uppercase">PANEL EXCLUSIVO // ARCONTE PROMOTOR OFICIAL</span>
          </div>
          <h1 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100">
            Arconte {currentUser.fullName}
          </h1>
          <p className="text-xs text-slate-400 mt-1 font-mono-code">
            Código Arconte: <strong className="text-slate-200">{promoterData.code}</strong> · Comisión: <strong className="text-slate-200">10% por entrada vendida</strong>
          </p>
        </div>

        {/* Quick commission pill */}
        <div className="p-3.5 rounded-xl bg-black/70 border border-slate-800 font-mono-code text-right">
          <span className="text-[10px] text-slate-400 uppercase block font-bold">GANANCIAS ACUMULADAS</span>
          <span className="font-marcellus text-xl font-bold text-slate-100">
            ${promoterData.totalEarned.toFixed(2).replace(/\.00$/, '')} USD
          </span>
        </div>
      </motion.div>

      {/* Tabs Navigation (Arcontes Panel + 3 Standard Guest Apartados) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        {/* Main Tab: Arcontes Panel */}
        <button
          id="promoter-tab-arcontes-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('arcontes');
          }}
          className={`p-3.5 sm:p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'arcontes'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_25px_rgba(232,207,143,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg border ${
              activeTab === 'arcontes' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <Award className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[9px] font-marcellus text-red-400 font-bold block uppercase">EXCLUSIVO</span>
              <span className="font-marcellus text-xs sm:text-sm font-bold text-slate-100 group-hover:text-slate-300 transition-colors">
                Panel Arcontes
              </span>
            </div>
          </div>
        </button>

        {/* Tab 2: Compra tu entrada */}
        <button
          id="promoter-tab-tickets-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('tickets');
          }}
          className={`p-3.5 sm:p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'tickets'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(232,207,143,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg border ${
              activeTab === 'tickets' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[9px] font-mono-code text-slate-400 block uppercase">1. ENTRADAS</span>
              <span className="font-marcellus text-xs sm:text-sm font-bold text-slate-100 group-hover:text-slate-300 transition-colors">
                Comprar
              </span>
            </div>
          </div>
        </button>

        {/* Tab 3: Tus datos / Acompañante */}
        <button
          id="promoter-tab-data-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('data');
          }}
          className={`p-3.5 sm:p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'data'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(232,207,143,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg border ${
              activeTab === 'data' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <User className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[9px] font-mono-code text-slate-400 block uppercase">2. PERFIL</span>
              <span className="font-marcellus text-xs sm:text-sm font-bold text-slate-100 group-hover:text-slate-300 transition-colors">
                Tus Datos
              </span>
            </div>
          </div>
        </button>

        {/* Tab 4: Sobre el evento */}
        <button
          id="promoter-tab-event-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('event');
          }}
          className={`p-3.5 sm:p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'event'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(232,207,143,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-lg border ${
              activeTab === 'event' ? 'border-slate-400 bg-slate-800 text-slate-100' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <Info className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[9px] font-mono-code text-slate-400 block uppercase">3. DETALLES</span>
              <span className="font-marcellus text-xs sm:text-sm font-bold text-slate-100 group-hover:text-slate-300 transition-colors">
                Sobre 403
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Main Tab Content */}
      <AnimatePresence mode="wait">
        {/* ========================================================================= */}
        {/* PANEL ARCONTES (CÓDIGO, GANANCIAS 10%, INVITA, CORTESÍAS 4 MÁXIMO)        */}
        {/* ========================================================================= */}
        {activeTab === 'arcontes' && (
          <motion.div
            key="tab-arcontes"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4 }}
            className="space-y-8"
          >
            {/* Top Grid: 1. Código de Invitación & 2. Ganancias 10% */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* 1. Código de Invitación */}
              <div className="p-6 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-slate-800 shadow-[0_0_35px_rgba(160,141,111,0.2)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-marcellus text-red-400 uppercase tracking-widest font-bold">
                      // 1. TU CÓDIGO DE INVITACIÓN
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono-code text-[10px]">
                      10% DESCUENTO VIP
                    </span>
                  </div>
                  <h3 className="font-marcellus text-xl font-bold text-slate-100 mb-2">
                    Credencial de Embajador 403
                  </h3>
                  <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                    Comparte tu código personal. Cada persona que lo utilice recibirá un 10% de descuento en su entrada y tú obtendrás el 10% de comisión directa.
                  </p>

                  <div className="p-4 rounded-xl bg-black border border-slate-800 flex items-center justify-between gap-3 mb-4">
                    <div>
                      <span className="text-[9px] font-mono-code text-slate-500 block">CÓDIGO ÚNICO:</span>
                      <span className="font-mono-code text-lg font-black text-slate-100 tracking-wider">
                        {promoterData.code}
                      </span>
                    </div>
                    <button
                      id="promoter-copy-code-btn"
                      onClick={handleCopyCode}
                      className="px-3.5 py-2 rounded-lg bg-red-950/80 border border-slate-700 hover:border-slate-400 text-slate-200 text-xs font-mono-code flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-green-400" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 3. Invita - Share Link generator */}
                <div className="pt-3 border-t border-slate-800">
                  <button
                    id="promoter-share-link-btn"
                    onClick={handleCopyInviteLink}
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-red-950 to-black border border-slate-800 hover:border-slate-400 text-slate-200 text-xs font-marcellus font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-red-400" />
                    <span>{copiedLink ? '✓ Mensaje VIP Copiado al Portapapeles' : 'Copiar Mensaje de Invitación VIP'}</span>
                  </button>
                </div>
              </div>

              {/* 2. Ganancias (10% Comisión) */}
              <div className="p-6 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-slate-800 shadow-[0_0_35px_rgba(0,0,0,0.8)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-marcellus text-red-400 uppercase tracking-widest font-bold">
                      // 2. RENDIMIENTO & COMISIONES
                    </span>
                    <span className="px-2 py-0.5 rounded bg-green-950 border border-green-800 text-green-300 font-mono-code text-[10px]">
                      {(promoterData.commissionRate * 100).toFixed(0)}% POR CADA VENTA
                    </span>
                  </div>
                  <h3 className="font-marcellus text-xl font-bold text-slate-100 mb-2">
                    Ganancias Acumuladas
                  </h3>
                  <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                    Visualiza tus comisiones en tiempo real liquidadas automáticamente tras cada compra verificada.
                  </p>

                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="p-3.5 rounded-xl bg-black/60 border border-slate-800">
                      <span className="text-[10px] font-mono-code text-slate-400 block uppercase">ENTRADAS VENDIDAS</span>
                      <span className="font-marcellus text-2xl font-bold text-slate-100">
                        {promoterData.totalSalesCount}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-black/60 border border-slate-800">
                      <span className="text-[10px] font-mono-code text-slate-400 block uppercase">COMISIONES TOTALES</span>
                      <span className="font-marcellus text-2xl font-bold text-slate-100">
                        ${promoterData.totalEarned.toFixed(2).replace(/\.00$/, '')} <span className="text-xs font-mono-code">USD</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-red-950/30 border border-slate-800 text-[11px] font-mono-code text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span>Liquidación: PSE / USDT / Transfer</span>
                    <span className="text-green-400 font-bold">✓ Saldo al día</span>
                  </div>
                  <a
                    href={`https://wa.me/593997378787?text=${encodeURIComponent(
                      `Hola, soy ${currentUser.fullName} (código ${promoterData.code}). Quiero retirar mis ganancias acumuladas: $${promoterData.totalEarned.toFixed(2).replace(/\.00$/, '')} USD.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => sound.playClick()}
                    className="w-full sm:w-auto px-3 py-1.5 rounded bg-green-950/30 hover:bg-green-900/40 border border-green-600/60 hover:border-green-500 text-green-200 hover:text-green-100 text-[10px] font-marcellus font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>RETIRAR GANANCIAS</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Tarjeta del sorteo — viaje a Medellín. Los boletos NO se
                acumulan entre niveles: reflejan el total del nivel
                actual, tal como paga la base de datos. */}
            {(() => {
              const tier = getPromoterTierInfo(promoterData.totalSalesCount);
              return (
                <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-amber-700/30 shadow-[0_0_50px_rgba(160,141,111,0.2)]">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                    <div className="flex items-center gap-2 text-xs font-marcellus text-amber-400 uppercase tracking-widest font-bold">
                      <Plane className="w-4 h-4 text-amber-400" />
                      <span>Sorteo — Viaje a Medellín</span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-amber-950/60 border border-amber-600/40 text-amber-200 font-marcellus text-xs tracking-wide">
                      Nivel: {tier.tierName}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                    <div className="p-4 rounded-xl bg-black/60 border border-amber-900/30 text-center">
                      <span className="text-[10px] font-mono-code text-amber-200/50 block uppercase mb-1">Ventas confirmadas</span>
                      <span className="font-marcellus text-3xl font-bold text-amber-100">
                        {promoterData.totalSalesCount}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-600/50 text-center">
                      <span className="text-[10px] font-mono-code text-amber-200/60 block uppercase mb-1">Boletos del sorteo</span>
                      <span className="font-marcellus text-3xl font-bold text-amber-200 flex items-center justify-center gap-1.5">
                        <Ticket className="w-6 h-6" />
                        {promoterData.raffleTickets}
                      </span>
                    </div>
                    <div className="p-4 rounded-xl bg-black/60 border border-amber-900/30 text-center">
                      <span className="text-[10px] font-mono-code text-amber-200/50 block uppercase mb-1">Comisión actual</span>
                      <span className="font-marcellus text-3xl font-bold text-amber-100">
                        {(promoterData.commissionRate * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>

                  {tier.salesUntilNext !== null ? (
                    <div className="p-3.5 rounded-lg bg-black/40 border border-amber-900/20 text-xs font-mono-code text-amber-200/70">
                      Te faltan <strong className="text-amber-200">{tier.salesUntilNext}</strong>{' '}
                      {tier.salesUntilNext === 1 ? 'venta' : 'ventas'} para llegar a{' '}
                      <strong className="text-amber-200">{tier.nextTierAt} ventas</strong> y subir a{' '}
                      <strong className="text-amber-200">{tier.nextTierTickets} boletos</strong> del sorteo.
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-lg bg-emerald-950/30 border border-emerald-700/40 text-xs font-mono-code text-emerald-300">
                      ✓ Alcanzaste la meta máxima — {promoterData.raffleTickets} boletos, la comisión más alta (15%).
                    </div>
                  )}

                  <p className="text-[10px] text-amber-200/30 mt-4 leading-relaxed">
                    Los boletos reflejan tu nivel actual, no se acumulan entre niveles. Solo cuentan las entradas
                    pagadas y confirmadas por 403. El sorteo se realiza entre los Arcontes de Ibarra, Tulcán y Río
                    de Janeiro — incluye pasajes, hospedaje, tour por la ciudad y experiencia en chiva rumbera.
                  </p>
                </div>
              );
            })()}

            {/* 4. Envía Cortesías (se desbloquean con ventas) */}
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.25)]">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800 mb-6">
                <div>
                  <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 uppercase tracking-widest font-bold mb-1">
                    <Award className="w-4 h-4 text-red-400" />
                    <span>// 4. ENVÍO DE CORTESÍAS DE HONOR</span>
                  </div>
                  <h3 className="font-marcellus text-2xl font-bold text-slate-100">
                    Cortesías VIP Arconte ({courtesiesCount}/{maxCourtesies})
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-lg leading-relaxed">
                    Tus cortesías se desbloquean con tus ventas:{' '}
                    <strong className="text-slate-200">1 entrada vendida = 1 cortesía · 2 = 2 · 3 = 3 · 5 = 4</strong>.
                    {salesForNextCourtesy !== null && (
                      <span className="block mt-1 text-[#d8c7a3]">
                        Llevas {salesCount} {salesCount === 1 ? 'venta' : 'ventas'} · vende {salesForNextCourtesy} más para
                        desbloquear otra cortesía.
                      </span>
                    )}
                  </p>
                </div>

                {/* Counter Pill Badge */}
                <div className={`px-4 py-2.5 rounded-xl border font-mono-code text-xs font-bold text-center ${
                  isCourtesyLimitReached
                    ? 'border-red-600 bg-red-950/90 text-red-300'
                    : 'border-slate-700 bg-slate-900 text-slate-200 shadow-[0_0_15px_rgba(232,207,143,0.1)]'
                }`}>
                  <span className="block text-[10px] uppercase text-slate-400">CUPO UTILIZADO</span>
                  <span className="text-sm sm:text-base">
                    {courtesiesCount} / {maxCourtesies} Cortesías Usadas
                  </span>
                </div>
              </div>

              {courtesyError && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 p-3 rounded-lg bg-red-950/90 border border-red-500/60 flex items-center gap-2 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{courtesyError}</span>
                </motion.div>
              )}

              {courtesySuccess && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 p-4 rounded-xl bg-green-950/80 border border-green-500/60 text-xs text-green-200 space-y-1"
                >
                  <div className="flex items-center gap-2 font-bold text-green-300">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>¡Cortesía emitida y aprobada automáticamente!</span>
                  </div>
                  <p className="text-slate-300">
                    Invitado: <strong className="text-white">{courtesySuccess.guestName}</strong> ({courtesySuccess.guestEmail}) · Código de Cortesía: <strong className="text-slate-200 font-mono-code">{courtesySuccess.courtesyCode}</strong>
                  </p>
                </motion.div>
              )}

              {/* Courtesy Form */}
              <form onSubmit={handleSendCourtesy} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {/* Nombre */}
                  <div>
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">Nombre Completo *</label>
                    <input
                      type="text"
                      required
                      disabled={isCourtesyLimitReached}
                      value={courtesyForm.guestName}
                      onChange={e => setCourtesyForm({ ...courtesyForm, guestName: e.target.value })}
                      placeholder="Ej. Sofía Echeverri"
                      className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none disabled:opacity-40"
                    />
                  </div>

                  {/* Ciudad */}
                  <div>
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">Reino del Invitado *</label>
                    <input
                      type="text"
                      required
                      disabled={isCourtesyLimitReached}
                      value={courtesyForm.guestCity}
                      onChange={e => setCourtesyForm({ ...courtesyForm, guestCity: e.target.value })}
                      placeholder="El territorio desde donde llegas"
                      className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none disabled:opacity-40"
                    />
                  </div>

                  {/* Correo */}
                  <div>
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">Correo Electrónico *</label>
                    <input
                      type="email"
                      required
                      disabled={isCourtesyLimitReached}
                      value={courtesyForm.guestEmail}
                      onChange={e => setCourtesyForm({ ...courtesyForm, guestEmail: e.target.value })}
                      placeholder="correo@invitado.com"
                      className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none disabled:opacity-40"
                    />
                  </div>

                  {/* Teléfono */}
                  <div>
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">Número de Teléfono *</label>
                    <input
                      type="tel"
                      required
                      disabled={isCourtesyLimitReached}
                      value={courtesyForm.guestPhone}
                      autoComplete="off"
                      onChange={e => setCourtesyForm({ ...courtesyForm, guestPhone: e.target.value })}
                      placeholder="123456789"
                      className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none disabled:opacity-40"
                    />
                  </div>

                  {/* Instagram */}
                  <div>
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">Instagram (@usuario) *</label>
                    <input
                      type="text"
                      required
                      disabled={isCourtesyLimitReached}
                      value={courtesyForm.guestInstagram}
                      onChange={e => setCourtesyForm({ ...courtesyForm, guestInstagram: e.target.value })}
                      placeholder="@sofiaecheverri"
                      className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none disabled:opacity-40"
                    />
                  </div>

                  {/* TikTok */}
                  <div>
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">TikTok (Opcional)</label>
                    <input
                      type="text"
                      disabled={isCourtesyLimitReached}
                      value={courtesyForm.guestTiktok}
                      onChange={e => setCourtesyForm({ ...courtesyForm, guestTiktok: e.target.value })}
                      placeholder="@usuario_tiktok (opcional)"
                      className="w-full px-3.5 py-2.5 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none disabled:opacity-40"
                    />
                  </div>

                  {/* Tipo de entrada — reparto real según las localidades del evento */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-mono-code text-slate-300 mb-1">Localidad de la cortesía</label>
                    <div className="flex flex-wrap gap-2">
                      {eventConfig.ticketTiers.map(tier => {
                        const cap = courtesyTierCaps[tier.name] ?? 0;
                        const used = courtesiesUsedByTier(tier.name);
                        const disabled = isCourtesyLimitReached || used >= cap;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => setCourtesyForm({ ...courtesyForm, ticketTier: tier.name })}
                            className={`flex-1 min-w-[120px] py-2.5 rounded-lg border text-xs font-marcellus tracking-wide transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                              courtesyForm.ticketTier === tier.name
                                ? 'bg-red-950/60 border-red-600/60 text-red-100'
                                : 'border-slate-800 text-slate-400 hover:border-slate-600'
                            }`}
                          >
                            {tier.name} ({Math.max(0, cap - used)} disponibles)
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Submit button with strict limit disable */}
                <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <p className="text-[11px] font-mono-code text-slate-400">
                    {maxCourtesies === 0
                      ? 'Vende tu primera entrada con tu código para desbloquear tu primera cortesía.'
                      : isCourtesyLimitReached
                        ? salesForNextCourtesy !== null
                          ? `Usaste tus ${maxCourtesies} cortesías. Vende ${salesForNextCourtesy} más para desbloquear otra.`
                          : `Usaste tus ${maxCourtesies} cortesías disponibles.`
                        : `Te quedan ${maxCourtesies - courtesiesCount} de ${maxCourtesies} cortesías disponibles.`}
                  </p>

                  <button
                    id="promoter-submit-courtesy-btn"
                    type="submit"
                    disabled={isCourtesyLimitReached || isSubmittingCourtesy}
                    className={`px-8 py-3.5 rounded-xl font-marcellus text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all ${
                      isCourtesyLimitReached
                        ? 'bg-slate-900 border border-slate-800 text-slate-600 cursor-not-allowed'
                        : 'bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 cursor-pointer'
                    }`}
                  >
                    {isSubmittingCourtesy ? (
                      <>
                        <div className="w-4 h-4 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
                        <span>Aprobando Cortesía...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 text-slate-300" />
                        <span>
                          {isCourtesyLimitReached ? 'Límite de Cortesías Alcanzado (4/4)' : 'Enviar Cortesía (Aprobación Automática)'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* History of Sent Courtesies */}
              <div className="mt-8 pt-6 border-t border-slate-800">
                <h4 className="font-marcellus text-base font-bold text-slate-200 mb-3 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-red-400" />
                  Registro de Cortesías Otorgadas ({courtesiesCount})
                </h4>

                {courtesiesCount === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">
                    Aún no has emitido cortesías. Completa el formulario superior para otorgar un cupo de honor.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {courtesiesSent.map(c => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-xl bg-black/60 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-100">{c.guestName}</span>
                            <span className="text-slate-400">({c.guestCity})</span>
                            <span className="px-2 py-0.5 rounded bg-green-950 border border-green-700/60 text-green-300 font-mono-code text-[10px]">
                              ✓ APROBADA AUTOMÁTICA
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-code mt-0.5">
                            {c.guestEmail} · {c.guestPhone} · {c.guestInstagram}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right font-mono-code">
                            <span className="text-[10px] text-slate-500 block">CÓDIGO CORTESÍA:</span>
                            <span className="text-slate-200 font-bold">{c.courtesyCode}</span>
                          </div>
                          <button
                            onClick={() => handleOpenCourtesyPass(c)}
                            className="px-3 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 border border-slate-700 hover:border-slate-300 text-slate-200 text-xs font-marcellus font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5 text-red-400" />
                            <span>Ver Pase</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* APARTADO 1: COMPRA TU ENTRADA (Promoter can also buy/view)                */}
        {/* ========================================================================= */}
        {activeTab === 'tickets' && (
          <motion.div
            key="tab-tickets"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.25)] space-y-6"
          >
            <div className="flex justify-between items-center pb-4 border-b border-slate-800">
              <div>
                <span className="text-xs font-mono-code text-red-400 uppercase tracking-widest block">
                  // APARTADO 1: ADQUISICIÓN DE ENTRADAS
                </span>
                <h2 className="font-marcellus text-2xl font-bold text-slate-100">
                  Adquiere tu Pase Personal 403
                </h2>
              </div>
              <button
                onClick={() => {
                  sound.playClick();
                  setIsGatewayOpen(true);
                }}
                className="px-6 py-3 bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-bold rounded-xl"
              >
                Comprar Entrada
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
             {ticketsLoading ? (
  <>
    <TicketCardSkeleton />
    <TicketCardSkeleton />
  </>
) : userTickets.length === 0 ? (
  <p className="text-xs text-slate-500 italic py-2 col-span-2">
    Aún no has adquirido tu entrada personal.
  </p>
) : (
  userTickets
    .filter(t => !t.groupBatchId || t.isGroupPrimary || !userTickets.some(x => x.groupBatchId === t.groupBatchId && x.isGroupPrimary))
    .filter((t, i, arr) => !t.groupBatchId || arr.findIndex(x => x.groupBatchId === t.groupBatchId) === i)
    .map(ticket => {
    const group = ticket.groupBatchId ? userTickets.filter(t => t.groupBatchId === ticket.groupBatchId) : [];
    const isGroup = group.length > 1;
    const pendingPeople = group.filter(t => t.id !== ticket.id && isPlaceholderHolder(t)).length;
    return (
    <div key={ticket.id} className="p-4 rounded-xl bg-black/60 border border-slate-800 text-xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-slate-200 font-bold block">{ticket.tierName}</span>
        {ticket.status === 'valid' || ticket.status === 'used' ? (
          <span className="px-2 py-0.5 rounded bg-green-950 border border-green-700/60 text-green-300 text-[10px] font-mono-code font-bold">
            ✓ ACTIVO Y VÁLIDO
          </span>
        ) : ticket.status === 'rejected' ? (
          <span className="px-2 py-0.5 rounded bg-red-950 border border-red-700/60 text-red-300 text-[10px] font-mono-code font-bold">
            ✗ RECHAZADO
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-700/60 text-amber-300 text-[10px] font-mono-code font-bold">
            ⏳ EN VERIFICACIÓN
          </span>
        )}
      </div>
      <p className="text-slate-400">
        Titular: {ticket.buyerName} ·{' '}
        {isGroup
          ? `${group.length} personas`
          : `${ticket.quantity} ${ticket.quantity === 1 ? 'entrada' : 'entradas'}`}
      </p>
      {ticket.status === 'pending_verification' && ticket.cashPointId && !ticket.bankAccountId && (
        isTransferStale(ticket) ? (
          <p className="p-3 rounded-lg bg-red-950/30 border border-red-900/40 text-[11px] text-red-200">
            Esta reserva en efectivo venció: pasaron 24 horas sin pagar en el local.
          </p>
        ) : (
          <CashReservationInfo ticket={ticket} cashPoints={cashPoints} people={isGroup ? group.length : ticket.quantity} />
        )
      )}
      {ticket.status === 'pending_verification' && !(ticket.cashPointId && !ticket.bankAccountId) && (() => {
        const acc = bankAccounts.find(a => a.id === ticket.bankAccountId) ?? bankAccounts[0];
        if (!acc) return null;
        return (
        <div className="p-3 rounded-lg bg-black/50 border border-slate-800 space-y-1">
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
          <p className="text-slate-300">
            Cuenta: <strong className="text-white font-code">{acc.accountNumber}</strong>
          </p>
          <p className="text-slate-300">
            Cédula: <strong className="text-white font-code">{acc.documentId}</strong>
          </p>
          <p className="text-slate-300">
            Total: <strong className="text-white">{formatMoney(ticket.totalPrice, ticket.currency)}</strong>
          </p>
          {ticket.paymentReference && (
            <p className="text-slate-300">
              Descripción: <strong className="text-[#d8c7a3] font-code tracking-widest">{ticket.paymentReference}</strong>
            </p>
          )}
          {ticket.bankAccountId && (
            <TransferReceiptUploader
              className="pt-2"
              ticketId={ticket.id}
              receiptPath={ticket.receiptPath}
              onUploaded={(receiptPath, receiptUploadedAt) =>
                setUserTickets(prev =>
                  prev.map(t =>
                    t.id === ticket.id || (ticket.groupBatchId && t.groupBatchId === ticket.groupBatchId)
                      ? { ...t, receiptPath, receiptUploadedAt }
                      : t
                  )
                )
              }
            />
          )}
        </div>
        );
      })()}
      {isGroup && (ticket.status === 'valid' || ticket.status === 'used' || ticket.status === 'pending_verification') && (
        <button
          onClick={() => {
            sound.playClick();
            setGroupModalBatch(ticket.groupBatchId!);
          }}
          className="w-full py-2 px-3 rounded-lg bg-[#722F37]/30 hover:bg-[#722F37]/60 border border-[#a08d6f]/60 text-[#f3e7cf] font-marcellus text-[11px] font-bold uppercase transition-all"
        >
          {pendingPeople > 0
            ? `Llenar personas · ${pendingPeople} sin nombre`
            : ticket.status === 'pending_verification'
              ? 'Ver personas (nombre e IG)'
              : 'Ver personas y QR'}
        </button>
      )}
      {!isGroup && (ticket.status === 'valid' || ticket.status === 'used') && (
        <button
          onClick={() => {
            sound.playClick();
            setSelectedPassForModal({
              id: ticket.id,
              // Cada persona de un grupo tiene su propio QR y su propio nombre.
              holderName: ticket.groupHolderName || ticket.buyerName,
              tierName: ticket.tierName,
              code: ticket.qrPayload || `403-${ticket.id}`,
              // La ciudad del PASE es la del evento, no la del perfil.
              city: eventConfig.city,
              dateIso: eventConfig.targetDate,
              companionName: ticket.groupBatchId ? undefined : ticket.companion?.fullName,
              venueName: eventConfig.locationRevealed ? eventConfig.secretVenueName : 'Ubicación Secreta',
              icon: eventConfig.icon,
            });
            setIsPassModalOpen(true);
          }}
          className="w-full py-2 px-3 rounded-lg bg-black/60 hover:bg-red-950/80 border border-slate-700 hover:border-slate-300 text-slate-200 hover:text-white font-marcellus text-[11px] font-bold uppercase transition-all"
        >
          Ver & Descargar Pase Digital HD
        </button>
      )}
    </div>
    );
  })
)}
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* APARTADO 2: TUS DATOS / ACOMPAÑANTE                                       */}
        {/* ========================================================================= */}
        {activeTab === 'data' && (
          <motion.div
            key="tab-data"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.25)]"
          >
            <h2 className="font-marcellus text-2xl font-bold text-slate-100 mb-4">
              Perfil del Arconte
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono-code">
              <div className="p-3 bg-black/50 border border-slate-800 rounded-lg">
                <span className="text-slate-400 block">NOMBRE:</span>
                <span className="text-slate-100 font-bold">{currentUser.fullName}</span>
              </div>
              <div className="p-3 bg-black/50 border border-slate-800 rounded-lg">
                <span className="text-slate-400 block">CORREO:</span>
                <span className="text-slate-100 font-bold">{currentUser.email}</span>
              </div>
              <div className="p-3 bg-black/50 border border-slate-800 rounded-lg">
                <span className="text-slate-400 block">TELÉFONO:</span>
                <span className="text-slate-100 font-bold">{currentUser.phone}</span>
              </div>
              <div className="p-3 bg-black/50 border border-slate-800 rounded-lg">
                <span className="text-slate-400 block">INSTAGRAM:</span>
                <span className="text-slate-100 font-bold">{currentUser.instagram}</span>
              </div>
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
            className="space-y-6"
          >
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-black border border-slate-800 text-center">
              <span className="text-xs font-mono-code text-red-400 uppercase tracking-widest block mb-2">
                // CUENTA REGRESIVA AL RITUAL
              </span>
              <Countdown targetDateIso={eventConfig.targetDate} />
            </div>

            <div className="p-6 rounded-2xl bg-black/60 border border-slate-800">
              <h3 className="font-marcellus text-lg font-bold text-slate-100 mb-2">
                Estado del Lugar Secreto
              </h3>
              {eventConfig.locationRevealed ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400 font-mono-code">
                    📍 Ubicación Revelada: {eventConfig.secretVenueName} ({eventConfig.secretAddress})
                  </p>
                  <p className="text-xs text-slate-300 font-mono-code">
                    📡 Coordenadas GPS: {eventConfig.secretCoordinates}
                  </p>
                  {eventConfig.secretLat != null && eventConfig.secretLng != null && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={buildGoogleMapsUrl(eventConfig.secretLat, eventConfig.secretLng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/60 border border-slate-700 hover:border-slate-400 text-[11px] font-marcellus font-bold text-slate-200 uppercase tracking-wide transition-all"
                      >
                        Abrir en Google Maps
                      </a>
                      <a
                        href={buildAppleMapsUrl(eventConfig.secretLat, eventConfig.secretLng, eventConfig.secretVenueName)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/60 border border-slate-700 hover:border-slate-400 text-[11px] font-marcellus font-bold text-slate-200 uppercase tracking-wide transition-all"
                      >
                        Abrir en Apple Maps
                      </a>
                    </div>
                  )}
                  {eventConfig.secretHints.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="font-mono-code font-bold text-slate-400 uppercase text-[11px]">
                        Instrucciones de Llegada:
                      </span>
                      {eventConfig.secretHints.map((hint, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-xs text-slate-300">
                          <span className="text-red-400 font-mono-code">[{idx + 1}]</span>
                          <span>{hint}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 font-mono-code">
                  🔒 Estado: Clasificado por el Consejo de Arcontes
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ticket Payment Gateway Modal */}
      {isGatewayOpen && (
      <TicketGatewayModal
        isOpen={isGatewayOpen}
        onClose={() => setIsGatewayOpen(false)}
        currentUser={currentUser}
        onTicketPurchased={(newTkt) => setUserTickets(prev => [newTkt, ...prev])}
        onGroupPurchased={(tickets) =>
          setUserTickets(prev => {
            const ids = new Set(tickets.map(t => t.id));
            return [...tickets, ...prev.filter(t => !ids.has(t.id))];
          })
        }
        ticketTiers={[
          ...eventConfig.ticketTiers,
          ...(eventConfig.exclusiveTiers ?? []).filter(t => passTierIds.includes(t.id)),
        ]}
        eventId={eventConfig.id}
        currency={eventConfig.currency}
        cardFeePercent={eventConfig.cardFeePercent}
      />
      )}

      {/* Official Digital Pass Modal */}
      <GroupGuestsModal
        isOpen={!!groupModalBatch}
        onClose={() => setGroupModalBatch(null)}
        tickets={groupModalBatch ? userTickets.filter(t => t.groupBatchId === groupModalBatch) : []}
        editable={
          !eventConfig.targetDate ||
          Number.isNaN(new Date(eventConfig.targetDate).getTime()) ||
          Date.now() < new Date(eventConfig.targetDate).getTime() - 72 * 3600 * 1000
        }
        onSaved={(ticketId, name, instagram, holderNameChanges) =>
          setUserTickets(prev =>
            prev.map(t =>
              t.id === ticketId
                ? t.isGroupPrimary
                  ? { ...t, groupHolderName: name, holderNameChanges }
                  : { ...t, groupHolderName: name, holderNameChanges, companion: { fullName: name, instagram } }
                : t
            )
          )
        }
        onOpenPass={ticket => {
          if (ticket.status !== 'valid' && ticket.status !== 'used') return;
          sound.playClick();
          setSelectedPassForModal({
            id: ticket.id,
            holderName: ticket.groupHolderName || ticket.buyerName,
            tierName: ticket.tierName,
            code: ticket.qrPayload || `403-${ticket.id}`,
            city: eventConfig.city,
            dateIso: eventConfig.targetDate,
            companionName: undefined,
            venueName: eventConfig.locationRevealed ? eventConfig.secretVenueName : 'Ubicación Secreta',
            icon: eventConfig.icon,
          });
          setIsPassModalOpen(true);
        }}
      />

      <DigitalPassModal
        isOpen={isPassModalOpen}
        onClose={() => setIsPassModalOpen(false)}
        pass={selectedPassForModal}
      />
    </div>
  );
};
