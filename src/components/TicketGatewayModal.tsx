import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  ShieldCheck, 
  Lock, 
  Sparkles, 
  QrCode, 
  CheckCircle2, 
  ArrowRight, 
  UserCheck, 
  Download,
  Copy,
  Clock,
  AlertCircle,
  MessageCircle,
  ZoomIn,
  Crown,
  Hourglass,
  Gift,
  Coins,
  Zap,
  Banknote,
  MapPin,
  ChevronDown,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount, PurchasedTicket, CompanionData, EventConfig, BankAccount, CashPoint, TierAvailability } from '../types';
import {
  savePurchasedTicket,
  savePalcoPurchase,
  getTierSoldQuantity,
  getBankAccounts,
  getCashPoints,
  CASH_EXPIRY_HOURS,
  cashDeadline,
  validateAccessCode,
  OWN_REFERRAL_MESSAGE,
  getMyPaymentReference,
  getTierAvailability,
  joinWaitlist,
  leaveWaitlist,
  checkPromoCode,
  redeemPromoSaldo,
  PromoCheck,
  getAutoPromos,
  AutoPromo,
} from '../utils/api';
import { SmartImage } from './SmartImage';
import { sound } from '../utils/soundEngine';
import { buildWhatsAppProofLink } from '../utils/whatsapp';
import { formatMoney, formatPhaseDate } from '../utils/money';
import { DlocalGoWidget, DocumentType } from './DlocalGoWidget';
import { Skeleton } from './Skeleton';
import { groupTitle, isGrupal } from '../utils/groupKind';

const DOCUMENT_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: 'CI', label: 'Cédula' },
  { value: 'PASSPORT', label: 'Pasaporte' },
  { value: 'RUC', label: 'RUC' },
  { value: 'OTRO', label: 'Otro' },
];

const DEFAULT_TIERS: EventConfig['ticketTiers'] = [
  { id: 'VIP', name: 'Pase Ritual VIP 403', price: 150 },
  { id: 'IMMERSIVE', name: 'Experiencia Inmersiva Arconte', price: 260 },
];

// "2×1", "−15%", "−$2" para mostrar una promoción automática.
const autoPromoLabel = (p: { kind: string; value?: number }) =>
  p.kind === 'two_for_one' ? '2×1' : p.kind === 'percent' ? `−${p.value}%` : `−$${p.value}`;

const formatPromoEnd = (iso: string) =>
  new Date(iso).toLocaleString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

interface TicketGatewayModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  onTicketPurchased: (ticket: PurchasedTicket) => void;
  /** Se dispara ADEMÁS de onTicketPurchased cuando la compra es un Palco
   * (varias filas/QRs de una sola vez) — trae las filas completas, incluida
   * la del titular. Opcional: si no se pasa, esas filas aparecerán solas
   * la próxima vez que se recargue la lista de entradas. */
  onGroupPurchased?: (tickets: PurchasedTicket[]) => void;
  initialQuantity?: number;
  initialTier?: string;
  ticketTiers?: EventConfig['ticketTiers'];
  /** Moneda del evento (COP, USD, MXN...) — define cómo se muestran y
   * registran los precios de este pase. */
  currency?: string;
  eventId?: string;
  /** true = esta es la 2da compra (agregar acompañante a una entrada ya
   * comprada por separado). Fuerza quantity=1 y siempre pide los datos del
   * acompañante — así esa entrada extra queda atribuida a alguien, sin
   * poder saltarse el requisito comprando "solo" una segunda vez. */
  forceCompanionMode?: boolean;
  /** % de recargo que se suma SOLO al pagar con tarjeta (configurado por
   * evento desde King). 0/undefined = sin recargo. */
  cardFeePercent?: number;
  /** Código de premio que ya escribió en su cuenta — se aplica solo. */
  initialPromoCode?: string;
  /** Se llama al canjear un código de Saldo 403 (para refrescar la cuenta). */
  onSaldoRedeemed?: () => void;
}

export const TicketGatewayModal: React.FC<TicketGatewayModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onTicketPurchased,
  onGroupPurchased,
  initialQuantity = 1,
  initialTier,
  ticketTiers = DEFAULT_TIERS,
  currency = 'USD',
  eventId,
  forceCompanionMode = false,
  cardFeePercent = 0,
  initialPromoCode,
  onSaldoRedeemed,
}) => {
  const [tier, setTier] = useState<string>(initialTier ?? ticketTiers[0]?.id ?? 'VIP');
  const [quantity, setQuantity] = useState<1 | 2 | 3>(forceCompanionMode ? 1 : (initialQuantity as 1 | 2 | 3));
  // Código unificado — puede ser de Arconte (10% descuento) o de Referido
  // (5% descuento) — el servidor detecta cuál es.
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [promoCodeType, setPromoCodeType] = useState<'promoter' | 'referral' | null>(null);
  const promoDiscountRate = promoCodeType === 'promoter' ? 0.10 : promoCodeType === 'referral' ? 0.05 : 0;

  // Saldo 403 — crédito interno del Programa de Referidos. Puede cubrir
  // parte o todo el total, y se puede combinar con un código de Arconte o
  // Referido de OTRA persona en la misma compra.
  // Código de premio (2×1, descuento $ o %, Saldo 403) — no se combina
  // con el de Arconte / Referido.
  const [prize, setPrize] = useState<PromoCheck | null>(null);
  // Promociones automáticas (sin código) activadas en King, ej. 2×1 en Nobleza.
  const [autoPromos, setAutoPromos] = useState<AutoPromo[]>([]);
  useEffect(() => {
    if (!isOpen || !eventId) return;
    let alive = true;
    getAutoPromos(eventId).then(list => {
      if (alive) setAutoPromos(list);
    });
    return () => {
      alive = false;
    };
  }, [isOpen, eventId]);
  const [redeemingSaldo, setRedeemingSaldo] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState('');
  // Saldo recién canjeado aquí mismo (hasta que la cuenta se refresque).
  const accountSaldo = currentUser.referralData?.saldo403 ?? 0;
  const [extraSaldo, setExtraSaldo] = useState(0);
  useEffect(() => {
    setExtraSaldo(0);
  }, [accountSaldo]);
  const availableSaldo403 = accountSaldo + extraSaldo;
  const [useSaldo403, setUseSaldo403] = useState(false);

  // Cuando se fuerza el modo acompañante, siempre se piden sus datos (no
  // depende de la cantidad, que aquí siempre es 1: esta entrada extra ES
  // la del acompañante).
  const requiresCompanionData = forceCompanionMode || quantity >= 2;
  const requiresCompanion2Data = !forceCompanionMode && quantity === 3;

  // Palco: se detecta por el tier seleccionado. En modo Palco no aplica la
  // selección de cantidad (1 o 2) ni el formulario de un solo acompañante —
  // el "grupo" completo se arma abajo con un nombre por persona.
  const activeTiersForPalco = ticketTiers.length > 0 ? ticketTiers : DEFAULT_TIERS;
  const selectedTierForPalco = activeTiersForPalco.find(t => t.id === tier) ?? activeTiersForPalco[0];
  const isPalco = !forceCompanionMode && !!selectedTierForPalco?.isGroupTier;
  const groupSize = isPalco && selectedTierForPalco.groupSize && selectedTierForPalco.groupSize > 0
    ? selectedTierForPalco.groupSize
    : 1;

  // Al cambiar a un tier de Palco (o cambiar su tamaño), se ajusta la
  // cantidad de campos de nombre a llenar (groupSize - 1 acompañantes).
  useEffect(() => {
    if (!isPalco) {
      if (palcoNames.length) setPalcoNames([]);
      return;
    }
    const needed = Math.max(0, groupSize - 1);
    setPalcoNames(prev => {
      if (prev.length === needed) return prev;
      const next = prev.slice(0, needed);
      while (next.length < needed) next.push('');
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPalco, groupSize]);

  React.useEffect(() => {
    if (isOpen) {
      sound.playModalOpen();
    }
  }, [isOpen]);

  const handleClose = () => {
    sound.playModalClose();
    onClose();
  };

  // Datos del acompañante — solo se piden si quantity >= 2. Simplificado a
  // solo nombre completo e Instagram (nada de documento/correo/teléfono).
  const [companion, setCompanion] = useState<CompanionData>({
    fullName: '',
    instagram: '',
  });
  // Datos del SEGUNDO acompañante — solo aplica cuando quantity === 3.
  const [companion2, setCompanion2] = useState<CompanionData>({
    fullName: '',
    instagram: '',
  });

  // Palco: precio fijo por un paquete de varias personas. Solo se pide el
  // nombre completo de cada acompañante (nada de correo/teléfono/IG) — cada
  // uno recibe su propia entrada con su propio QR al comprar.
  const [palcoNames, setPalcoNames] = useState<string[]>([]);

  // Cuentas bancarias configuradas para este evento — el comprador elige
  // cuál le facilita más (ya no es una sola cuenta fija para todos).
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>('');
  // Para volver a pedir las cuentas si no cargaron (botón "Reintentar").
  const [accountsRetry, setAccountsRetry] = useState(0);
  // Locales donde se puede pagar en efectivo (King → Eventos). Sin locales
  // activos, el botón "Efectivo" no aparece.
  const [cashPoints, setCashPoints] = useState<CashPoint[]>([]);
  const [selectedCashPointId, setSelectedCashPointId] = useState<string>('');
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [copied, setCopied] = useState(false);
  // Banco DESDE el que transfiere el comprador (Pichincha se acredita más
  // rápido que un interbancario) — King lo muestra en cada compra.
  // Referencia única del comprador para la descripción de la transferencia.
  const [paymentReference, setPaymentReference] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'ref' | 'amount' | null>(null);
  // Filas de una compra por transferencia de varias personas (para
  // reflejar el comprobante en todas al subirlo).
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedTicket, setCompletedTicket] = useState<PurchasedTicket | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'transfer' | 'card' | 'cash'>('transfer');
  // Pago con tarjeta solo en compras de 2 o más entradas juntas (o Palco).
  // Una sola entrada — incluida la del acompañante comprada aparte — va
  // solo por transferencia. El servidor (dlocalgo-create-payment) aplica
  // la misma regla.
  const cardAllowed = isPalco ? groupSize >= 2 : !forceCompanionMode && quantity >= 2;

  // Si se abre desde "se liberó tu cupo" (lista de espera), arranca en esa
  // localidad.
  useEffect(() => {
    if (isOpen && initialTier) setTier(initialTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTier]);

  // Al abrir desde una promoción (ej. "Quiero el 2×1") llega con 2 entradas.
  useEffect(() => {
    if (isOpen && !forceCompanionMode && initialQuantity && initialQuantity > 1) {
      setQuantity(initialQuantity as 1 | 2 | 3);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialQuantity]);

  // Cupos disponibles de la localidad elegida (solo si tiene aforo) y el
  // estado de quien compra en su lista de espera.
  const [availability, setAvailability] = useState<TierAvailability | null>(null);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const seatsRequestedNow = isPalco ? groupSize : quantity;
  // También se consulta si está marcada agotada: quien tiene un pase de
  // compra de King puede comprarla igual.
  const tierHasCapacity = !!(
    (selectedTierForPalco?.capacity && selectedTierForPalco.capacity > 0) || selectedTierForPalco?.soldOut
  );
  useEffect(() => {
    if (!isOpen || !eventId || !tierHasCapacity) {
      setAvailability(null);
      return;
    }
    let cancelled = false;
    getTierAvailability(eventId, tier).then(av => {
      if (!cancelled) setAvailability(av);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, eventId, tier, tierHasCapacity]);
  // Agotada a mano desde King (sin lista de espera).
  const hasPass = (availability?.pass ?? 0) >= seatsRequestedNow;
  const manualSoldOut = !!activeTiersForPalco.find(t => t.id === tier)?.soldOut && !hasPass;
  const soldOutForMe =
    !hasPass &&
    (manualSoldOut ||
      (!!availability && availability.available !== null && availability.available < seatsRequestedNow));

  // Si la localidad elegida está agotada, arranca en la primera disponible.
  useEffect(() => {
    // Si se abrió para una localidad concreta (pase de King, lista de
    // espera), no se cambia: el pase puede permitirla aunque esté agotada.
    if (!isOpen || !manualSoldOut || initialTier) return;
    const firstOpen = activeTiersForPalco.find(t => !t.soldOut);
    if (firstOpen) setTier(firstOpen.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Compra en pasos: Entrada → Personas (si hay acompañantes o Palco) → Pago.
  const needsPeopleStep = isPalco ? groupSize > 1 : requiresCompanionData;
  const steps: { key: 'entrada' | 'personas' | 'pago'; label: string }[] = [
    { key: 'entrada', label: 'Entrada' },
    ...(needsPeopleStep ? [{ key: 'personas' as const, label: 'Personas' }] : []),
    { key: 'pago', label: 'Pago' },
  ];
  const [stepIndex, setStepIndex] = useState(0);
  const safeStepIndex = Math.min(stepIndex, steps.length - 1);
  const currentStep = steps[safeStepIndex].key;
  const isLastStep = safeStepIndex === steps.length - 1;
  const scrollRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) setStepIndex(0);
  }, [isOpen]);

  const goToStep = (index: number) => {
    setStepIndex(index);
    setErrorMsg('');
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Palco: los nombres son opcionales al comprar (se llenan después desde la
  // cuenta, hasta 3 días antes del evento). Si escribe uno, que sea completo.
  const palcoBadNameIdx = () => palcoNames.findIndex(n => !!n.trim() && n.trim().split(/\s+/).length < 2);
  const palcoFinalNames = () =>
    palcoNames.map((n, i) => n.trim().replace(/\s+/g, ' ') || `Acompañante ${i + 1} de ${currentUser.fullName}`);

  // Mismas reglas que al pagar, pero revisadas al pasar de paso.
  const validatePeople = (): string | null => {
    if (isPalco) {
      const badIdx = palcoBadNameIdx();
      if (badIdx !== -1) return `Escribe nombre y apellido de la persona ${badIdx + 2}, o déjalo vacío y lo llenas después.`;
      return null;
    }
    if (requiresCompanionData && (!companion.fullName || !companion.instagram)) {
      return 'Por favor completa todos los datos obligatorios de tu acompañante.';
    }
    if (requiresCompanion2Data && (!companion2.fullName || !companion2.instagram)) {
      return 'Por favor completa todos los datos obligatorios de tu segundo acompañante.';
    }
    return null;
  };

  const goNext = () => {
    if (currentStep === 'entrada' && soldOutForMe) {
      setErrorMsg(manualSoldOut ? 'Esa localidad está agotada. Elige otra.' : 'Esa localidad está agotada. Únete a la lista de espera o elige otra.');
      sound.playGlitch();
      return;
    }
    if (currentStep === 'personas') {
      const err = validatePeople();
      if (err) {
        setErrorMsg(err);
        sound.playGlitch();
        return;
      }
    }
    sound.playClick();
    goToStep(safeStepIndex + 1);
  };

  const handleJoinWaitlist = async () => {
    if (!eventId) return;
    sound.playClick();
    setWaitlistBusy(true);
    const res = await joinWaitlist(eventId, tier, seatsRequestedNow);
    setWaitlistBusy(false);
    if (res.data) {
      setAvailability(res.data);
      setErrorMsg('');
      sound.playSuccess();
    } else {
      setErrorMsg(res.error || 'No se pudo unir a la lista de espera.');
      sound.playGlitch();
      const av = await getTierAvailability(eventId, tier);
      if (av) setAvailability(av);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!eventId) return;
    sound.playClick();
    setWaitlistBusy(true);
    await leaveWaitlist(eventId, tier);
    const av = await getTierAvailability(eventId, tier);
    setWaitlistBusy(false);
    setAvailability(av);
  };
  useEffect(() => {
    if (!cardAllowed && paymentMethod === 'card') setPaymentMethod('transfer');
  }, [cardAllowed, paymentMethod]);
  const [cardPendingTicket, setCardPendingTicket] = useState<PurchasedTicket | null>(null);
  // Cuando la compra con tarjeta es un Palco, aquí quedan las N filas
  // (titular + acompañantes) para avisarle al padre una vez que dLocal Go
  // aprueba el pago.
  const [cardPendingGroupTickets, setCardPendingGroupTickets] = useState<PurchasedTicket[] | undefined>(undefined);
  // dLocal Go exige el documento del titular de la tarjeta (esto no lo
  // pedía Payphone) — se captura aquí, aparte del perfil del usuario, y
  // solo se usa para esta transacción puntual.
  const [cardDocType, setCardDocType] = useState<DocumentType>('CI');
  const [cardDocNumber, setCardDocNumber] = useState('');
  const [cardApproved, setCardApproved] = useState(false);

  useEffect(() => {
    if (!isOpen || !eventId) return;
    let alive = true;
    setLoadingAccounts(true);
    getBankAccounts(eventId)
      .then(accounts => {
        if (!alive) return;
        setBankAccounts(accounts);
        setSelectedBankAccountId(prev => prev || accounts[0]?.id || '');
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingAccounts(false);
      });
    getCashPoints(eventId)
      .then(points => {
        if (!alive) return;
        setCashPoints(points);
        setSelectedCashPointId(prev => (points.some(p => p.id === prev) ? prev : points[0]?.id || ''));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isOpen, eventId, accountsRetry]);
  // Si el evento se queda sin locales, vuelve a transferencia.
  useEffect(() => {
    if (cashPoints.length === 0 && paymentMethod === 'cash') setPaymentMethod('transfer');
  }, [cashPoints.length, paymentMethod]);

  useEffect(() => {
    if (!isOpen || paymentReference) return;
    let cancelled = false;
    getMyPaymentReference().then(ref => {
      if (!cancelled && ref) setPaymentReference(ref);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, paymentReference]);

  const copyText = (text: string, field: 'ref' | 'amount') => {
    sound.playClick();
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    });
  };

  // Si ya usó un código de Arconte o de Referido válido al REGISTRARSE, se
  // lo aplicamos solo aquí — no tiene que volver a escribirlo al comprar.
  // Igual se revalida contra la base (pudo haber sido dado de baja o
  // agotado desde que se registró).
  const [autoAppliedCode, setAutoAppliedCode] = useState(false);

  useEffect(() => {
    if (!isOpen || promoApplied || initialPromoCode) return;
    const code = (currentUser.referredByPromoterCode || currentUser.referredByReferralCode)?.trim();
    if (!code) return;

    let cancelled = false;
    validateAccessCode(code).then(result => {
      if (cancelled || !result.valid) return;
      setPromoCode(code);
      setPromoApplied(true);
      setPromoCodeType(result.type);
      setAutoAppliedCode(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentUser.referredByPromoterCode, currentUser.referredByReferralCode]);

  const selectedBankAccount = bankAccounts.find(a => a.id === selectedBankAccountId);
  const selectedCashPoint = cashPoints.find(p => p.id === selectedCashPointId);

  const handleCopyAccount = () => {
    if (!selectedBankAccount) return;
    sound.playClick();
    navigator.clipboard?.writeText(selectedBankAccount.accountNumber).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const activeTiers = ticketTiers.length > 0 ? ticketTiers : DEFAULT_TIERS;
  const selectedTierData = activeTiers.find(t => t.id === tier) ?? activeTiers[0];
  // La localidad más cara se distingue con un acento dorado + corona — "no
  // todos entran" también se nota al elegir el pase, no solo al pagarlo.
  // Solo si hay más de una localidad (si es una sola, no hay jerarquía que mostrar).
  const maxTierPrice = activeTiers.length > 1 ? Math.max(...activeTiers.map(t => t.price)) : -1;
  const currentTierInfo = {
    name: selectedTierData.name,
    price: selectedTierData.price,
  };
  // El precio de un Palco ya es el del paquete completo — no se multiplica
  // por cantidad de personas.
  const subtotal = currentTierInfo.price * (isPalco ? 1 : quantity);
  // Código de premio: ¿aplica a esta localidad / cantidad?
  // Promoción automática de esta localidad (si la hay y aún no la usó).
  const autoPromoApplies = (p: AutoPromo, tierId: string) =>
    p.availableForMe &&
    (!p.tierIds.length || p.tierIds.includes(tierId)) &&
    !(p.kind === 'two_for_one' && (isPalco || forceCompanionMode));
  const autoForTier = autoPromos.find(p => autoPromoApplies(p, tier)) ?? null;
  // Se usa sola si no escribió otro código (o si el de Arconte se puso
  // solo al registrarse: la promoción vale más y no se combinan).
  const usingAuto = !prize && !!autoForTier && (!promoApplied || autoAppliedCode);
  const activePrize: PromoCheck | null =
    prize ?? (usingAuto && autoForTier ? { valid: true, ...autoForTier } : null);

  const prizeKindOk = !!activePrize && activePrize.kind !== 'saldo';
  const prizeTierOk =
    prizeKindOk &&
    (!activePrize!.tierIds?.length || activePrize!.tierIds.includes(tier)) &&
    !(activePrize!.kind === 'two_for_one' && (isPalco || forceCompanionMode));
  const prizeNeedsSecond = prizeTierOk && activePrize!.kind === 'two_for_one' && quantity < 2;
  const prizeDiscount =
    !prizeTierOk || prizeNeedsSecond
      ? 0
      : Math.round(
          (activePrize!.kind === 'two_for_one'
            ? currentTierInfo.price
            : activePrize!.kind === 'fixed'
              ? Math.min(activePrize!.value ?? 0, subtotal * 0.9)
              : (subtotal * Math.min(activePrize!.value ?? 0, 90)) / 100) * 100
        ) / 100;
  // Un solo descuento por compra: el premio / promoción, o el de Arconte.
  const arconteActive = promoApplied && prizeDiscount === 0;
  const discountAmount = prizeDiscount > 0 ? prizeDiscount : promoApplied ? subtotal * promoDiscountRate : 0;
  const totalAfterDiscount = subtotal - discountAmount;
  // Saldo 403 aplicado — nunca más de lo que queda por pagar.
  const saldoToApply = useSaldo403 ? Math.min(availableSaldo403, totalAfterDiscount) : 0;
  // Lo que realmente hay que pagar con transferencia o tarjeta — puede ser
  // 0 si el Saldo 403 cubre el total completo.
  const amountDue = Math.max(0, totalAfterDiscount - saldoToApply);
  const fullyCoveredBySaldo = totalAfterDiscount > 0 && amountDue <= 0.009;

  // Recargo por pago con tarjeta — SOLO aplica si de verdad se va a cobrar
  // algo por tarjeta (nunca en transferencia, nunca si el Saldo 403 ya
  // cubrió todo). Se calcula sobre lo que realmente queda por pagar.
  const cardFeeRate = (cardFeePercent || 0) / 100;
  const cardFeeAmount =
    paymentMethod === 'card' && !fullyCoveredBySaldo && cardFeeRate > 0 ? amountDue * cardFeeRate : 0;
  const amountDueWithCardFee = amountDue + cardFeeAmount;

  const [checkingPromo, setCheckingPromo] = useState(false);

  const applyCode = async (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    setCheckingPromo(true);
    setRedeemMsg('');
    const result = await validateAccessCode(code);
    if (result.ownCode) {
      setCheckingPromo(false);
      setPromoApplied(false);
      setPromoCodeType(null);
      setPrize(null);
      setErrorMsg(OWN_REFERRAL_MESSAGE);
      sound.playGlitch();
      return;
    }
    if (result.valid) {
      setCheckingPromo(false);
      setPrize(null);
      setPromoApplied(true);
      setPromoCodeType(result.type);
      sound.playSuccess();
      setErrorMsg('');
      return;
    }
    // No es de Arconte / Referido: ¿es un código de premio?
    const p = await checkPromoCode(code, eventId);
    setCheckingPromo(false);
    setPromoApplied(false);
    setPromoCodeType(null);
    if (p.valid) {
      setPrize(p);
      sound.playSuccess();
      setErrorMsg('');
    } else {
      setPrize(null);
      setErrorMsg(p.message || 'Código no reconocido o expirado');
      sound.playGlitch();
    }
  };

  const handleApplyPromo = async () => {
    sound.playClick();
    await applyCode(promoCode);
  };

  // Código traído desde la cuenta ("¿Tienes un código de premio?").
  useEffect(() => {
    if (!isOpen || !initialPromoCode) return;
    setAutoAppliedCode(false);
    setPromoCode(initialPromoCode);
    applyCode(initialPromoCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPromoCode]);

  const handleRedeemSaldo = async () => {
    if (!prize?.code) return;
    sound.playClick();
    setRedeemingSaldo(true);
    const res = await redeemPromoSaldo(prize.code);
    setRedeemingSaldo(false);
    if (res.error) {
      setErrorMsg(res.error);
      sound.playGlitch();
      return;
    }
    sound.playSuccess();
    setExtraSaldo(prev => prev + (res.added ?? 0));
    setUseSaldo403(true);
    setRedeemMsg(`Listo: se sumaron ${formatMoney(res.added ?? 0, currency)} a tu Saldo 403 y ya se aplican a esta compra.`);
    setPrize(null);
    setPromoCode('');
    onSaldoRedeemed?.();
  };

  // waWindow: pestaña abierta en el mismo toque del botón (si se abre
  // después de esperar al servidor, el navegador la bloquea). Al registrar
  // la compra se manda ahí a WhatsApp con los datos ya escritos.
  const handleProcessPayment = async (e: React.FormEvent, waWindow?: Window | null) => {
    e.preventDefault();
    setErrorMsg('');

    if (requiresCompanionData && !isPalco) {
      if (!companion.fullName || !companion.instagram) {
        setErrorMsg('Por favor completa todos los datos obligatorios de tu acompañante.');
        sound.playGlitch();
        return;
      }
    }

    if (requiresCompanion2Data && !isPalco) {
      if (!companion2.fullName || !companion2.instagram) {
        setErrorMsg('Por favor completa todos los datos obligatorios de tu segundo acompañante.');
        sound.playGlitch();
        return;
      }
    }

    if (isPalco) {
      const badIdx = palcoBadNameIdx();
      if (badIdx !== -1) {
        setErrorMsg(`Escribe nombre y apellido de la persona ${badIdx + 2}, o déjalo vacío y lo llenas después.`);
        sound.playGlitch();
        return;
      }
    }

    // Aforo máximo por localidad (0 o sin valor = sin límite). En Palco se
    // cuenta el grupo completo (groupSize personas), no solo 1 o 2.
    const seatsRequested = isPalco ? groupSize : quantity;
    if (eventId && selectedTierData.capacity && selectedTierData.capacity > 0) {
      // Con el SQL nuevo: cupos reales para quien compra (descuenta los
      // reservados por la lista de espera para otros).
      const av = await getTierAvailability(eventId, tier);
      if (av && av.available !== null) {
        setAvailability(av);
        if (av.available < seatsRequested) {
          setErrorMsg(
            av.available === 0
              ? `La localidad "${currentTierInfo.name}" está agotada. Únete a la lista de espera y te avisamos por correo si se libera un cupo.`
              : `Solo quedan ${av.available} entrada${av.available === 1 ? '' : 's'} de "${currentTierInfo.name}".`
          );
          sound.playGlitch();
          return;
        }
      }
    }
    if (eventId && selectedTierData.capacity && selectedTierData.capacity > 0 && !availability) {
      const sold = await getTierSoldQuantity(eventId, tier);
      if (sold + seatsRequested > selectedTierData.capacity) {
        const remaining = Math.max(0, selectedTierData.capacity - sold);
        setErrorMsg(
          remaining === 0
            ? `La localidad "${currentTierInfo.name}" ya está agotada.`
            : `Solo quedan ${remaining} entrada${remaining === 1 ? '' : 's'} de "${currentTierInfo.name}".`
        );
        sound.playGlitch();
        return;
      }
    }

    const codeUsedFields = {
      promoterCodeUsed: arconteActive && promoCodeType === 'promoter' ? promoCode.trim().toUpperCase() : undefined,
      referralCodeUsed: arconteActive && promoCodeType === 'referral' ? promoCode.trim().toUpperCase() : undefined,
      promoCodeUsed: prizeDiscount > 0 && activePrize?.code ? activePrize.code : undefined,
      saldo403Applied: saldoToApply > 0 ? saldoToApply : undefined,
    };

    // Si el Saldo 403 cubre el total completo, no hay nada que transferir
    // ni tarjeta que cobrar — la compra queda válida de inmediato.
    if (fullyCoveredBySaldo) {
      sound.playClick();
      setIsProcessing(true);

      const primaryFields = {
        userId: currentUser.id,
        buyerName: currentUser.fullName,
        buyerEmail: currentUser.email,
        ticketTier: tier,
        tierName: currentTierInfo.name,
        quantity: isPalco ? 1 : quantity,
        unitPrice: currentTierInfo.price,
        discountApplied: discountAmount,
        totalPrice: totalAfterDiscount,
        currency,
        ...codeUsedFields,
        qrPayload: 'PENDING_SERVER_QR',
        companion: requiresCompanionData && !isPalco ? companion : undefined,
        companion2: requiresCompanion2Data && !isPalco ? companion2 : undefined,
        status: 'valid' as const,
      };

      const { newTicket, groupTickets, error } = isPalco
        ? await (async () => {
            const res = await savePalcoPurchase(primaryFields, palcoFinalNames(), eventId);
            const primary = res.data?.find(t => t.isGroupPrimary) ?? res.data?.[0];
            return { newTicket: primary, groupTickets: res.data, error: res.error };
          })()
        : await (async () => {
            const res = await savePurchasedTicket(primaryFields, eventId);
            return { newTicket: res.data, groupTickets: res.groupTickets, error: res.error };
          })();

      setIsProcessing(false);

      if (!newTicket) {
        sound.playGlitch();
        setErrorMsg(error || 'No se pudo procesar tu compra con Saldo 403. Intenta de nuevo.');
        return;
      }

      sound.playSuccess();
      onTicketPurchased(newTicket);
      if (groupTickets && onGroupPurchased) onGroupPurchased(groupTickets);
      setCompletedTicket(newTicket);
      setCardApproved(true); // reutiliza la pantalla "pago aprobado" — ya está activa
      try {
        confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 }, colors: ['#f3e7cf', '#a08d6f', '#e8cf8f', '#331413'] });
      } catch {
        // Fallback
      }
      return;
    }

    // El pago con tarjeta tiene su propio flujo (el widget de dLocal Go),
    // no pasa por el diálogo de "ya transferí" ni por bankAccountId.
    if (paymentMethod === 'card') {
      if (!cardAllowed) {
        setErrorMsg('El pago con tarjeta está disponible desde 2 entradas. Para 1 entrada usa transferencia.');
        sound.playGlitch();
        return;
      }
      if (!cardDocNumber.trim()) {
        setErrorMsg('Ingresa tu número de documento para pagar con tarjeta.');
        sound.playGlitch();
        return;
      }

      sound.playClick();
      setIsProcessing(true);

      const cardFields = {
        userId: currentUser.id,
        buyerName: currentUser.fullName,
        buyerEmail: currentUser.email,
        ticketTier: tier,
        tierName: currentTierInfo.name,
        quantity: isPalco ? 1 : quantity,
        unitPrice: currentTierInfo.price,
        discountApplied: discountAmount,
        totalPrice: amountDueWithCardFee,
        currency,
        ...codeUsedFields,
        qrPayload: 'PENDING_SERVER_QR',
        companion: requiresCompanionData && !isPalco ? companion : undefined,
        companion2: requiresCompanion2Data && !isPalco ? companion2 : undefined,
        status: 'pending_verification' as const,
      };

      const { pendingTicket, groupTickets, pendingError } = isPalco
        ? await (async () => {
            const res = await savePalcoPurchase(cardFields, palcoFinalNames(), eventId);
            const primary = res.data?.find(t => t.isGroupPrimary) ?? res.data?.[0];
            return { pendingTicket: primary, groupTickets: res.data, pendingError: res.error };
          })()
        : await (async () => {
            const res = await savePurchasedTicket(cardFields, eventId);
            return { pendingTicket: res.data, groupTickets: res.groupTickets, pendingError: res.error };
          })();

      setIsProcessing(false);

      if (!pendingTicket) {
        sound.playGlitch();
        setErrorMsg(pendingError || 'No se pudo iniciar el pago. Intenta de nuevo.');
        return;
      }

      setCardPendingTicket(pendingTicket);
      setCardPendingGroupTickets(groupTickets);
      return;
    }

    // Efectivo: la compra queda reservada (aparta el cupo) y se paga en uno
    // de los locales habilitados dentro de 24 h. Se activa cuando el local
    // o King la aprueban.
    if (paymentMethod === 'cash') {
      if (!selectedCashPoint) {
        setErrorMsg('Elige el local donde vas a pagar en efectivo.');
        sound.playGlitch();
        return;
      }
      sound.playClick();
      setIsProcessing(true);

      const cashFields = {
        userId: currentUser.id,
        buyerName: currentUser.fullName,
        buyerEmail: currentUser.email,
        ticketTier: tier,
        tierName: currentTierInfo.name,
        quantity: isPalco ? 1 : quantity,
        unitPrice: currentTierInfo.price,
        discountApplied: discountAmount,
        totalPrice: amountDue,
        currency,
        ...codeUsedFields,
        qrPayload: 'PENDING_SERVER_QR',
        companion: requiresCompanionData && !isPalco ? companion : undefined,
        companion2: requiresCompanion2Data && !isPalco ? companion2 : undefined,
        status: 'pending_verification' as const,
        cashPointId: selectedCashPoint.id,
      };

      const { newTicket, groupTickets, error } = isPalco
        ? await (async () => {
            const res = await savePalcoPurchase(cashFields, palcoFinalNames(), eventId);
            const primary = res.data?.find(t => t.isGroupPrimary) ?? res.data?.[0];
            return { newTicket: primary, groupTickets: res.data, error: res.error };
          })()
        : await (async () => {
            const res = await savePurchasedTicket(cashFields, eventId);
            return { newTicket: res.data, groupTickets: res.groupTickets, error: res.error };
          })();

      setIsProcessing(false);

      if (!newTicket) {
        sound.playGlitch();
        setErrorMsg(error || 'No se pudo registrar tu reserva. Intenta de nuevo.');
        return;
      }

      sound.playSuccess();
      onTicketPurchased(newTicket);
      if (groupTickets && onGroupPurchased) onGroupPurchased(groupTickets);
      setCompletedTicket(newTicket);
      if (newTicket.paymentReference) setPaymentReference(newTicket.paymentReference);
      return;
    }

    sound.playClick();
    setIsProcessing(true);

    const transferFields = {
      userId: currentUser.id,
      buyerName: currentUser.fullName,
      buyerEmail: currentUser.email,
      ticketTier: tier,
      tierName: currentTierInfo.name,
      quantity: isPalco ? 1 : quantity,
      unitPrice: currentTierInfo.price,
      discountApplied: discountAmount,
      totalPrice: amountDue,
      currency,
      ...codeUsedFields,
      // El valor real y seguro del QR lo genera el servidor (un trigger en
      // Supabase con un token aleatorio) — esto es solo un valor temporal
      // que la base de datos reemplaza antes de guardar.
      qrPayload: 'PENDING_SERVER_QR',
      companion: requiresCompanionData && !isPalco ? companion : undefined,
      companion2: requiresCompanion2Data && !isPalco ? companion2 : undefined,
      status: 'pending_verification' as const,
      bankAccountId: selectedBankAccountId || undefined,
    };

    const { newTicket, groupTickets, error } = isPalco
      ? await (async () => {
          const res = await savePalcoPurchase(transferFields, palcoFinalNames(), eventId);
          const primary = res.data?.find(t => t.isGroupPrimary) ?? res.data?.[0];
          return { newTicket: primary, groupTickets: res.data, error: res.error };
        })()
      : await (async () => {
          const res = await savePurchasedTicket(transferFields, eventId);
          return { newTicket: res.data, groupTickets: res.groupTickets, error: res.error };
        })();

    setIsProcessing(false);

    if (!newTicket) {
      waWindow?.close();
      sound.playGlitch();
      setErrorMsg(error || 'No se pudo procesar el pago. Intenta de nuevo.');
      return;
    }

    sound.playSuccess();
    onTicketPurchased(newTicket);
    if (groupTickets && onGroupPurchased) onGroupPurchased(groupTickets);
    setCompletedTicket(newTicket);

    // WhatsApp con los datos de la compra: solo falta adjuntar la captura.
    const waLink = buildWhatsAppProofLink(newTicket, selectedBankAccount?.bankName);
    if (waWindow && !waWindow.closed) {
      waWindow.location.href = waLink;
    }
    if (newTicket.paymentReference) setPaymentReference(newTicket.paymentReference);

    // Trigger celebration platinum-red confetti
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#f3e7cf', '#a08d6f', '#e8cf8f', '#331413'],
      });
    } catch {
      // Fallback
    }

    // Además del confetti, disparamos una explosión de brasas reutilizando
    // el mismo sistema de partículas del cursor (GlowCursor escucha
    // pointerdown en toda la ventana) — se siente parte del mismo mundo
    // visual, no un efecto de librería genérico aparte.
    try {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.4;
      window.dispatchEvent(
        new PointerEvent('pointerdown', { clientX: cx, clientY: cy, bubbles: true })
      );
    } catch {
      // no crítico
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 20 }}
          className="relative w-full max-w-3xl my-6 bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-800 rounded-2xl shadow-[0_0_60px_rgba(160,141,111,0.25)] text-slate-100 max-h-[92vh] flex flex-col overflow-hidden"
        >
          {/* Top Close Button — siempre visible, fuera del área que hace scroll */}
          <button
            id="ticket-modal-close-btn"
            onClick={handleClose}
            onMouseEnter={() => sound.playHover()}
            className="absolute top-4 right-4 z-20 p-2 text-slate-300 hover:text-slate-100 bg-black/50 hover:bg-black/70 border border-slate-700/70 rounded-full backdrop-blur-sm shadow-[0_0_10px_rgba(0,0,0,0.5)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div ref={scrollRef} className="overflow-y-auto p-5 sm:p-8">
          {!completedTicket ? (
            <div>
              {/* Header */}
              <div className="mb-6 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-2 text-xs font-marcellus text-red-400 tracking-widest uppercase mb-1">
                  <ShieldCheck className="w-4 h-4 text-red-400" />
                  Pago por Transferencia Bancaria
                </div>
                <h3 className="font-marcellus text-xl sm:text-2xl font-bold text-slate-100">
                  {forceCompanionMode ? 'Agregar Entrada de tu Acompañante' : 'Adquisición de Entrada 403'}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  {forceCompanionMode
                    ? <>Ya tienes tu entrada. Completa los datos de quien te acompañará — <strong className="text-slate-200">{currentUser.fullName}</strong> ({currentUser.email})</>
                    : <>Cupo asignado a: <strong className="text-slate-200">{currentUser.fullName}</strong> ({currentUser.email})</>}
                </p>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3 rounded-lg bg-red-950/80 border border-red-500/50 flex items-center gap-2 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Avance de la compra */}
              <ol className="mb-6 flex items-center gap-2" aria-label="Pasos de la compra">
                {steps.map((st, i) => {
                  const done = i < safeStepIndex;
                  const active = i === safeStepIndex;
                  return (
                    <li key={st.key} className="flex items-center gap-2 flex-1 last:flex-none">
                      <button
                        type="button"
                        disabled={!done || !!cardPendingTicket}
                        onClick={() => goToStep(i)}
                        aria-current={active ? 'step' : undefined}
                        className="flex items-center gap-2 disabled:cursor-default"
                      >
                        <span
                          className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[11px] font-bold border transition-all ${
                            active
                              ? 'bg-wine border-gold text-cream shadow-[0_0_14px_rgba(212,175,55,0.35)]'
                              : done
                              ? 'bg-gold/15 border-gold/60 text-gold-soft'
                              : 'bg-black/40 border-slate-700 text-slate-500'
                          }`}
                        >
                          {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : i + 1}
                        </span>
                        <span
                          className={`text-[11px] font-marcellus tracking-widest uppercase ${
                            active ? 'text-cream' : done ? 'text-gold-soft/80' : 'text-slate-500'
                          }`}
                        >
                          {st.label}
                        </span>
                      </button>
                      {i < steps.length - 1 && (
                        <span className={`h-px flex-1 ${done ? 'bg-gold/50' : 'bg-slate-700'}`} />
                      )}
                    </li>
                  );
                })}
              </ol>

              <form
                onSubmit={e => {
                  if (!isLastStep) {
                    e.preventDefault();
                    goNext();
                    return;
                  }
                  handleProcessPayment(e);
                }}
                className="space-y-6"
              >
                {currentStep === 'entrada' && (
                <>
                {/* Step 1: Select Tier — un selector simple; al elegir una
                   entrada se muestra abajo todo su detalle (precio,
                   beneficios, fase de venta). */}
                <div>
                  <label
                    htmlFor="ticket-tier-select"
                    className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-1"
                  >
                    Selecciona tu tipo de entrada
                  </label>
                  {activeTiers.length > 1 && (
                    <p className="mb-2.5 text-[11px] text-[#d8c7a3] flex items-center gap-1.5">
                      <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
                      Toca aquí para ver las {activeTiers.length} localidades disponibles
                    </p>
                  )}
                  <div className="relative">
                  <select
                    id="ticket-tier-select"
                    value={tier}
                    onChange={e => {
                      sound.playClick();
                      setTier(e.target.value);
                    }}
                    className="w-full appearance-none pl-4 pr-28 py-3.5 bg-black/70 border border-[#a08d6f]/60 focus:border-slate-400 rounded-xl text-sm text-slate-100 outline-none transition-all cursor-pointer"
                  >
                    {/* Las agotadas (marcadas en King) van al final y en vino. */}
                    {[...activeTiers].sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut)).map(t => {
                      const promo = autoPromos.find(p => autoPromoApplies(p, t.id));
                      return (
                        <option
                          key={t.id}
                          value={t.id}
                          style={t.soldOut ? { color: '#c25a66', backgroundColor: '#2a0b10' } : undefined}
                        >
                          {t.name} — {t.soldOut ? 'AGOTADO' : formatMoney(t.price, currency)}
                          {promo && !t.soldOut ? ` · ${autoPromoLabel(promo)}` : ''}
                        </option>
                      );
                    })}
                  </select>
                  {/* Flecha visible: que se note que hay más localidades. */}
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[10px] font-marcellus uppercase tracking-wider text-[#d8c7a3]">
                    {activeTiers.length > 1 ? `Ver ${activeTiers.length}` : ''}
                    <ChevronDown className="w-4 h-4" />
                  </span>
                  </div>

                  {autoForTier && (
                    <div className="mt-3 p-3.5 rounded-xl border border-gold/60 bg-gradient-to-r from-gold/15 to-wine/20 flex items-start gap-2.5">
                      <Zap className="w-4 h-4 text-gold shrink-0 mt-0.5" />
                      <div className="text-xs text-cream">
                        <p className="font-marcellus tracking-wider text-gold-soft uppercase text-[11px]">
                          {autoPromoLabel(autoForTier)} activo en {currentTierInfo.name}
                        </p>
                        <p className="mt-0.5 text-slate-200">
                          {autoForTier.kind === 'two_for_one'
                            ? quantity < 2
                              ? 'Elige 2 entradas y paga solo 1.'
                              : `Pagas ${quantity - 1} y entran ${quantity}.`
                            : 'Se descuenta solo al pagar.'}
                          {autoForTier.expiresAt ? ` Hasta el ${formatPromoEnd(autoForTier.expiresAt).replace(/\.$/, '')}.` : ''}
                        </p>
                        {autoForTier.kind === 'two_for_one' && quantity < 2 && !forceCompanionMode && (
                          <button
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setQuantity(2);
                            }}
                            className="mt-2 px-3 py-1.5 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-cream text-[10px] font-marcellus tracking-widest uppercase"
                          >
                            Quiero el 2×1
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedTierData && (
                    <div
                      className={`relative mt-3 p-4 rounded-xl border transition-all ${
                        selectedTierData.price === maxTierPrice && activeTiers.length > 1
                          ? 'border-red-400/60 bg-red-950/40 shadow-[0_0_20px_rgba(176,160,132,0.2)]'
                          : 'border-slate-700 bg-black/40'
                      }`}
                    >
                      {selectedTierData.price === maxTierPrice && activeTiers.length > 1 && (
                        <div
                          title="Localidad exclusiva"
                          className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-red-900/90 border border-red-400/60 flex items-center justify-center shadow-[0_0_12px_rgba(176,160,132,0.5)]"
                        >
                          <Crown className="w-3 h-3 text-red-100" />
                        </div>
                      )}
                      <div className="flex justify-between items-start mb-2">
                        <span className="font-marcellus text-base font-bold text-slate-100">{selectedTierData.name}</span>
                        <span className="font-mono-code text-lg font-bold text-slate-200">
                          {formatMoney(selectedTierData.price, currency)}
                        </span>
                      </div>
                      {selectedTierData.phaseLabel && (
                        <p className="text-[10px] font-mono-code text-amber-400/80 uppercase tracking-wide mb-1">
                          {selectedTierData.phaseLabel}
                          {selectedTierData.phaseStartDate && selectedTierData.phaseEndDate && (
                            <> · {formatPhaseDate(selectedTierData.phaseStartDate)} al {formatPhaseDate(selectedTierData.phaseEndDate)}</>
                          )}
                        </p>
                      )}
                      {selectedTierData.description && (
                        <p className="text-[11px] text-slate-400 leading-relaxed">{selectedTierData.description}</p>
                      )}
                      {selectedTierData.perks && selectedTierData.perks.length > 0 && (
                        <ul className="mt-2 pt-2 border-t border-slate-800/60 space-y-1">
                          {selectedTierData.perks.map((perk, perkIdx) => (
                            <li key={perkIdx} className="flex items-start gap-1.5 text-[11px] text-slate-300">
                              <CheckCircle2 className="w-3 h-3 mt-0.5 text-red-400 shrink-0" />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {manualSoldOut && (
                        <div className="mt-2 pt-2 border-t border-slate-800/60">
                          <p className="text-[11px] font-mono-code font-bold tracking-widest text-red-300 uppercase">
                            Agotado · NO TODOS ENTRAN
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono-code mt-1">Elige otra localidad.</p>
                        </div>
                      )}
                      {!manualSoldOut && availability && availability.available !== null && (
                        <div className="mt-2 pt-2 border-t border-slate-800/60">
                          {availability.waitlistStatus === 'offered' && availability.holdUntil ? (
                            <p className="flex items-start gap-1.5 text-[11px] text-green-300 font-mono-code">
                              <Hourglass className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                Se liberó un cupo para ti. Está reservado hasta las{' '}
                                {new Date(availability.holdUntil).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}.
                              </span>
                            </p>
                          ) : soldOutForMe ? (
                            <div className="space-y-2">
                              <p className="text-[11px] font-mono-code font-bold tracking-widest text-red-300 uppercase">
                                {availability.available === 0 ? 'Agotado · NO TODOS ENTRAN' : `Solo quedan ${availability.available}`}
                              </p>
                              {availability.waitlistStatus === 'waiting' ? (
                                <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black/50 border border-[#a08d6f]/40">
                                  <span className="text-[11px] text-[#d8c7a3] font-mono-code">
                                    Estás #{availability.waitlistPosition ?? '—'} en la lista de espera. Te avisamos por correo.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={handleLeaveWaitlist}
                                    disabled={waitlistBusy}
                                    className="shrink-0 text-[10px] text-slate-400 underline underline-offset-2 hover:text-slate-200 disabled:opacity-50"
                                  >
                                    Salir
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={handleJoinWaitlist}
                                  disabled={waitlistBusy}
                                  className="w-full py-2.5 px-3 rounded-lg border border-[#a08d6f]/60 bg-black/60 text-[#d8c7a3] hover:border-[#d8c7a3] font-marcellus text-[11px] font-bold tracking-widest uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                  <Hourglass className="w-3.5 h-3.5" />
                                  {waitlistBusy ? 'Un momento...' : 'Unirme a la lista de espera'}
                                </button>
                              )}
                              <p className="text-[10px] text-slate-500 font-mono-code">
                                Si se libera un cupo, te lo reservamos 6 horas y te llega un WhatsApp.
                              </p>
                            </div>
                          ) : availability.available <= 10 ? (
                            <p className="text-[11px] font-mono-code text-amber-300/90">
                              Últimos {availability.available} cupos
                            </p>
                          ) : null}
                        </div>
                      )}
                      {isPalco && (
                        <p className="mt-2 pt-2 border-t border-slate-800/60 text-[11px] text-amber-300/90 font-mono-code">
                          {groupTitle(selectedTierForPalco)} para {groupSize} personas — precio fijo por el paquete completo. Cada quien recibe su propia entrada y su propio QR.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Step 2: Quantity (Max 3 rule strictly enforced) — oculto
                   en modo acompañante (esa entrada extra ya es fija: 1 sola)
                   y en modo Palco (el tamaño del grupo lo define la
                   localidad, no se elige aquí). */}
                {!forceCompanionMode && !isPalco && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase">
                        ¿Cuántas entradas?
                      </label>
                      <span className="text-[11px] font-mono-code text-slate-400">
                        Máximo 3 por persona
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex rounded-xl border border-slate-700 overflow-hidden">
                        <button
                          type="button"
                          id="ticket-qty-1-btn"
                          onClick={() => {
                            sound.playClick();
                            setQuantity(1);
                          }}
                          className={`w-16 py-3 font-marcellus font-black text-xl transition-all ${
                            quantity === 1
                              ? 'bg-red-950 text-slate-100 shadow-[0_0_12px_rgba(232,207,143,0.15)]'
                              : 'bg-black/40 text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          1
                        </button>
                        <button
                          type="button"
                          id="ticket-qty-2-btn"
                          onClick={() => {
                            sound.playClick();
                            setQuantity(2);
                          }}
                          className={`w-16 py-3 font-marcellus font-black text-xl border-l border-slate-700 transition-all ${
                            quantity === 2
                              ? 'bg-red-950 text-slate-100 shadow-[0_0_12px_rgba(232,207,143,0.15)]'
                              : 'bg-black/40 text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          2
                        </button>
                        <button
                          type="button"
                          id="ticket-qty-3-btn"
                          onClick={() => {
                            sound.playClick();
                            setQuantity(3);
                          }}
                          className={`w-16 py-3 font-marcellus font-black text-xl border-l border-slate-700 transition-all ${
                            quantity === 3
                              ? 'bg-red-950 text-slate-100 shadow-[0_0_12px_rgba(232,207,143,0.15)]'
                              : 'bg-black/40 text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          3
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-tight">
                        {quantity >= 2
                          ? 'Vas a llenar los datos de tu(s) acompañante(s) una sola vez y pagan todas las entradas juntas.'
                          : '¿Vienes con alguien? Selecciona 2 o 3 para llenar sus datos ahora y comprar de una vez.'}
                      </p>
                    </div>
                  </div>
                )}

                </>
                )}

                {currentStep === 'personas' && (
                <>
                {/* Step 2.5 (Palco): un campo de nombre completo por cada
                   acompañante — nada de correo/teléfono/IG, solo el nombre
                   con el que se identifica su entrada individual. */}
                {isPalco && groupSize > 1 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="p-4 rounded-xl bg-red-950/30 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-marcellus font-bold text-slate-200 pb-1 border-b border-slate-800">
                      <UserCheck className="w-4 h-4 text-red-400" />
                      Personas {isGrupal(selectedTierForPalco) ? 'del grupo' : 'del Palco'} ({groupSize})
                    </div>
                    <p className="text-[11px] text-slate-400 -mt-1">
                      Tú (<strong className="text-slate-200">{currentUser.fullName}</strong>) ya cuentas como la persona 1. Escribe el nombre completo de las {groupSize - 1} personas restantes.
                    </p>
                    <p className="text-[11px] text-[#d8c7a3] -mt-1">
                      ¿Aún no sabes quiénes van? Déjalos vacíos y compra igual: los llenas (nombre e Instagram) desde tu cuenta
                      hasta <strong>3 días antes del evento</strong>.
                    </p>
                    <div className="space-y-2.5">
                      {palcoNames.map((name, idx) => (
                        <div key={idx}>
                          <label className="block text-[11px] font-mono-code text-slate-400 mb-1">
                            Persona {idx + 2} — Nombre completo (opcional)
                          </label>
                          <input
                            type="text"
                            value={name}
                            onChange={e => {
                              const next = [...palcoNames];
                              next[idx] = e.target.value;
                              setPalcoNames(next);
                            }}
                            placeholder="Ej. Mateo Andrés Gómez Reyes"
                            className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* Step 2.5: Companion Details — siempre visible en modo
                   acompañante; si no, solo cuando eligieron quantity>=2.
                   Simplificado a solo nombre completo e Instagram. */}
                {requiresCompanionData && !isPalco && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="p-4 rounded-xl bg-red-950/30 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-marcellus font-bold text-slate-200 pb-1 border-b border-slate-800">
                      <UserCheck className="w-4 h-4 text-red-400" />
                      Datos Obligatorios de tu Acompañante
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-mono-code text-slate-400 mb-1">Nombre Completo *</label>
                        <input
                          type="text"
                          required
                          value={companion.fullName}
                          onChange={e => setCompanion({ ...companion, fullName: e.target.value })}
                          placeholder="Ej. Mateo Gómez"
                          className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono-code text-slate-400 mb-1">Instagram (@usuario) *</label>
                        <input
                          type="text"
                          required
                          value={companion.instagram}
                          onChange={e => setCompanion({ ...companion, instagram: e.target.value })}
                          placeholder="@acompanante"
                          className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Step 2.6: Segundo acompañante — solo cuando quantity=3. */}
                {requiresCompanion2Data && !isPalco && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="p-4 rounded-xl bg-red-950/30 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-xs font-marcellus font-bold text-slate-200 pb-1 border-b border-slate-800">
                      <UserCheck className="w-4 h-4 text-red-400" />
                      Datos Obligatorios de tu Segundo Acompañante
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-mono-code text-slate-400 mb-1">Nombre Completo *</label>
                        <input
                          type="text"
                          required
                          value={companion2.fullName}
                          onChange={e => setCompanion2({ ...companion2, fullName: e.target.value })}
                          placeholder="Ej. Ana Torres"
                          className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono-code text-slate-400 mb-1">Instagram (@usuario) *</label>
                        <input
                          type="text"
                          required
                          value={companion2.instagram}
                          onChange={e => setCompanion2({ ...companion2, instagram: e.target.value })}
                          placeholder="@acompanante2"
                          className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                        />
                      </div>
                    </div>
                  </motion.div>
                )}

                </>
                )}

                {currentStep === 'pago' && (
                <>
                {/* Step 3: Código de Arconte o Referido — si ya se aplicó
                   solo (porque usó uno válido al registrarse), se muestra
                   el aviso en vez del formulario manual. */}
                <div>
                  <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-1.5">
                    ¿Tienes un código?
                  </label>
                  {usingAuto && autoForTier && (
                    <div className="mb-3 p-3 rounded-lg border border-gold/50 bg-gold/10 text-[11px] text-gold-soft flex items-start gap-2">
                      <Zap className="w-4 h-4 shrink-0" />
                      <span>
                        {prizeDiscount > 0
                          ? `${autoPromoLabel(autoForTier)} aplicado solo: −${formatMoney(prizeDiscount, currency)}.`
                          : prizeNeedsSecond
                            ? '2×1 activo: agrega a tu acompañante y pagas solo 1.'
                            : `${autoPromoLabel(autoForTier)} activo en esta localidad.`}
                        {promoApplied && autoAppliedCode && prizeDiscount > 0
                          ? ' No se combina con tu código de Arconte/Referido; te dejamos el que más te conviene.'
                          : ''}
                      </span>
                    </div>
                  )}
                  {usingAuto && prizeNeedsSecond && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setQuantity(2);
                        goToStep(1);
                      }}
                      className="mb-3 px-4 py-2 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-cream text-[11px] font-marcellus tracking-widest uppercase"
                    >
                      Agregar mi entrada gratis
                    </button>
                  )}
                  {autoAppliedCode && promoApplied && !(usingAuto && prizeDiscount > 0) ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-green-400 font-mono-code p-3 rounded-lg bg-green-950/20 border border-green-700/30 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        Descuento aplicado por código de {promoCodeType === 'promoter' ? 'Arconte' : 'Referido'}{' '}
                        <strong className="text-green-300">{promoCode}</strong> (el que usaste al
                        registrarte) — {promoCodeType === 'promoter' ? '10%' : '5%'} de descuento otorgado.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          setAutoAppliedCode(false);
                          setPromoApplied(false);
                          setPromoCodeType(null);
                          setPromoCode('');
                        }}
                        className="text-[11px] text-gold-soft underline underline-offset-4"
                      >
                        ¿Tienes un código de premio? Usar otro código
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-2 max-w-md">
                        <input
                          type="text"
                          value={promoCode}
                          onChange={e => {
                            setPromoCode(e.target.value);
                            setPromoApplied(false);
                            setPromoCodeType(null);
                            setPrize(null);
                          }}
                          placeholder="Arconte, Referido o premio"
                          className="flex-1 px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs font-mono-code uppercase text-slate-100 outline-none"
                        />
                        <button
                          type="button"
                          id="ticket-apply-code-btn"
                          onClick={handleApplyPromo}
                          disabled={checkingPromo}
                          className="px-4 py-2 bg-red-950/80 border border-slate-700 text-slate-200 text-xs font-marcellus font-bold rounded-lg hover:border-slate-400 transition-all disabled:opacity-50"
                        >
                          {checkingPromo ? 'Verificando...' : 'Aplicar'}
                        </button>
                      </div>
                      {arconteActive && (
                        <p className="text-[11px] text-green-400 font-mono-code mt-1.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Código de {promoCodeType === 'promoter' ? 'Arconte' : 'Referido'} aplicado con éxito:{' '}
                          {promoCodeType === 'promoter' ? '10%' : '5%'} de descuento otorgado.
                        </p>
                      )}
                      {prize && prize.kind === 'saldo' && (
                        <div className="mt-2 max-w-md p-3 rounded-lg border border-gold/40 bg-gold/5 flex flex-col sm:flex-row sm:items-center gap-2">
                          <p className="flex-1 text-[11px] text-gold-soft flex items-center gap-1.5">
                            <Coins className="w-4 h-4 shrink-0" />
                            Este código suma {formatMoney(prize.value ?? 0, currency)} a tu Saldo 403.
                          </p>
                          <button
                            type="button"
                            onClick={handleRedeemSaldo}
                            disabled={redeemingSaldo}
                            className="px-4 py-2 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-cream text-[11px] font-marcellus tracking-widest uppercase disabled:opacity-60"
                          >
                            {redeemingSaldo ? 'Canjeando...' : 'Canjear'}
                          </button>
                        </div>
                      )}
                      {prize && prize.kind !== 'saldo' && (
                        <div className="mt-1.5 max-w-md">
                          {!prizeTierOk ? (
                            <p className="text-[11px] text-amber-300 font-mono-code flex items-start gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              {prize.kind === 'two_for_one' && (isPalco || forceCompanionMode)
                                ? 'El 2×1 no aplica a Palco, Entrada grupal ni a entradas compradas aparte.'
                                : 'Este código no aplica a la localidad elegida. Cambia de localidad en el paso "Entrada".'}
                            </p>
                          ) : prizeNeedsSecond ? (
                            <div className="p-3 rounded-lg border border-gold/40 bg-gold/5">
                              <p className="text-[11px] text-gold-soft flex items-center gap-1.5">
                                <Gift className="w-4 h-4 shrink-0" />
                                ¡2×1! Tu segunda entrada es gratis. Agrega a tu acompañante: pagas solo 1.
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  sound.playClick();
                                  setQuantity(2);
                                  goToStep(1);
                                }}
                                className="mt-2 px-4 py-2 rounded-lg bg-wine hover:bg-wine-bright border border-gold/40 text-cream text-[11px] font-marcellus tracking-widest uppercase"
                              >
                                Agregar mi entrada gratis
                              </button>
                            </div>
                          ) : (
                            <p className="text-[11px] text-green-400 font-mono-code flex items-center gap-1">
                              <Gift className="w-3.5 h-3.5" />
                              {prize.kind === 'two_for_one'
                                ? `2×1 aplicado: una entrada ${currentTierInfo.name} gratis (−${formatMoney(prizeDiscount, currency)}).`
                                : `Código de premio aplicado: −${formatMoney(prizeDiscount, currency)}.`}
                            </p>
                          )}
                        </div>
                      )}
                      {redeemMsg && (
                        <p className="text-[11px] text-green-400 font-mono-code mt-1.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {redeemMsg}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Saldo 403 — crédito interno del Programa de Referidos.
                   Solo se muestra si el comprador tiene saldo disponible. */}
                {availableSaldo403 > 0 && (
                  <div className="p-4 rounded-xl bg-amber-950/10 border border-amber-800/40">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        id="ticket-use-saldo403"
                        checked={useSaldo403}
                        onChange={e => {
                          sound.playClick();
                          setUseSaldo403(e.target.checked);
                        }}
                        className="mt-0.5 w-4 h-4 shrink-0 accent-amber-500 cursor-pointer"
                      />
                      <span className="text-xs text-amber-100">
                        Utilizar mi Saldo 403 —{' '}
                        <strong className="text-amber-300">{formatMoney(availableSaldo403, currency)}</strong>{' '}
                        disponibles.
                        {useSaldo403 && (
                          <span className="block mt-1 text-[11px] text-amber-200/70 font-mono-code">
                            Se aplicarán {formatMoney(saldoToApply, currency)} a esta compra
                            {fullyCoveredBySaldo
                              ? ' — cubre el total, no necesitas transferencia ni tarjeta.'
                              : ` — el resto (${formatMoney(amountDue, currency)}) se paga con el método que elijas abajo.`}
                          </span>
                        )}
                      </span>
                    </label>
                  </div>
                )}

                {/* Selector de método de pago — no aplica si el Saldo 403
                   ya cubrió el total completo. */}
                {!fullyCoveredBySaldo && (
                <>
                <div>
                  <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-2">
                    Método de pago
                  </label>
                  <div className={`grid gap-2 ${cashPoints.length > 0 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
                    <button
                      type="button"
                      onClick={() => {
                        // Ya se inició un pago con tarjeta: no se cambia a
                        // mitad (quedaría sin botón para continuar).
                        if (cardPendingTicket) return;
                        sound.playClick();
                        setPaymentMethod('transfer');
                      }}
                      className={`py-3 rounded-lg border text-xs font-marcellus tracking-wide transition-all ${
                        paymentMethod === 'transfer'
                          ? 'bg-red-950/60 border-red-600/60 text-red-100'
                          : 'border-slate-800 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      Transferencia Bancaria
                    </button>
                    <button
                      type="button"
                      disabled={!cardAllowed}
                      onClick={() => { if (!cardAllowed) return; sound.playClick(); setPaymentMethod('card'); }}
                      className={`py-3 rounded-lg border text-xs font-marcellus tracking-wide transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                        paymentMethod === 'card'
                          ? 'bg-red-950/60 border-red-600/60 text-red-100'
                          : 'border-slate-800 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      Tarjeta de Crédito/Débito
                      {!cardAllowed && (
                        <span className="block text-[10px] font-mono-code normal-case tracking-normal mt-0.5">
                          Desde 2 entradas
                        </span>
                      )}
                    </button>
                    {cashPoints.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (cardPendingTicket) return;
                          sound.playClick();
                          setPaymentMethod('cash');
                        }}
                        className={`col-span-2 sm:col-span-1 py-3 rounded-lg border text-xs font-marcellus tracking-wide transition-all flex items-center justify-center gap-1.5 ${
                          paymentMethod === 'cash'
                            ? 'bg-red-950/60 border-red-600/60 text-red-100'
                            : 'border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        Efectivo en local
                      </button>
                    )}
                  </div>
                  {!cardAllowed && (
                    <p className="mt-2 text-[11px] text-slate-400 font-mono-code">
                      El pago con tarjeta está disponible al comprar 2 o más entradas juntas.
                    </p>
                  )}

                  {/* Aviso de recargo por tarjeta — solo si este evento
                     tiene configurado un % mayor a 0. Nunca aplica a
                     transferencia. */}
                  {paymentMethod === 'card' && cardFeeRate > 0 && (
                    <p className="mt-2.5 text-[11px] text-amber-300/90 font-mono-code p-2.5 rounded-lg bg-amber-950/20 border border-amber-800/40">
                      Al pagar con tarjeta se sumará el IVA del {cardFeePercent}% al valor total a pagar
                      ({formatMoney(cardFeeAmount, currency)} adicionales) — total con tarjeta:{' '}
                      <strong className="text-amber-200">{formatMoney(amountDueWithCardFee, currency)}</strong>.
                    </p>
                  )}
                </div>

                {/* Step 5 (tarjeta): campo de tarjeta embebido de dLocal Go
                   (SmartFields). El recuadro de captura de tarjeta lo
                   controla dLocal Go por normativa PCI-DSS — no se puede
                   re-diseñar ni re-colorear. Lo que SÍ es nuestro es el
                   marco alrededor: lo tratamos como una "Cámara de Pago
                   Protegida" (estética de sello/lacre) para que el salto
                   de estilo se sienta intencional, no un error. */}
                {paymentMethod === 'card' && (
                  <div>
                    <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-2">
                      Pago con tarjeta
                    </label>
                    {!cardPendingTicket ? (
                      <div className="space-y-3">
                        <div className="p-3 rounded-lg bg-black/40 border border-red-900/40 flex items-start gap-2.5">
                          <Lock className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-slate-400 font-mono-code leading-relaxed">
                            Al confirmar abajo se abrirá la{' '}
                            <strong className="text-red-300">Cámara de Pago Protegida</strong> — el
                            formulario oficial de dLocal Go para Visa, MasterCard y otras tarjetas.
                            403 Events nunca recibe ni almacena tu número de tarjeta.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-mono-code text-slate-400 mb-1">
                              Tipo de documento *
                            </label>
                            <select
                              required
                              value={cardDocType}
                              onChange={e => setCardDocType(e.target.value as DocumentType)}
                              className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                            >
                              {DOCUMENT_TYPE_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-mono-code text-slate-400 mb-1">
                              Número de documento *
                            </label>
                            <input
                              type="text"
                              required
                              value={cardDocNumber}
                              onChange={e => setCardDocNumber(e.target.value)}
                              placeholder="Documento del titular de la tarjeta"
                              className="w-full px-3 py-2 bg-black/60 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="relative">
                        {/* Plaquita superior tipo sello */}
                        <div className="flex items-center gap-2 mb-3">
                          <div className="h-px flex-1 bg-gradient-to-r from-transparent to-red-700/50" />
                          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-red-700/50 bg-black/60 text-[10px] font-mono-code tracking-widest text-red-300 uppercase whitespace-nowrap">
                            <ShieldCheck className="w-3 h-3" />
                            Cámara de Pago Protegida
                          </span>
                          <div className="h-px flex-1 bg-gradient-to-l from-transparent to-red-700/50" />
                        </div>

                        {/* Marco dorado con esquinas tipo sello — enmarca el
                           widget sin tocar su contenido interno. */}
                        <div className="relative p-[2px] rounded-2xl bg-gradient-to-br from-red-600/60 via-red-900/40 to-red-600/60 shadow-[0_0_30px_rgba(160,141,111,0.15)]">
                          <div className="relative p-4 rounded-[15px] bg-black/90 overflow-hidden">
                            <span className="absolute top-2 left-2 w-3 h-3 border-t border-l border-red-500/60 rounded-tl" />
                            <span className="absolute top-2 right-2 w-3 h-3 border-t border-r border-red-500/60 rounded-tr" />
                            <span className="absolute bottom-2 left-2 w-3 h-3 border-b border-l border-red-500/60 rounded-bl" />
                            <span className="absolute bottom-2 right-2 w-3 h-3 border-b border-r border-red-500/60 rounded-br" />

                            <DlocalGoWidget
                              pendingPurchaseId={cardPendingTicket.id}
                              buyerEmail={currentUser.email}
                              buyerFirstName={currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName}
                              buyerLastName={currentUser.fullName.trim().split(/\s+/).slice(1).join(' ') || currentUser.fullName.trim().split(/\s+/)[0]}
                              documentType={cardDocType}
                              documentNumber={cardDocNumber}
                              onApproved={() => {
                                sound.playSuccess();
                                const approvedTicket = { ...cardPendingTicket, status: 'valid' as const };
                                setCardApproved(true);
                                onTicketPurchased(approvedTicket);
                                if (cardPendingGroupTickets && onGroupPurchased) {
                                  onGroupPurchased(
                                    cardPendingGroupTickets.map(t => ({ ...t, status: 'valid' as const }))
                                  );
                                }
                                setCompletedTicket(approvedTicket);
                                try {
                                  confetti({
                                    particleCount: 80,
                                    spread: 70,
                                    origin: { y: 0.6 },
                                    colors: ['#f3e7cf', '#a08d6f', '#e8cf8f', '#331413'],
                                  });
                                } catch {
                                  // Fallback
                                }
                              }}
                              onRejected={reason => {
                                sound.playGlitch();
                                setErrorMsg(`Tu tarjeta no fue aprobada (${reason}). El formulario ya está listo: prueba con otra tarjeta.`);
                              }}
                              onError={message => {
                                sound.playGlitch();
                                setErrorMsg(message);
                              }}
                            />
                          </div>
                        </div>

                        <p className="mt-2.5 text-[10px] text-slate-500 font-mono-code text-center">
                          Procesado por dLocal Go · Cifrado SSL · 403 Events nunca almacena tu número de tarjeta.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Pago en efectivo en un local habilitado */}
                {paymentMethod === 'cash' && (
                  <div>
                    <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-2">
                      Paga en efectivo en un local habilitado
                    </label>
                    <div className="space-y-2">
                      {cashPoints.map(pt => (
                        <div key={pt.id} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setSelectedCashPointId(pt.id);
                          }}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${
                            selectedCashPointId === pt.id
                              ? 'border-gold/60 bg-gradient-to-b from-[#140407] to-black'
                              : 'border-slate-800 bg-black/40 hover:border-slate-600'
                          } ${pt.mapsUrl ? 'pr-14' : ''}`}
                        >
                          <span className="flex items-start gap-2.5">
                            <MapPin className={`w-4 h-4 mt-0.5 shrink-0 ${selectedCashPointId === pt.id ? 'text-gold' : 'text-slate-500'}`} />
                            <span className="min-w-0">
                              <span className="block font-marcellus text-sm text-cream">{pt.name}</span>
                              {pt.address && <span className="block text-[11px] text-slate-400 mt-0.5">{pt.address}</span>}
                              {pt.hours && <span className="block text-[11px] text-slate-500 mt-0.5">{pt.hours}</span>}
                            </span>
                          </span>
                        </button>
                        {pt.mapsUrl && (
                          <a
                            href={pt.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="absolute right-3 top-3 text-[11px] text-gold/80 underline underline-offset-2 hover:text-gold"
                          >
                            Maps
                          </a>
                        )}
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] text-slate-300 p-2.5 rounded-lg bg-black/40 border border-slate-800">
                      Tu entrada queda <strong className="text-cream">reservada {CASH_EXPIRY_HOURS} horas</strong>. Acércate al local con tu cédula,
                      paga <strong className="text-cream">{formatMoney(amountDue, currency)}</strong> en efectivo y se activa con su QR. Si no pagas
                      a tiempo, la reserva se libera.
                    </p>
                  </div>
                )}

                {/* Step 4: Pago por Transferencia Bancaria */}
                {paymentMethod === 'transfer' && (
                <div>
                  <label className="block text-xs font-marcellus font-bold tracking-wider text-slate-300 uppercase mb-2">
                    Pago por transferencia bancaria
                  </label>

                  {loadingAccounts && (
                    <div className="space-y-2" aria-label="Cargando cuentas disponibles">
                      <Skeleton className="h-9 w-full" />
                      <Skeleton className="h-28 w-full rounded-xl" />
                    </div>
                  )}

                  {!loadingAccounts && bankAccounts.length === 0 && (
                    <div className="text-xs text-red-300 font-mono-code p-3 rounded-lg bg-red-950/30 border border-red-900/40 space-y-2">
                      <p>No pudimos cargar las cuentas para transferir. Revisa tu señal y vuelve a intentar.</p>
                      <button
                        type="button"
                        onClick={() => setAccountsRetry(n => n + 1)}
                        className="px-3 py-1.5 rounded-md border border-red-700/60 text-red-100 hover:bg-red-900/40"
                      >
                        Reintentar
                      </button>
                    </div>
                  )}

                  {!loadingAccounts && bankAccounts.length > 1 && (
                    <div className="mb-3">
                      <label className="block text-[11px] font-mono-code text-slate-400 mb-1.5">
                        ¿Cuál cuenta te facilita más?
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {bankAccounts.map(acc => (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              sound.playClick();
                              setSelectedBankAccountId(acc.id);
                            }}
                            className={`py-2 px-3 rounded-lg border text-xs font-mono-code transition-all ${
                              selectedBankAccountId === acc.id
                                ? 'border-slate-400 bg-red-950/60 text-slate-100'
                                : 'border-slate-800 bg-black/40 text-slate-400'
                            }`}
                          >
                            {acc.bankName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedBankAccount && (
                    <div className="rounded-2xl border border-gold/30 bg-gradient-to-b from-[#140407] to-black p-4 sm:p-5">
                      <div>
                        <div>
                          <p className="font-marcellus text-sm text-cream">Transfiere exactamente</p>
                          <div className="mt-1 flex items-center gap-2 flex-wrap">
                            <span className="font-marcellus text-2xl font-black text-gold-soft">{formatMoney(amountDue, currency)}</span>
                            <button
                              type="button"
                              onClick={() => copyText(amountDue.toFixed(2), 'amount')}
                              className="px-2.5 py-1 rounded-md border border-slate-700 text-[11px] text-slate-300 hover:border-gold/60 flex items-center gap-1"
                            >
                              <Copy className="w-3 h-3" /> {copiedField === 'amount' ? 'Copiado' : 'Copiar'}
                            </button>
                          </div>

                          <div className="mt-3 flex gap-3">
                            <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                              <p className="text-slate-400">
                                Banco: <strong className="text-slate-100">{selectedBankAccount.bankName}</strong>
                              </p>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-slate-400">Cuenta:</span>
                                <strong className="font-code text-slate-100 tracking-wider">{selectedBankAccount.accountNumber}</strong>
                                <button
                                  type="button"
                                  onClick={handleCopyAccount}
                                  className="px-2 py-0.5 rounded-md border border-slate-700 text-[11px] text-slate-300 hover:border-gold/60 flex items-center gap-1"
                                >
                                  <Copy className="w-3 h-3" /> {copied ? 'Copiado' : 'Copiar'}
                                </button>
                              </div>
                              {selectedBankAccount.accountHolder && (
                                <p className="text-slate-400">
                                  A nombre de: <strong className="text-slate-100">{selectedBankAccount.accountHolder}</strong>
                                </p>
                              )}
                              {selectedBankAccount.documentId && (
                                <p className="text-slate-400">
                                  Cédula: <strong className="font-code text-slate-100">{selectedBankAccount.documentId}</strong>
                                </p>
                              )}
                            </div>
                            {selectedBankAccount.qrImageUrl && (
                              <a
                                href={selectedBankAccount.qrImageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => sound.playClick()}
                                className="relative shrink-0 group"
                                title="Toca para ver el QR en tamaño completo"
                              >
                                <SmartImage
                                  src={selectedBankAccount.qrImageUrl}
                                  transform={{ width: 200, height: 200, resize: 'contain', quality: 90 }}
                                  alt={`QR de pago — ${selectedBankAccount.bankName}`}
                                  className="w-20 h-20 rounded-lg object-cover border border-slate-700 group-hover:border-slate-400 transition-colors"
                                />
                                <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 rounded-lg transition-opacity">
                                  <ZoomIn className="w-5 h-5 text-white" />
                                </span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                    </div>
                  )}
                </div>
                )}
                </>
                )}

                {errorMsg && isLastStep && (
                  <div className="p-3 rounded-lg bg-red-950/80 border border-red-500/50 flex items-center gap-2 text-xs text-red-200">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Total breakdown & submit */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-red-950/80 to-black border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <span className="text-xs text-slate-400 font-mono-code">TOTAL A PAGAR</span>
                    <div className="flex items-baseline gap-2">
                      <span className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100 drop-shadow-[0_0_10px_rgba(232,207,143,0.3)]">
                        {formatMoney(amountDueWithCardFee, currency)}
                      </span>
                      {(discountAmount > 0 || saldoToApply > 0) && (
                        <span className="text-xs line-through text-slate-500 font-mono-code">
                          {formatMoney(subtotal, currency)}
                        </span>
                      )}
                    </div>
                    {saldoToApply > 0 && (
                      <span className="block text-[10px] text-amber-300 font-mono-code">
                        Incluye {formatMoney(saldoToApply, currency)} de tu Saldo 403
                      </span>
                    )}
                    {cardFeeAmount > 0 && (
                      <span className="block text-[10px] text-amber-300 font-mono-code">
                        Incluye {formatMoney(cardFeeAmount, currency)} de IVA por pago con tarjeta
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 font-mono-code">
                      {isPalco ? `Palco · ${groupSize} personas` : `${quantity} ${quantity === 1 ? 'Entrada' : 'Entradas'}`} · Cifrado SSL Seguro
                    </span>
                  </div>

                  {!fullyCoveredBySaldo && paymentMethod === 'transfer' ? (
                  <div className="w-full sm:w-auto">
                    <button
                      type="button"
                      id="ticket-send-proof-btn"
                      disabled={isProcessing || soldOutForMe || bankAccounts.length === 0}
                      onClick={() => {
                        setErrorMsg('');
                        // Se abre ya (en el mismo toque) para que el navegador no la bloquee.
                        let waWindow: Window | null = null;
                        try {
                          waWindow = window.open('', '_blank');
                        } catch {
                          waWindow = null;
                        }
                        handleProcessPayment({ preventDefault() {} } as React.FormEvent, waWindow);
                      }}
                      className="w-full sm:w-auto px-8 py-4 bg-[#128C4A] hover:bg-[#16a557] border border-[#25D366]/60 text-white font-marcellus text-sm font-extrabold uppercase tracking-widest rounded-xl flex items-center justify-center gap-2.5 transition-all disabled:opacity-50"
                    >
                      {isProcessing ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Abriendo WhatsApp...</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle className="w-4 h-4" />
                          <span>Ya transferí · Enviar comprobante</span>
                        </>
                      )}
                    </button>
                    <p className="mt-1.5 text-[10px] text-slate-400 text-center">Se abre WhatsApp con tus datos. Solo adjunta la captura.</p>
                  </div>
                  ) : (
                  <button
                    type="submit"
                    id="ticket-submit-payment-btn"
                    disabled={isProcessing || soldOutForMe || (!fullyCoveredBySaldo && paymentMethod === 'transfer' && bankAccounts.length === 0) || (!fullyCoveredBySaldo && paymentMethod === 'cash' && !selectedCashPoint) || !!cardPendingTicket}
                    className={`w-full sm:w-auto px-8 py-3.5 bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-extrabold uppercase tracking-widest rounded-xl flex items-center justify-center gap-2.5 transition-all disabled:opacity-50 ${cardPendingTicket ? 'hidden' : ''}`}
                  >
                    {isProcessing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
                        <span>
                          {fullyCoveredBySaldo ? 'Registrando tu compra...' : paymentMethod === 'card' ? 'Preparando pago...' : paymentMethod === 'cash' ? 'Reservando...' : 'Registrando tu compra...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-slate-300" />
                        <span>
                          {fullyCoveredBySaldo
                            ? 'Confirmar Compra con Saldo 403'
                            : paymentMethod === 'card'
                            ? 'Continuar al Pago'
                            : paymentMethod === 'cash'
                            ? 'Reservar · Pagar en efectivo'
                            : 'Ya Transferí, Confirmar Compra'}
                        </span>
                      </>
                    )}
                  </button>
                  )}
                </div>
                </>
                )}

                {/* Navegación entre pasos */}
                {!isLastStep && (
                  <div className="flex items-center justify-between gap-3 pt-2">
                    {safeStepIndex > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          goToStep(safeStepIndex - 1);
                        }}
                        className="px-5 py-3 rounded-xl border border-slate-700 text-slate-300 hover:border-gold/60 hover:text-cream font-marcellus text-xs tracking-widest uppercase transition-all"
                      >
                        Atrás
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-mono-code">
                        {formatMoney(subtotal - discountAmount, currency)} · {isPalco ? `Palco · ${groupSize} personas` : `${quantity} ${quantity === 1 ? 'entrada' : 'entradas'}`}
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={currentStep === 'entrada' && soldOutForMe}
                      className="flex items-center gap-2 px-7 py-3.5 bg-wine hover:bg-wine-bright border border-gold/40 hover:border-gold text-cream font-marcellus text-xs font-extrabold uppercase tracking-widest rounded-xl transition-all disabled:opacity-40"
                    >
                      Continuar
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {isLastStep && safeStepIndex > 0 && !cardPendingTicket && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      goToStep(safeStepIndex - 1);
                    }}
                    className="text-[11px] text-slate-400 underline underline-offset-2 hover:text-cream"
                  >
                    ← Volver a {steps[safeStepIndex - 1].label.toLowerCase()}
                  </button>
                )}
              </form>
            </div>
          ) : (
            /* Ticket Confirmation & QR Pass Screen */
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-4 space-y-6"
            >
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-red-900 to-black border border-slate-700 mx-auto flex items-center justify-center shadow-[0_0_30px_rgba(225,29,72,0.3)]">
                {cardApproved ? (
                  <CheckCircle2 className="w-8 h-8 text-green-400" />
                ) : (
                  <Clock className="w-8 h-8 text-slate-100" />
                )}
              </div>

              <div>
                <span className="text-xs font-marcellus text-red-400 uppercase tracking-widest block mb-1">
                  {cardApproved ? '// PAGO APROBADO' : completedTicket.cashPointId ? '// RESERVA EN EFECTIVO' : '// COMPRA EN VERIFICACIÓN'}
                </span>
                <h3 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100">
                  {cardApproved
                    ? '¡Tu entrada ya está activa!'
                    : completedTicket.cashPointId
                    ? 'Paga en efectivo en el local'
                    : 'Envía tu comprobante'}
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto mt-2">
                  {fullyCoveredBySaldo
                    ? 'Tu Saldo 403 cubrió el total de esta compra — tu pase digital ya está listo, con su código y QR activos.'
                    : cardApproved
                    ? 'Tu pago con tarjeta fue aprobado por dLocal Go — tu pase digital ya está listo, con su código y QR activos.'
                    : completedTicket.cashPointId
                    ? `Tu entrada quedó reservada. Paga ${formatMoney(completedTicket.totalPrice, completedTicket.currency)} en efectivo antes del ${cashDeadline(completedTicket).toLocaleString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} y se activa al instante.`
                    : 'Tu compra quedó registrada. Envía la captura de tu transferencia por WhatsApp y activamos tu entrada apenas la revisemos.'}
                </p>
              </div>

              {/* Datos de la transferencia — se quedan visibles aquí
                  también, para que si aún no la has hecho (o quieres
                  volver a revisarla) no tengas que salir a buscarla. No
                  aplica si el pago fue con tarjeta o con Saldo 403. */}
              {/* Envío del comprobante por WhatsApp — acelera la verificación.
                 No aplica a pagos con tarjeta: esos ya quedaron aprobados
                 directamente por dLocal Go, no hay nada que verificar. */}
              {!cardApproved && completedTicket.cashPointId && (() => {
                const pt = cashPoints.find(p => p.id === completedTicket.cashPointId);
                if (!pt) return null;
                return (
                  <div className="max-w-md mx-auto text-left p-4 rounded-xl border border-gold/30 bg-gradient-to-b from-[#140407] to-black">
                    <p className="text-[10px] uppercase tracking-[0.3em] text-gold/80 mb-1.5">Dónde pagar</p>
                    <p className="font-marcellus text-base text-cream flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-gold" /> {pt.name}
                    </p>
                    {pt.address && <p className="text-xs text-slate-400 mt-1 ml-6">{pt.address}</p>}
                    {pt.hours && <p className="text-xs text-slate-500 mt-0.5 ml-6">{pt.hours}</p>}
                    {pt.mapsUrl && (
                      <a
                        href={pt.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 ml-6 inline-block text-xs text-gold/80 underline underline-offset-2 hover:text-gold"
                      >
                        Ver en Google Maps
                      </a>
                    )}
                    <p className="text-[11px] text-slate-400 mt-3">Lleva tu cédula. Di tu nombre en caja y listo.</p>
                  </div>
                );
              })()}
              {!cardApproved && !completedTicket.cashPointId && (
                <div className="max-w-md mx-auto">
                  <a
                    href={buildWhatsAppProofLink(completedTicket, selectedBankAccount?.bankName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => sound.playClick()}
                    className="w-full flex items-center justify-center gap-2 py-4 px-4 rounded-xl bg-[#128C4A] hover:bg-[#16a557] border border-[#25D366]/60 text-white font-marcellus text-sm font-extrabold tracking-widest uppercase transition-all"
                  >
                    <MessageCircle className="w-5 h-5" />
                    Enviar comprobante por WhatsApp
                  </a>
                  <p className="mt-2 text-[11px] text-slate-400">Adjunta la captura de la transferencia y envía. Eso es todo.</p>
                </div>
              )}

              {/* Holographic VIP Ticket Pass */}
              <div className="relative max-w-md mx-auto p-6 rounded-2xl bg-gradient-to-b from-[#140407] via-[#090103] to-[#040102] border border-slate-700 shadow-[0_0_40px_rgba(225,29,72,0.2)] text-left overflow-hidden">
                {/* Top metallic badge */}
                <div className="flex justify-between items-start border-b border-slate-800 pb-4 mb-4">
                  <div>
                    <span className="font-marcellus text-lg font-black text-slate-100 tracking-wider">EVENTO 403</span>
                    <p className="text-[10px] font-mono-code text-slate-400">RITUAL I</p>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono-code font-bold text-slate-200 uppercase">
                    {completedTicket.tierName}
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-mono-code">TITULAR:</span>
                    <span className="font-bold text-slate-100">{completedTicket.buyerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-mono-code">CANTIDAD:</span>
                    <span className="font-mono-code font-bold text-slate-200">
                      {(() => {
                        if (completedTicket.groupBatchId && isPalco) return `Palco · ${groupSize} personas`;
                        // 2–3 personas juntas también llegan como grupo (una fila por persona).
                        const n = completedTicket.groupBatchId ? quantity : completedTicket.quantity;
                        return `${n} ${n === 1 ? 'Entrada' : `Entradas (Tú + ${n === 3 ? 'Acompañantes' : 'Acompañante'})`}`;
                      })()}
                    </span>
                  </div>
                  {completedTicket.groupBatchId && palcoNames.length > 0 && (
                    <div className="text-[11px] text-slate-300 bg-red-950/40 p-2 rounded border border-red-900/40">
                      <span className="text-slate-400 block mb-1">Personas {isGrupal(selectedTierForPalco) ? 'del grupo' : 'del Palco'}:</span>
                      <span className="font-bold">
                        {[currentUser.fullName, ...palcoNames.map(n => n.trim()).filter(Boolean)].join(' · ')}
                      </span>
                      {palcoNames.some(n => !n.trim()) && (
                        <span className="block mt-1 text-[#d8c7a3]">
                          Te faltan {palcoNames.filter(n => !n.trim()).length} nombre(s): llénalos en tu cuenta → Llenar personas, hasta 3 días antes del evento.
                        </span>
                      )}
                    </div>
                  )}
                  {completedTicket.companion && (
                    <div className="flex justify-between text-[11px] text-slate-300 bg-red-950/40 p-2 rounded border border-red-900/40">
                      <span className="text-slate-400">Acompañante:</span>
                      <span className="font-bold">{completedTicket.companion.fullName} ({completedTicket.companion.instagram})</span>
                    </div>
                  )}
                  {completedTicket.companion2 && (
                    <div className="flex justify-between text-[11px] text-slate-300 bg-red-950/40 p-2 rounded border border-red-900/40">
                      <span className="text-slate-400">Acompañante 2:</span>
                      <span className="font-bold">{completedTicket.companion2.fullName} ({completedTicket.companion2.instagram})</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-mono-code">CÓDIGO PASE:</span>
                    <span className="font-code text-red-400">{completedTicket.id}</span>
                  </div>
                </div>

                {/* Animated Hologram QR representation */}
                <div className="my-5 p-4 rounded-xl bg-black border border-slate-800 flex flex-col items-center justify-center relative overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-r from-red-600/10 via-slate-500/10 to-red-600/10 animate-pulse" />
                  <QrCode className="w-28 h-28 text-slate-500 opacity-40 drop-shadow-[0_0_12px_rgba(232,207,143,0.3)]" />
                  <span className="mt-2 text-[9px] font-mono-code text-slate-400 tracking-widest uppercase">
                    {cardApproved ? 'ACTIVO' : completedTicket.cashPointId ? 'SE ACTIVA AL PAGAR EN EL LOCAL' : 'SE ACTIVA AL APROBAR TU TRANSFERENCIA'}
                  </span>
                </div>

                <p className="text-[10px] text-slate-500 text-center font-mono-code">
                  {cardApproved
                    ? '* Válido únicamente con documento de identidad original.'
                    : '* Válido únicamente con documento de identidad original, una vez aprobado.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  id="ticket-modal-done-btn"
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-2.5 bg-[#1f0509] border border-slate-700 text-slate-200 font-marcellus text-xs font-bold rounded-xl hover:border-slate-400 transition-all"
                >
                  Continuar en el Portal
                </button>
              </div>
            </motion.div>
          )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
