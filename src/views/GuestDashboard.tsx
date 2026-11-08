import React, { useState, useEffect } from 'react';
import { stripSpaces } from '../utils/sanitize';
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
  Landmark,
  Gift,
  Wallet,
  Copy,
  Download,
  Coins,
  Music,
  AlertCircle
} from 'lucide-react';
import { Countdown } from '../components/Countdown';
import { TicketGatewayModal } from '../components/TicketGatewayModal';
import { DigitalPassModal, PassData } from '../components/DigitalPassModal';
import { PalcoTicketsModal } from '../components/PalcoTicketsModal';
import { TicketUpgradeModal } from '../components/TicketUpgradeModal';
import { CompanionRenameModal } from '../components/CompanionRenameModal';
import { GroupGuestsModal, isPlaceholderHolder } from '../components/GroupGuestsModal';
import { CityBlogPostModal } from '../components/CityBlogPostModal';
import { PurchaseUrgencyBanner } from '../components/PurchaseUrgencyBanner';
import { UncensoredStyles, useUncensoredFont } from '../utils/uncensoredEffects';
import { generateGoogleCalendarUrl, downloadIcsFile } from '../utils/calendar';
import { buildWhatsAppProofLink } from '../utils/whatsapp';
import { buildGoogleMapsUrl, buildAppleMapsUrl } from '../utils/maps';
import { UserAccount, EventConfig, PurchasedTicket, CompanionData, ScreenView, BankAccount, CashPoint, CityBlogPost, TicketUpgrade, WaitlistEntry, TierAvailability, EventCharacter, MyPurchasePass } from '../types';
import { getPurchasedTickets, updateProfile, changePassword, getBankAccounts, getCashPoints, generateReferralCode, refreshUser, getCityBlogPosts, isTransferStale, getMyUpgrades, getMyWaitlist, getTierAvailability, leaveWaitlist, getEventCharacters, getMyCharacterId, getMyPurchasePasses } from '../utils/api';
import { TransferReceiptUploader } from '../components/TransferReceiptUploader';
import { CashReservationInfo } from '../components/CashReservationInfo';
import { formatMoney } from '../utils/money';
import { sound } from '../utils/soundEngine';
import { useEventLocation } from '../utils/useEventLocation';
import { SmartImage } from '../components/SmartImage';
import { TicketCardSkeleton } from '../components/Skeleton';
import { DressCodeSection } from '../components/DressCodeSection';
import { SecretMapLevels } from '../components/SecretMapLevels';
import { ContestVoting } from '../components/ContestVoting';
import { MemoryCard } from '../components/MemoryCard';
import { SponsorsStrip } from '../components/SponsorsStrip';
import { PrizeCodeBox } from '../components/PrizeCodeBox';
import { AutoPromoBanner } from '../components/AutoPromoBanner';
import { WhatsAppOptIn } from '../components/WhatsAppOptIn';
import { PushOptIn } from '../components/PushOptIn';
import { groupTitle, groupUnit, isGrupal } from '../utils/groupKind';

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
  eventConfig: rawEventConfig,
  onNavigate,
  onUserUpdated,
  onSwitchEvent,
}) => {
  // Ubicación secreta: solo llega si ya se reveló y tiene entrada.
  const eventConfig = useEventLocation(rawEventConfig, currentUser.id);
  // Programa de Referidos apagado en King para esta edición.
  const referralsOn = rawEventConfig.referralsEnabled !== false;
  // Cuentas bancarias de este evento — se cargan una vez y se usan para
  // mostrar los datos correctos de transferencia mientras una compra sigue
  // "en verificación" (antes era una sola cuenta fija para todos los
  // eventos, sin importar cuál eligió el comprador al pagar).
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [cashPoints, setCashPoints] = useState<CashPoint[]>([]);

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
    getCashPoints(eventConfig.id).then(setCashPoints);
  }, [eventConfig.id]);

  // Blog propio de esta ciudad — posts administrados desde King, con la
  // estética Uncensored (usa Bebas Neue, cargada solo si hay posts que mostrar).
  const [cityBlogPosts, setCityBlogPosts] = useState<CityBlogPost[]>([]);
  const [openBlogPost, setOpenBlogPost] = useState<CityBlogPost | null>(null);
  useEffect(() => {
    getCityBlogPosts(eventConfig.id).then(setCityBlogPosts);
  }, [eventConfig.id]);
  useUncensoredFont();

  const [activeTab, setActiveTab] = useState<'tickets' | 'data' | 'event' | 'referrals'>('tickets');

  // Programa de Referidos — solo para invitados aprobados que NO son
  // Arconte (los Arcontes ya tienen su propio programa de comisiones).
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [referralError, setReferralError] = useState('');
  const [copiedReferralCode, setCopiedReferralCode] = useState(false);
  const [downloadingStory, setDownloadingStory] = useState(false);
  const [storyError, setStoryError] = useState('');

  const handleGenerateReferralCode = async () => {
    sound.playClick();
    setReferralError('');
    setIsGeneratingCode(true);
    const { code, error } = await generateReferralCode();
    if (!code) {
      setIsGeneratingCode(false);
      sound.playGlitch();
      setReferralError(error || 'No se pudo generar tu código de Referido.');
      return;
    }
    const updatedUser = await refreshUser(currentUser.id);
    setIsGeneratingCode(false);
    if (updatedUser) {
      sound.playSuccess();
      onUserUpdated(updatedUser);
    }
  };

  const handleCopyReferralCode = () => {
    if (!currentUser.referralCode) return;
    sound.playClick();
    navigator.clipboard?.writeText(currentUser.referralCode).then(() => {
      setCopiedReferralCode(true);
      setTimeout(() => setCopiedReferralCode(false), 2000);
    });
  };

  // Genera y descarga la historia de Instagram con el código de Referido
  // superpuesto sobre la plantilla oficial de 403. La plantilla se sirve
  // desde public/referidos/plantilla-historia.png (ya incluida en el
  // proyecto) — si en algún momento no existe, se muestra un aviso en vez
  // de romper la página.
  const handleDownloadStory = async () => {
    if (!currentUser.referralCode) return;
    sound.playClick();
    setStoryError('');
    setDownloadingStory(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const loaded = await new Promise<boolean>(resolve => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = '/referidos/plantilla-historia.png';
      });

      if (!loaded) {
        setStoryError('Aún no está lista la imagen de la historia — vuelve pronto.');
        setDownloadingStory(false);
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo preparar la imagen.');
      ctx.drawImage(img, 0, 0);

      // Código superpuesto en el recuadro crema de la plantilla oficial —
      // coordenadas medidas directamente sobre la imagen real que envió
      // Taty (recuadro centrado horizontalmente, entre 65.2% y 73.0% del
      // alto de la imagen).
      const codeText = currentUser.referralCode;
      const boxTopFrac = 0.652;
      const boxBottomFrac = 0.730;
      const boxCenterYFrac = (boxTopFrac + boxBottomFrac) / 2;
      const boxHeight = canvas.height * (boxBottomFrac - boxTopFrac);
      ctx.font = `bold ${Math.round(boxHeight * 0.52)}px 'Courier New', monospace`;
      ctx.fillStyle = '#722F37';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(codeText, canvas.width / 2, canvas.height * boxCenterYFrac, canvas.width * 0.62);

      canvas.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `403-historia-${codeText}.png`;
        a.click();
        URL.revokeObjectURL(url);
        setDownloadingStory(false);
      }, 'image/png');
    } catch {
      setStoryError('No se pudo generar tu historia. Intenta de nuevo.');
      setDownloadingStory(false);
    }
  };
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  // Código de premio escrito en la cuenta -> se aplica solo al abrir la compra.
  const [gatewayPromoCode, setGatewayPromoCode] = useState<string | undefined>(undefined);
  const refreshAccount = () => {
    refreshUser(currentUser.id).then(u => {
      if (u) onUserUpdated(u);
    });
  };
  const [selectedTier, setSelectedTier] = useState<string>(eventConfig.ticketTiers[0]?.id ?? 'VIP');
  const [selectedQty, setSelectedQty] = useState<1 | 2 | 3>(1);
  const [userTickets, setUserTickets] = useState<PurchasedTicket[]>([]);
  // Mientras cargan, se muestran siluetas (no el aviso de "aún no compraste").
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [selectedPassForModal, setSelectedPassForModal] = useState<PassData | null>(null);
  const [isPassModalOpen, setIsPassModalOpen] = useState(false);
  // Palco: al tocar "Ver mis entradas de Palco" se abre esta pantalla con
  // las filas (una por persona) de ese grupo.
  const [palcoModalTickets, setPalcoModalTickets] = useState<PurchasedTicket[] | null>(null);
  // Llenar nombre + Instagram de cada persona del Palco / grupo.
  const [groupGuestsBatch, setGroupGuestsBatch] = useState<string | null>(null);

  useEffect(() => {
    setTicketsLoading(true);
    getPurchasedTickets(currentUser.id).then(t => {
      setUserTickets(t);
      setTicketsLoading(false);
    });
  }, [currentUser.id]);

  // Mejoras de entrada (pagar la diferencia a una localidad superior).
  const [upgrades, setUpgrades] = useState<TicketUpgrade[]>([]);
  const [upgradeTicket, setUpgradeTicket] = useState<PurchasedTicket | null>(null);
  // Cambio de nombre del acompañante.
  const [renameTicket, setRenameTicket] = useState<PurchasedTicket | null>(null);
  // Lista de espera (localidades agotadas).
  const [waitlist, setWaitlist] = useState<(WaitlistEntry & { availability?: TierAvailability | null })[]>([]);

  useEffect(() => {
    getMyUpgrades().then(setUpgrades);
  }, [currentUser.id]);

  const loadWaitlist = React.useCallback(async () => {
    if (!eventConfig.id) return;
    const entries = await getMyWaitlist(eventConfig.id);
    const withAv = await Promise.all(
      entries.map(async e => ({ ...e, availability: await getTierAvailability(eventConfig.id, e.tierId) }))
    );
    setWaitlist(withAv);
  }, [eventConfig.id]);

  useEffect(() => {
    loadWaitlist();
  }, [loadWaitlist, currentUser.id]);

  // Pases de compra que King le dio (más entradas o localidad exclusiva).
  const [myPasses, setMyPasses] = useState<MyPurchasePass[]>([]);
  const loadPasses = React.useCallback(async () => {
    if (!eventConfig.id) return;
    setMyPasses(await getMyPurchasePasses(eventConfig.id));
  }, [eventConfig.id]);

  useEffect(() => {
    loadPasses();
  }, [loadPasses, currentUser.id]);

  // Todas las localidades (también las exclusivas) — para reconocer
  // entradas ya compradas. Para COMPRAR solo se suman las exclusivas en
  // las que tiene pase.
  const allTiers = [...eventConfig.ticketTiers, ...(eventConfig.exclusiveTiers ?? [])];
  const passExclusiveTiers = (eventConfig.exclusiveTiers ?? []).filter(t => myPasses.some(p => p.tierId === t.id));
  const hasPurchasePass = myPasses.length > 0;

  const pendingUpgradeFor = (ticketId: string) =>
    upgrades.find(u => u.ticketId === ticketId && u.status === 'pending' && u.method === 'transfer');

  const eventDateMs = eventConfig.targetDate ? new Date(eventConfig.targetDate).getTime() : NaN;

  // Experiencia 403: entradas de ESTE evento (aprobadas / ya usadas en la puerta).
  const [myCharacter, setMyCharacter] = useState<EventCharacter | null>(null);
  const eventTickets = userTickets.filter(t => !t.eventId || t.eventId === eventConfig.id);
  const hasEventTicket = eventTickets.some(t => t.status === 'valid' || t.status === 'used');
  const attendedTickets = eventTickets.filter(t => t.status === 'used' || !!t.checkedInAt);
  // El recuerdo aparece desde la mañana siguiente (8 h después del inicio).
  const showMemory =
    attendedTickets.length > 0 && !Number.isNaN(eventDateMs) && Date.now() >= eventDateMs + 8 * 3600 * 1000;
  // El personaje también se necesita en "Tus entradas" (recuerdo), aunque
  // no se haya abierto la pestaña del evento.
  useEffect(() => {
    if (!showMemory || myCharacter || !eventConfig.id) return;
    let alive = true;
    Promise.all([getEventCharacters(eventConfig.id), getMyCharacterId(eventConfig.id, currentUser.id)]).then(
      ([list, mine]) => {
        if (alive && mine) setMyCharacter(list.find(c => c.id === mine) ?? null);
      }
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMemory, eventConfig.id, currentUser.id]);
  const memoryNames = Array.from(
    new Set(
      [
        currentUser.fullName,
        ...attendedTickets.flatMap(t => [
          t.groupHolderName || t.buyerName,
          ...(!t.groupBatchId ? [t.companion?.fullName, t.companion2?.fullName] : []),
        ]),
      ]
        .map(n => (n ?? '').trim())
        .filter(Boolean)
    )
  );
  // Cambio de nombre y nombres del Palco / grupo: abiertos hasta que empieza el evento.
  const renameWindowOpen = Number.isNaN(eventDateMs) || Date.now() < eventDateMs;
  const namesWindowOpen = renameWindowOpen;

  // Cualquier entrada (propia, de acompañante o cortesía), aún sin usar y
  // sin su cambio de nombre gastado. Las de Palco/grupo se cambian en
  // "Personas del grupo".
  const canRename = (t: PurchasedTicket) =>
    renameWindowOpen &&
    (t.status === 'valid' || t.status === 'pending_verification') &&
    !t.checkedInAt &&
    (t.holderNameChanges ?? 0) < 1;

  // Entrada activa, sin usar, de una localidad normal con otra más cara
  // disponible para subir.
  const canUpgrade = (t: PurchasedTicket) => {
    if (t.status !== 'valid' || t.checkedInAt) return false;
    const from = allTiers.find(x => x.id === t.ticketTier);
    if (!from || from.isGroupTier) return false;
    // Compradas con promoción (2×1 o descuento): no se mejoran (el
    // servidor también lo bloquea — migration-mejora-sin-promo.sql).
    const buyRow = t.groupBatchId
      ? userTickets.find(x => x.groupBatchId === t.groupBatchId && x.isGroupPrimary) ?? t
      : t;
    if ((buyRow.promoCodeUsed && (buyRow.promoDiscount ?? 0) > 0) || (t.promoCodeUsed && (t.promoDiscount ?? 0) > 0)) {
      return false;
    }
    return eventConfig.ticketTiers.some(x => !x.isGroupTier && x.price > from.price);
  };

  const handleUpgradeChanged = (upgrade: TicketUpgrade | null, ticketId: string) => {
    setUpgrades(prev => {
      const rest = prev.filter(u => !(u.ticketId === ticketId && u.status === 'pending'));
      return upgrade ? [upgrade, ...rest] : rest;
    });
  };

  const handleUpgraded = (ticketId: string, toTier: string, toTierName: string) => {
    setUserTickets(prev => prev.map(t => (t.id === ticketId ? { ...t, ticketTier: toTier, tierName: toTierName } : t)));
    getMyUpgrades().then(setUpgrades);
  };

  const handleRenamed = (ticketId: string, newName: string) => {
    setUserTickets(prev =>
      prev.map(t =>
        t.id === ticketId ? { ...t, groupHolderName: newName, holderNameChanges: (t.holderNameChanges ?? 0) + 1 } : t
      )
    );
  };

  // Se llama además de handleTicketPurchased cuando la compra es un Palco
  // (varias filas de una sola vez) — y de nuevo cuando dLocal Go aprueba el
  // pago, para reflejar el nuevo estado sin recargar la página.
  const handleGroupPurchased = (tickets: PurchasedTicket[]) => {
    loadPasses();
    setUserTickets(prev => {
      const ids = new Set(tickets.map(t => t.id));
      return [...tickets, ...prev.filter(t => !ids.has(t.id))];
    });
  };

  // Comprobante subido: se refleja en la fila y, si es de varias personas,
  // en todas las del grupo (el servidor hace lo mismo).
  const handleReceiptUploaded = (ticket: PurchasedTicket, receiptPath: string, receiptUploadedAt: string) => {
    setUserTickets(prev =>
      prev.map(t =>
        t.id === ticket.id || (ticket.groupBatchId && t.groupBatchId === ticket.groupBatchId)
          ? { ...t, receiptPath, receiptUploadedAt }
          : t
      )
    );
  };

  const handleOpenPassModal = (ticket: PurchasedTicket) => {
    // El QR solo existe cuando la compra está aprobada.
    if (ticket.status !== 'valid' && ticket.status !== 'used') return;
    sound.playClick();
    setSelectedPassForModal({
      id: ticket.id,
      // En un Palco, cada fila es la entrada de una persona distinta —
      // groupHolderName es su nombre; el titular usa su propio buyerName.
      holderName: ticket.groupHolderName || ticket.buyerName,
      tierName: ticket.tierName,
      code: ticket.qrPayload || `403-${ticket.id}`,
      // La ciudad del PASE es la del evento donde compró esta entrada, no
      // la de su perfil (que puede ser de otra ciudad si viene de una
      // solicitud anterior, o simplemente no coincidir).
      city: eventConfig.city,
      dateIso: eventConfig.targetDate,
      // En compras de grupo cada acompañante tiene su PROPIO QR, así que el
      // pase del titular ya no lo menciona (sería confuso en la puerta).
      companionName: ticket.groupBatchId || ticket.groupHolderName ? undefined : ticket.companion?.fullName,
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
    loadPasses();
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
  // Los Palcos no cuentan para el límite de 3 (igual que en el servidor:
  // migration-palcos-sin-limite-persona.sql), y solo cuentan las entradas
  // de esta ciudad.
  const activeTickets = userTickets.filter(
    t =>
      (!t.eventId || t.eventId === eventConfig.id) &&
      !allTiers.find(x => x.id === t.ticketTier)?.isGroupTier &&
      (t.status === 'valid' ||
        t.status === 'used' ||
        (t.status === 'pending_verification' && (!!t.bankAccountId || !!t.cashPointId) && !isTransferStale(t)))
  );
  const totalTicketsBought = activeTickets.reduce((acc, t) => acc + t.quantity, 0);
  // Con pase de King puede seguir comprando aunque ya tenga 3.
  const hasReachedTicketLimit = totalTicketsBought >= 3 && !hasPurchasePass;

  // Un intento de pago con tarjeta que nunca se completó no debe ni
  // aparecer en la lista de pases — para quien lo ve, es como si nunca
  // hubiera pasado, y puede reintentar con normalidad sin ver un
  // registro confuso de un pago que jamás se cobró.
  // Tampoco un intento de tarjeta rechazado (sin cuenta bancaria): no es
  // una compra, solo una tarjeta que no pasó.
  const visibleTickets = userTickets.filter(
    t =>
      (t.status !== 'pending_verification' || !!t.bankAccountId || !!t.cashPointId) &&
      !(t.status === 'rejected' && !t.bankAccountId && !t.cashPointId && !t.saldo403Applied)
  );
  const isBuyingCompanionTicket = totalTicketsBought >= 1 && totalTicketsBought < 3 && !hasPurchasePass;

  // Transferencia registrada sin comprobante: se muestra arriba de todo,
  // bien visible, para que lo suba en un toque.
  const missingReceiptTicket = visibleTickets.find(
    t =>
      t.status === 'pending_verification' &&
      !!t.bankAccountId &&
      !t.receiptPath &&
      !isTransferStale(t) &&
      (!t.groupBatchId || t.isGroupPrimary)
  );

  // Palco: varias filas comparten groupBatchId (una por persona). Se
  // agrupan para mostrar UNA sola tarjeta por Palco en vez de N tarjetas
  // sueltas — el resto de entradas (normales) se muestran como siempre.
  const palcoGroups = new Map<string, PurchasedTicket[]>();
  const singleTickets: PurchasedTicket[] = [];
  for (const t of visibleTickets) {
    if (t.groupBatchId) {
      const list = palcoGroups.get(t.groupBatchId) ?? [];
      list.push(t);
      palcoGroups.set(t.groupBatchId, list);
    } else {
      singleTickets.push(t);
    }
  }
  const palcoCards = Array.from(palcoGroups.values()).map(list => {
    const primary = list.find(t => t.isGroupPrimary) ?? list[0];
    return { primary, tickets: list };
  });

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
          <span className="text-[11px] font-bold tracking-[0.3em] text-[#9b3b46] uppercase">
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
            <span>
              {totalTicketsBought === 0
                ? 'ACCESO APROBADO // ENTRADA PENDIENTE'
                : 'ACCESO AUTORIZADO // INVITADO EXCLUSIVO'}
            </span>
          </div>
          <h1 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100">
            Bienvenido, {currentUser.fullName}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-mono-code">
            Credencial: <strong className="text-slate-200">{currentUser.invitationCode}</strong> · Ciudad: <strong className="text-slate-300">{currentUser.city}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Saldo 403 — siempre visible mientras el usuario tenga su
             código de Referido generado (aunque el saldo sea $0). */}
          {((referralsOn && currentUser.referralCode) || (currentUser.referralData?.saldo403 ?? 0) > 0) && (
            <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-800/40 font-mono-code text-right">
              <span className="text-[10px] text-amber-300/80 uppercase block flex items-center justify-end gap-1">
                <Coins className="w-3 h-3" /> SALDO 403
              </span>
              <span className="text-lg font-bold text-amber-200">
                {formatMoney(currentUser.referralData?.saldo403 ?? 0, eventConfig.currency)}
              </span>
            </div>
          )}
          <div className="p-3 rounded-xl bg-black/60 border border-slate-800 font-mono-code text-right">
            <span className="text-[10px] text-slate-400 uppercase block">ENTRADAS ADQUIRIDAS</span>
            <span className="text-lg font-bold text-slate-100">
              {totalTicketsBought} / 3 MÁXIMO
            </span>
          </div>
        </div>
      </motion.div>

      {/* Aprobado sin entrada: aviso de urgencia con su plazo real y precio */}
      {totalTicketsBought === 0 && (
        <PurchaseUrgencyBanner
          eventConfig={eventConfig}
          onBuy={() => {
            setActiveTab('tickets');
            setIsGatewayOpen(true);
          }}
        />
      )}

      {/* 4 Main Apartados Navigation Tabs with Gold Edge */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-8">
        {/* Tab 1: Compra tu entrada */}
        <button
          id="guest-tab-tickets-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('tickets');
          }}
          className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'tickets'
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(232,207,143,0.15)]'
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
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(232,207,143,0.15)]'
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
              ? 'border-slate-400 bg-red-950/70 shadow-[0_0_20px_rgba(232,207,143,0.15)]'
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

        {/* Tab 4: Programa de Referidos (solo si está activo en esta edición) */}
        {referralsOn && (
        <button
          id="guest-tab-referrals-btn"
          onClick={() => {
            sound.playClick();
            setActiveTab('referrals');
          }}
          className={`p-4 rounded-xl border text-left transition-all relative overflow-hidden group cursor-pointer ${
            activeTab === 'referrals'
              ? 'border-amber-500/60 bg-amber-950/30 shadow-[0_0_20px_rgba(217,164,65,0.15)]'
              : 'border-slate-800 bg-black/40 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-lg border ${
              activeTab === 'referrals' ? 'border-amber-500/60 bg-amber-900/40 text-amber-200' : 'border-slate-800 bg-red-950/30 text-slate-400'
            }`}>
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-mono-code text-slate-400 block uppercase">APARTADO 4</span>
              <span className="font-marcellus text-sm font-bold text-slate-100 group-hover:text-white transition-colors">
                Programa de Referidos
              </span>
            </div>
          </div>
        </button>
        )}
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
            {missingReceiptTicket && (
              <div className="p-4 sm:p-5 rounded-2xl border border-gold/50 bg-gradient-to-r from-red-950 via-[#0a0606] to-black shadow-[0_0_25px_rgba(114,47,55,0.35)]">
                <p className="flex items-center gap-2 font-marcellus text-sm text-cream">
                  <AlertCircle className="w-4 h-4 text-gold" /> Tu compra está en verificación
                </p>
                <p className="text-[11px] text-slate-400 mt-1 mb-3 leading-relaxed">
                  ¿Aún no nos envías la captura de tu transferencia ({missingReceiptTicket.tierName} ·{' '}
                  {formatMoney(missingReceiptTicket.totalPrice, missingReceiptTicket.currency)})? Envíala por WhatsApp y
                  activamos tu entrada.
                </p>
                <a
                  href={buildWhatsAppProofLink(missingReceiptTicket)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => sound.playClick()}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#128C4A] hover:bg-[#16a557] border border-[#25D366]/60 text-white font-marcellus text-xs font-extrabold tracking-widest uppercase transition-all"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar comprobante por WhatsApp
                </a>
              </div>
            )}

            {/* Avisos por WhatsApp: que escriba primero al número de avisos */}
            <WhatsAppOptIn firstName={(currentUser.fullName || '').trim().split(/\s+/)[0]} />

            {/* Notificaciones al celular (pago aprobado, plazo, mapa, campañas) */}
            <PushOptIn eventId={eventConfig.id} />

            {/* Experiencia 403: votación en vivo y recuerdo de la noche */}
            {eventConfig.id && <ContestVoting eventId={eventConfig.id} />}
            {showMemory && (
              <MemoryCard
                names={memoryNames}
                ownerName={currentUser.fullName.trim()}
                characterName={myCharacter?.name}
                city={eventConfig.city}
                dateIso={eventConfig.targetDate}
              />
            )}

            {/* Promociones automáticas activadas en King (ej. 2×1 en Nobleza) */}
            {eventConfig.id && totalTicketsBought === 0 && (
              <AutoPromoBanner
                eventConfig={eventConfig}
                onBuy={(tierId, qty) => {
                  setSelectedTier(tierId);
                  setSelectedQty(qty);
                  setIsGatewayOpen(true);
                }}
              />
            )}

            {/* Códigos de premio: 2×1, descuentos, Saldo 403 */}
            {eventConfig.id && !hasReachedTicketLimit && (
              <PrizeCodeBox
                eventId={eventConfig.id}
                currency={eventConfig.currency}
                onSaldoRedeemed={refreshAccount}
                onUseInPurchase={code => {
                  setGatewayPromoCode(code);
                  setIsGatewayOpen(true);
                }}
              />
            )}

            {/* Acceso habilitado por King: más entradas o localidad exclusiva */}
            {myPasses.map(p => {
              const t = allTiers.find(x => x.id === p.tierId);
              if (!t) return null;
              const size = t.isGroupTier && t.groupSize ? t.groupSize : 0;
              const amount = size ? Math.floor(p.seatsLeft / size) : p.seatsLeft;
              if (amount < 1) return null;
              const unit = size ? groupUnit(t, amount) : amount === 1 ? 'entrada' : 'entradas';
              return (
                <div
                  key={p.tierId}
                  className="p-5 rounded-2xl bg-gradient-to-r from-[#1c0a0c] via-black to-[#1c0a0c] border border-amber-500/40 shadow-[0_0_30px_rgba(212,175,55,0.15)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-[10px] font-marcellus tracking-[0.3em] uppercase text-amber-300/80">
                      {t.exclusive ? '🔓 Acceso exclusivo · Solo por invitación' : '🔓 Acceso habilitado'}
                    </p>
                    <p className="font-marcellus text-lg text-slate-100 mt-1">
                      {t.name} · ${t.price}
                      {size ? ` por ${groupUnit(t)} (${size} personas)` : ''}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Puedes comprar {amount} {unit} hasta el{' '}
                      {new Date(p.expiresAt).toLocaleString('es-EC', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      sound.playClick();
                      setSelectedTier(t.id);
                      setSelectedQty(1);
                      setIsGatewayOpen(true);
                    }}
                    className="px-6 py-3 bg-[#1f0509] hover:bg-[#320810] border border-amber-500/60 text-amber-100 font-marcellus text-xs font-semibold tracking-[0.25em] uppercase rounded-md shrink-0"
                  >
                    Comprar
                  </button>
                </div>
              );
            })}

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

            </div>

            {/* Lista de espera: localidades agotadas en las que está anotado */}
            {waitlist.length > 0 && (
              <div className="space-y-2">
                {waitlist.map(w => {
                  const tierName = allTiers.find(t => t.id === w.tierId)?.name ?? w.tierId;
                  const offered =
                    w.status === 'offered' && w.holdUntil && new Date(w.holdUntil).getTime() > Date.now();
                  return offered ? (
                    <div
                      key={w.id}
                      className="p-4 rounded-2xl bg-gradient-to-r from-green-950/40 to-black border border-green-600/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-marcellus text-sm font-bold text-green-200">Se liberó un cupo en {tierName}</p>
                        <p className="text-[11px] text-slate-300 font-mono-code">
                          Reservado para ti hasta las{' '}
                          {new Date(w.holdUntil!).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}. Después pasa al siguiente.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          sound.playClick();
                          setSelectedTier(w.tierId);
                          setIsGatewayOpen(true);
                        }}
                        className="shrink-0 px-5 py-2.5 rounded-lg bg-green-800 hover:bg-green-700 text-white font-marcellus text-xs font-bold tracking-widest uppercase transition-all"
                      >
                        Comprar ahora
                      </button>
                    </div>
                  ) : (
                    <div
                      key={w.id}
                      className="p-3 rounded-xl bg-black/50 border border-[#a08d6f]/40 flex items-center justify-between gap-3"
                    >
                      <p className="text-[11px] text-[#d8c7a3] font-mono-code">
                        Lista de espera · {tierName}
                        {w.availability?.waitlistPosition ? ` · eres el #${w.availability.waitlistPosition}` : ''}. Te avisamos por correo si se libera un cupo.
                      </p>
                      <button
                        onClick={async () => {
                          sound.playClick();
                          await leaveWaitlist(w.eventId, w.tierId);
                          loadWaitlist();
                        }}
                        className="shrink-0 text-[10px] text-slate-400 underline underline-offset-2 hover:text-slate-200"
                      >
                        Salir
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* List of Purchased Tickets */}
            <div>
              <h3 className="font-marcellus text-lg font-bold text-slate-200 mb-4 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-red-400" />
                Tus Pases Emitidos ({palcoCards.length + singleTickets.length})
              </h3>

              {ticketsLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Cargando tus pases">
                  <TicketCardSkeleton />
                  <TicketCardSkeleton />
                </div>
              ) : palcoCards.length === 0 && singleTickets.length === 0 ? (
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
                  {palcoCards.map(({ primary, tickets }) => {
                    // Mismo formato de grupo para Palco y para "tú + acompañantes"
                    // (cada persona con su QR) — solo cambia cómo se nombra.
                    const groupTier = allTiers.find(t => t.id === primary.ticketTier);
                    const isPalcoGroup = !!groupTier?.isGroupTier;
                    return (
                    <div
                      key={primary.groupBatchId}
                      className="lift-card p-5 rounded-2xl bg-gradient-to-b from-[#1a0a06] to-black border border-amber-700/40 shadow-[0_0_25px_rgba(217,119,6,0.12)] relative overflow-hidden flex flex-col"
                    >
                      <div className="flex justify-between items-start border-b border-slate-800 pb-3 mb-3">
                        <div>
                          <span className="flex items-center gap-1.5 font-marcellus font-bold text-amber-100 text-sm">
                            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                            {primary.tierName} — {isPalcoGroup ? groupTitle(groupTier) : 'Tú + acompañantes'}
                          </span>
                          <span className="text-[10px] font-mono-code text-slate-400">
                            {tickets.length} {tickets.length === 1 ? 'persona' : 'personas'}
                          </span>
                        </div>
                        {primary.status === 'rejected' || isTransferStale(primary) ? (
                          <span className="px-2 py-0.5 rounded bg-red-950 border border-red-700/60 text-red-300 text-[10px] font-mono-code font-bold">
                            {primary.expiredAt || isTransferStale(primary) ? '✕ VENCIDA' : '✕ RECHAZADO'}
                          </span>
                        ) : primary.status === 'pending_verification' ? (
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

                      <p className="text-xs text-slate-300 mb-1">
                        Titular: <strong className="text-white">{primary.buyerName}</strong>
                      </p>
                      <p className="text-xs text-slate-300 mb-3">
                        {isPalcoGroup ? (isGrupal(groupTier) ? 'Total del grupo' : 'Total del palco') : 'Total pagado'}: <strong className="text-slate-100">{formatMoney(primary.totalPrice, primary.currency)}</strong>
                      </p>
                      <p className="text-[10px] font-mono-code text-slate-500 mb-4">
                        Comprado el: {new Date(primary.purchaseDate).toLocaleDateString()}
                      </p>

                      {primary.bankAccountId && (primary.expiredAt || isTransferStale(primary)) && (
                        <p className="mb-3 p-3 rounded-lg bg-red-950/30 border border-red-900/40 text-[11px] text-red-200">
                          Esta reserva venció: pasaron 48 horas sin recibir el pago ni el comprobante. Si ya
                          transferiste, escríbenos por WhatsApp con tu referencia
                          {primary.paymentReference ? ` ${primary.paymentReference}` : ''}.
                        </p>
                      )}
                      {!primary.bankAccountId && primary.cashPointId && (primary.expiredAt || isTransferStale(primary)) && (
                        <p className="mb-3 p-3 rounded-lg bg-red-950/30 border border-red-900/40 text-[11px] text-red-200">
                          Esta reserva en efectivo venció: pasaron 24 horas sin pagar en el local. Puedes volver a comprar si aún hay cupos.
                        </p>
                      )}
                      {primary.status === 'pending_verification' && !primary.bankAccountId && primary.cashPointId && !isTransferStale(primary) && (
                        <CashReservationInfo ticket={primary} cashPoints={cashPoints} people={tickets.length} />
                      )}

                      {primary.status === 'pending_verification' && primary.bankAccountId && !isTransferStale(primary) && (
                        <div className="mb-3 space-y-2">
                          {primary.paymentReference && (
                            <p className="text-[11px] text-slate-400 font-mono-code">
                              Referencia de tu transferencia:{' '}
                              <strong className="text-[#d8c7a3] tracking-widest">{primary.paymentReference}</strong>
                            </p>
                          )}
                          <TransferReceiptUploader
                            ticketId={primary.id}
                            receiptPath={primary.receiptPath}
                            onUploaded={(path, at) => handleReceiptUploaded(primary, path, at)}
                          />
                        </div>
                      )}

                      <div className="mt-auto" />
                      {tickets.length > 1 &&
                        primary.status !== 'rejected' &&
                        !primary.expiredAt &&
                        !isTransferStale(primary) && (() => {
                          const pendingPeople = tickets.filter(t => t.id !== primary.id && isPlaceholderHolder(t)).length;
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                setGroupGuestsBatch(primary.groupBatchId!);
                              }}
                              className={`mb-2 w-full py-2.5 px-4 rounded-lg border font-marcellus text-xs font-bold tracking-wide transition-all flex items-center justify-center gap-2 ${
                                pendingPeople > 0
                                  ? 'bg-[#722F37]/40 border-[#a08d6f]/70 text-[#f3e7cf] hover:bg-[#722F37]/70'
                                  : 'bg-black/40 border-slate-700 text-slate-300 hover:border-slate-400'
                              }`}
                            >
                              <Users className="w-4 h-4" />
                              {pendingPeople > 0
                                ? `Llenar personas · ${pendingPeople} sin nombre`
                                : 'Personas: nombre e Instagram'}
                            </button>
                          );
                        })()}

                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setPalcoModalTickets(tickets);
                        }}
                        className="w-full py-2.5 px-4 rounded-lg bg-amber-950/40 border border-amber-700/50 text-amber-100 font-marcellus text-xs font-bold tracking-wide hover:border-amber-400 transition-all flex items-center justify-center gap-2"
                      >
                        <QrCode className="w-4 h-4" />
                        {isPalcoGroup ? `Ver mis entradas de ${groupTitle(groupTier)}` : 'Ver las entradas (un QR por persona)'}
                      </button>
                    </div>
                    );
                  })}

                  {singleTickets.map(ticket => (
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
                          <span className="text-[10px] font-code text-slate-400">
                            Pase ID: {ticket.id}
                          </span>
                        </div>
                        {ticket.status === 'rejected' || isTransferStale(ticket) ? (
                          <span className="px-2 py-0.5 rounded bg-red-950 border border-red-700/60 text-red-300 text-[10px] font-mono-code font-bold">
                            {ticket.expiredAt || isTransferStale(ticket) ? '✕ VENCIDA' : '✕ RECHAZADO'}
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
                          {ticket.companion2 && (
                            <p className="text-[11px] text-slate-400">
                              Acompañante 2: {ticket.companion2.fullName}
                            </p>
                          )}
                          <p className="text-[10px] font-mono-code text-slate-500">
                            Comprado el: {new Date(ticket.purchaseDate).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      {ticket.bankAccountId && (ticket.expiredAt || isTransferStale(ticket)) ? (
                        <p className="p-3 rounded-lg bg-red-950/30 border border-red-900/40 text-[11px] text-red-200">
                          Esta reserva venció: pasaron 48 horas sin recibir el pago ni el comprobante. Si ya
                          transferiste, escríbenos por WhatsApp con tu referencia
                          {ticket.paymentReference ? ` ${ticket.paymentReference}` : ''}.
                        </p>
                      ) : ticket.cashPointId && (ticket.expiredAt || isTransferStale(ticket)) ? (
                        <p className="p-3 rounded-lg bg-red-950/30 border border-red-900/40 text-[11px] text-red-200">
                          Esta reserva en efectivo venció: pasaron 24 horas sin pagar en el local. Puedes volver a comprar si aún hay cupos.
                        </p>
                      ) : ticket.status === 'pending_verification' ? (
                        <>
                          {ticket.cashPointId && !ticket.bankAccountId ? (
                            <CashReservationInfo ticket={ticket} cashPoints={cashPoints} people={ticket.quantity} />
                          ) : ticket.bankAccountId ? (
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
                                      Descripción:{' '}
                                      <strong className="text-[#d8c7a3] font-code tracking-widest">{ticket.paymentReference}</strong>
                                    </p>
                                  )}
                                  {acc.qrImageUrl && (
                                    <SmartImage
                                      src={acc.qrImageUrl}
                                      transform={{ width: 200, height: 200, resize: 'contain', quality: 90 }}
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
                            <>
                              <TransferReceiptUploader
                                ticketId={ticket.id}
                                receiptPath={ticket.receiptPath}
                                onUploaded={(path, at) => handleReceiptUploaded(ticket, path, at)}
                              />
                              <a
                                href={buildWhatsAppProofLink(
                                  ticket,
                                  (bankAccounts.find(a => a.id === ticket.bankAccountId) ?? bankAccounts[0])?.bankName
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => sound.playClick()}
                                className="mt-2 w-full py-2 px-3 rounded-lg border border-green-700/50 text-green-300 hover:bg-green-950/40 font-marcellus text-[11px] font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>O envíalo por WhatsApp</span>
                              </a>
                            </>
                          )}
                        </>
                      ) : (
                        /* Download / View Digital HD Pass Button */
                        <button
                          onClick={() => handleOpenPassModal(ticket)}
                          disabled={ticket.status === 'rejected'}
                          className="w-full py-2.5 px-3 rounded-lg bg-black/60 hover:bg-red-950/80 border border-slate-700 hover:border-slate-300 text-slate-200 hover:text-white font-marcellus text-xs font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(232,207,143,0.08)] disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Stamp className="w-3.5 h-3.5 text-red-400" />
                          <span>Ver & Descargar Pase Digital HD</span>
                        </button>
                      )}

                      {/* Mejorar localidad / cambiar nombre del acompañante */}
                      {(canUpgrade(ticket) || canRename(ticket) || pendingUpgradeFor(ticket.id)) && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {pendingUpgradeFor(ticket.id) ? (
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                setUpgradeTicket(ticket);
                              }}
                              className="flex-1 py-2 px-3 rounded-lg border border-amber-600/50 bg-amber-950/30 text-amber-200 font-marcellus text-[11px] font-bold tracking-wider uppercase"
                            >
                              Mejora a {pendingUpgradeFor(ticket.id)!.toTierName} en revisión
                            </button>
                          ) : (
                            canUpgrade(ticket) && (
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playClick();
                                  setUpgradeTicket(ticket);
                                }}
                                className="flex-1 py-2 px-3 rounded-lg border border-[#a08d6f]/60 text-[#d8c7a3] hover:border-[#d8c7a3] font-marcellus text-[11px] font-bold tracking-wider uppercase transition-all"
                              >
                                Mejorar entrada
                              </button>
                            )
                          )}
                          {canRename(ticket) && (
                            <button
                              type="button"
                              onClick={() => {
                                sound.playClick();
                                setRenameTicket(ticket);
                              }}
                              className="flex-1 py-2 px-3 rounded-lg border border-slate-700 text-slate-300 hover:border-slate-400 font-marcellus text-[11px] font-bold tracking-wider uppercase transition-all"
                            >
                              Cambiar nombre
                            </button>
                          )}
                        </div>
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
                        onChange={e => setNewPassword(stripSpaces(e.target.value))}
                        placeholder="Mínimo 8 caracteres"
                        className="w-full px-3.5 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono-code text-slate-400 mb-1">Confirmar Contraseña</label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(stripSpaces(e.target.value))}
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
                      Entradas: {totalTicketsBought}/3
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

            {/* 2. Lugar / Ubicación: mapa secreto por niveles si la ciudad lo
                tiene configurado en King; si no, la tarjeta de siempre. */}
            <SecretMapLevels
              eventId={eventConfig.id}
              fallback={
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
                    {eventConfig.secretLat != null && eventConfig.secretLng != null && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <a
                          href={buildGoogleMapsUrl(eventConfig.secretLat, eventConfig.secretLng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => sound.playClick()}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/60 border border-slate-700 hover:border-slate-400 text-[11px] font-marcellus font-bold text-slate-200 uppercase tracking-wide transition-all"
                        >
                          <MapPin className="w-3.5 h-3.5 text-red-400" />
                          Abrir en Google Maps
                        </a>
                        <a
                          href={buildAppleMapsUrl(eventConfig.secretLat, eventConfig.secretLng, eventConfig.secretVenueName)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => sound.playClick()}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/60 border border-slate-700 hover:border-slate-400 text-[11px] font-marcellus font-bold text-slate-200 uppercase tracking-wide transition-all"
                        >
                          <MapPin className="w-3.5 h-3.5 text-red-400" />
                          Abrir en Apple Maps
                        </a>
                      </div>
                    )}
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
              }
            />

            {/* Dress code personal (personajes creados en King) */}
            <DressCodeSection
              eventId={eventConfig.id}
              userId={currentUser.id}
              hasTicket={hasEventTicket}
              onChosenChange={setMyCharacter}
            />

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

            {/* Line Up del evento — si está vacío, animación "Próximamente" en bucle */}
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800">
                <div>
                  <span className="text-[10px] font-marcellus text-slate-400 uppercase tracking-widest block">
                    // SONIDO DE LA NOCHE
                  </span>
                  <h3 className="font-marcellus text-xl font-bold text-slate-100">
                    LINE UP
                  </h3>
                </div>
                <Music className="w-5 h-5 text-slate-400" />
              </div>

              {eventConfig.lineup.length > 0 ? (
                <div className="space-y-2.5">
                  {eventConfig.lineup.map((slot, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-red-950/20"
                    >
                      <span className="font-marcellus text-sm font-bold text-slate-100">{slot.artist}</span>
                      <span className="font-mono-code text-xs text-red-400">{slot.time}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <div className="flex gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-bounce" />
                  </div>
                  <p className="font-mono-code text-xs text-slate-400 uppercase tracking-widest">
                    Line up clasificado — próximamente
                  </p>
                </div>
              )}
            </div>

            {/* Blog propio de la ciudad — estética Uncensored (Bebas Neue + glitch) */}
            {cityBlogPosts.length > 0 && (
              <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_30px_rgba(0,0,0,0.8)]">
                <UncensoredStyles />
                <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-800">
                  <div>
                    <span className="text-[10px] font-marcellus text-slate-400 uppercase tracking-widest block">
                      // CRÓNICAS DE {eventConfig.city.toUpperCase()}
                    </span>
                    <h3 className="uncensored-headline text-2xl text-slate-100">
                      Blog
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {cityBlogPosts.map(post => {
                    const cover = post.coverImageUrl || post.imageUrl;
                    return (
                      <button
                        key={post.id}
                        onClick={() => {
                          sound.playClick();
                          setOpenBlogPost(post);
                        }}
                        className="relative text-left h-44 rounded-xl border border-slate-800 hover:border-[#9b3b46]/60 transition-all overflow-hidden group"
                      >
                        {cover ? (
                          <SmartImage
                            src={cover}
                            transform={{ width: 800, height: 360 }}
                            alt={post.title}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-red-950/20" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-black/10" />
                        <div className="absolute inset-x-0 bottom-0 p-4">
                          {post.subtitle && (
                            <span className="uncensored-headline text-[10px] tracking-[0.25em] text-[#9b3b46] block mb-0.5">
                              {post.subtitle}
                            </span>
                          )}
                          <h4
                            className="uncensored-headline uncensored-glitch text-xl leading-none text-slate-100 block"
                            data-text={post.title}
                          >
                            {post.title}
                          </h4>
                          <p className="text-xs text-slate-400 leading-relaxed mt-1.5 line-clamp-2">
                            {post.excerpt}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Patrocinadores */}
            <SponsorsStrip citySlug={eventConfig.slug} variant="panel" />
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* APARTADO 4: PROGRAMA DE REFERIDOS                                         */}
        {/* ========================================================================= */}
        {activeTab === 'referrals' && referralsOn && (
          <motion.div
            key="tab-referrals"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.4 }}
            className="space-y-8"
          >
            <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)]">
              <div className="mb-6 pb-4 border-b border-slate-800">
                <span className="text-xs font-marcellus tracking-widest text-amber-400 uppercase block mb-1">
                  // APARTADO 4: PROGRAMA DE REFERIDOS
                </span>
                <h2 className="font-marcellus text-2xl font-bold text-slate-100">
                  Invita a tu círculo y gana Saldo 403
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Puedes referir hasta <strong className="text-slate-200">5 personas</strong> con tu propio código.
                </p>
              </div>

              {/* Explicación de cómo funciona */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                <div className="p-4 rounded-xl bg-black/40 border border-slate-800">
                  <h3 className="font-marcellus text-sm font-bold text-slate-200 mb-2 flex items-center gap-2">
                    <Gift className="w-4 h-4 text-red-400" />
                    Miembro Referido
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-400">
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      Recibe 5% de descuento al comprar su entrada con tu código.
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      El código no garantiza su aprobación — igual pasa por curaduría.
                    </li>
                  </ul>
                </div>
                <div className="p-4 rounded-xl bg-amber-950/10 border border-amber-800/40">
                  <h3 className="font-marcellus text-sm font-bold text-amber-200 mb-2 flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-amber-400" />
                    Tú, como Referidor
                  </h3>
                  <ul className="space-y-1.5 text-xs text-amber-100/80">
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      Recibes 5% del valor de cada compra como Saldo 403.
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      Úsalo en entradas, merch, futuras experiencias, coctelería dentro del evento, etc.
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      No se retira como dinero — es crédito interno de 403.
                    </li>
                  </ul>
                </div>
              </div>

              {referralError && (
                <div className="mb-4 p-3 rounded-lg bg-red-950/80 border border-red-500/50 flex items-center gap-2 text-xs text-red-200">
                  <Info className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{referralError}</span>
                </div>
              )}

              {!currentUser.referralCode ? (
                <div className="p-6 rounded-xl bg-black/40 border border-slate-800 text-center">
                  <Gift className="w-10 h-10 text-amber-400 mx-auto mb-3" />
                  <h4 className="font-marcellus text-base font-bold text-slate-200 mb-1">
                    Aún no tienes tu código de Referido
                  </h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
                    Genera tu código único para empezar a invitar y acumular Saldo 403.
                  </p>
                  <button
                    id="guest-generate-referral-code-btn"
                    onClick={handleGenerateReferralCode}
                    disabled={isGeneratingCode}
                    className="px-6 py-3 bg-[#1f0509] hover:bg-[#320810] border border-amber-700/60 hover:border-amber-400 text-amber-100 font-marcellus text-xs font-semibold tracking-[0.2em] uppercase rounded-md inline-flex items-center gap-2 transition-all disabled:opacity-50"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>{isGeneratingCode ? 'Generando...' : 'Generar mi Código'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Tu código */}
                  <div className="p-4 rounded-xl bg-gradient-to-br from-amber-950/30 to-black border border-amber-800/40 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono-code text-amber-300/70 uppercase block mb-1">
                        Tu Código de Referido
                      </span>
                      <span className="font-code text-xl font-bold text-amber-200 tracking-wider">
                        {currentUser.referralCode}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopyReferralCode}
                        className="px-4 py-2 rounded-lg border border-amber-700/50 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40 text-xs font-marcellus font-bold flex items-center gap-1.5 transition-all"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedReferralCode ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                  </div>

                  {/* Uso / tope */}
                  <div className="p-3 rounded-lg bg-black/40 border border-slate-800 flex items-center justify-between text-xs font-mono-code">
                    <span className="text-slate-400">Compras exitosas con tu código:</span>
                    <span className="text-slate-200 font-bold">
                      {currentUser.referralData?.usesCount ?? 0} / 5
                    </span>
                  </div>

                  {/* Descargar historia de Instagram */}
                  <div className="p-4 rounded-xl bg-black/40 border border-slate-800">
                    <h4 className="font-marcellus text-sm font-bold text-slate-200 mb-1 flex items-center gap-2">
                      <Share2 className="w-4 h-4 text-red-400" />
                      Comparte tu código en Instagram
                    </h4>
                    <p className="text-xs text-slate-400 mb-3">
                      Descarga tu historia con tu código de Referido ya colocado, lista para publicar.
                    </p>
                    {storyError && (
                      <p className="text-xs text-amber-300 mb-2">{storyError}</p>
                    )}
                    <button
                      onClick={handleDownloadStory}
                      disabled={downloadingStory}
                      className="px-5 py-2.5 bg-red-950/80 border border-slate-700 hover:border-slate-400 text-slate-200 font-marcellus text-xs font-bold rounded-lg flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingStory ? 'Generando...' : 'Descargar mi Historia'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ticket Payment Gateway Modal */}
      {/* Se monta solo al abrir: así cada compra empieza limpia (sin la
         pantalla de éxito ni el pago con tarjeta de la compra anterior). */}
      {isGatewayOpen && (
      <TicketGatewayModal
        isOpen={isGatewayOpen}
        onClose={() => {
          setIsGatewayOpen(false);
          setGatewayPromoCode(undefined);
        }}
        currentUser={currentUser}
        initialPromoCode={gatewayPromoCode}
        onSaldoRedeemed={refreshAccount}
        onTicketPurchased={handleTicketPurchased}
        onGroupPurchased={handleGroupPurchased}
        initialTier={selectedTier}
        initialQuantity={selectedQty}
        ticketTiers={[...eventConfig.ticketTiers, ...passExclusiveTiers].filter(
          // Agregar acompañante: es 1 entrada suelta, no un Palco.
          t => !(isBuyingCompanionTicket && t.isGroupTier)
        )}
        eventId={eventConfig.id}
        currency={eventConfig.currency}
        forceCompanionMode={isBuyingCompanionTicket}
        cardFeePercent={eventConfig.cardFeePercent}
      />
      )}

      {/* Official Digital Pass Modal */}
      <DigitalPassModal
        isOpen={isPassModalOpen}
        onClose={() => setIsPassModalOpen(false)}
        pass={selectedPassForModal}
      />

      {/* Palco: lista de personas del grupo, cada una abre su propio pase */}
      <PalcoTicketsModal
        isOpen={!!palcoModalTickets}
        onClose={() => setPalcoModalTickets(null)}
        tickets={
          palcoModalTickets
            ? palcoModalTickets.map(pt => userTickets.find(t => t.id === pt.id) ?? pt)
            : []
        }
        onOpenPass={ticket => {
          setPalcoModalTickets(null);
          handleOpenPassModal(ticket);
        }}
        canRename={canRename}
        canUpgrade={canUpgrade}
        pendingUpgradeFor={id => pendingUpgradeFor(id)?.toTierName}
        onRename={ticket => setRenameTicket(ticket)}
        onUpgrade={ticket => setUpgradeTicket(ticket)}
      />

      <TicketUpgradeModal
        isOpen={!!upgradeTicket}
        onClose={() => setUpgradeTicket(null)}
        ticket={upgradeTicket}
        eventConfig={eventConfig}
        bankAccounts={bankAccounts}
        currentUser={currentUser}
        pendingUpgrade={upgradeTicket ? pendingUpgradeFor(upgradeTicket.id) : undefined}
        onUpgradeChanged={handleUpgradeChanged}
        onUpgraded={handleUpgraded}
      />

      <GroupGuestsModal
        isOpen={!!groupGuestsBatch}
        onClose={() => setGroupGuestsBatch(null)}
        tickets={groupGuestsBatch ? userTickets.filter(t => t.groupBatchId === groupGuestsBatch) : []}
        editable={namesWindowOpen}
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
        onOpenPass={handleOpenPassModal}
      />

      <CompanionRenameModal
        isOpen={!!renameTicket}
        onClose={() => setRenameTicket(null)}
        ticket={renameTicket}
        onRenamed={handleRenamed}
      />

      <CityBlogPostModal post={openBlogPost} onClose={() => setOpenBlogPost(null)} />
    </div>
  );
};
