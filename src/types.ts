export type UserRole = 'guest' | 'promoter' | 'admin';

export type ScreenView = 
  | 'select-event'
  | 'home'
  | 'request-access'
  | 'login'
  | 'guest-dashboard'
  | 'promoter-dashboard'
  | 'about'
  | 'blog'
  | 'blog-post'
  | 'privacy'
  | 'terms'
  | 'refunds'
  | 'dlocalgo-confirm'
  | 'forgot-password'
  | 'reset-password';

export interface AccessRequest {
  id: string;
  fullName: string;
  city: string;
  email: string;
  phone: string;
  instagram: string;
  tiktok?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  invitationCode?: string;
  courtesyFromPromoter?: {
    promoterId: string;
    promoterName: string;
    promoterCode: string;
  };
  promoterCodeUsed?: string;
  // Código de Referido (Programa de Referidos) usado al registrarse, si
  // usó uno distinto al de Arconte — mutuamente excluyente con
  // promoterCodeUsed en la práctica, pero se guardan por separado porque
  // son dos sistemas distintos.
  referralCodeUsed?: string;
}

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  city: string;
  phone: string;
  instagram: string;
  tiktok?: string;
  invitationCode: string;
  // Ciudad/evento al que pertenece esta cuenta (si fue aprobada para una en
  // particular) — no puede iniciar sesión desde la página de otra ciudad.
  eventId?: string;
  // Código de Arconte que usó al REGISTRARSE (si usó uno y era válido) —
  // se usa para aplicarle el 10% de descuento solo, sin que tenga que
  // volver a escribirlo al comprar.
  referredByPromoterCode?: string;
  // Código de Referido que usó al registrarse (Programa de Referidos,
  // distinto del programa de Arcontes) — aplica 5% de descuento en su
  // primera compra sin tener que volver a escribirlo.
  referredByReferralCode?: string;
  // Programa de Referidos — solo lo tienen aprobados que NO son Arconte.
  // Se genera una sola vez, no cambia. saldo403 es crédito interno, no
  // retirable como dinero; usesCount cuenta compras exitosas hechas con
  // este código (tope de 5).
  referralCode?: string;
  referralData?: {
    saldo403: number;
    usesCount: number;
  };
  promoterData?: {
    code: string;
    commissionRate: number; // 0.10 - 0.15, según nivel actual
    totalSalesCount: number;
    totalEarned: number;
    courtesiesSent: PromoterCourtesy[];
    maxCourtesies: number; // 4
    // Boletos del sorteo del viaje a Medellín — NO se acumulan entre
    // niveles: reflejan el total del nivel actual (ej. al llegar a 15
    // ventas, son 20 en total, no la suma de todos los niveles pasados).
    raffleTickets: number;
  };
}

export interface PromoterCourtesy {
  id: string;
  promoterId: string;
  promoterCode: string;
  guestName: string;
  guestCity: string;
  guestEmail: string;
  guestPhone: string;
  guestInstagram: string;
  guestTiktok?: string;
  courtesyCode: string;
  status: 'aprobada_automatica';
  createdAt: string;
  ticketTier?: string;
}

// Datos del acompañante en una compra — simplificado a solo nombre e
// Instagram (antes también pedía documento, correo y teléfono).
export interface CompanionData {
  fullName: string;
  instagram: string;
}

export interface PurchasedTicket {
  id: string;
  userId: string;
  eventId?: string;
  buyerName: string;
  buyerEmail: string;
  ticketTier: string;
  tierName: string;
  quantity: 1 | 2 | 3;
  unitPrice: number;
  discountApplied: number;
  totalPrice: number;
  currency: string;
  promoterCodeUsed?: string;
  // Código de Referido usado en ESTA compra (independiente del que se usó
  // al registrarse, porque el campo unificado también aparece en el
  // checkout) y cuánto Saldo 403 se aplicó como crédito a este total.
  referralCodeUsed?: string;
  saldo403Applied?: number;
  /** Código de premio (2×1, descuento $ o %) usado en esta compra. */
  promoCodeUsed?: string;
  promoDiscount?: number;
  purchaseDate: string;
  qrPayload: string;
  companion?: CompanionData;
  // Datos del segundo acompañante, solo aplica cuando quantity === 3.
  companion2?: CompanionData;
  status: 'pending_verification' | 'valid' | 'used' | 'rejected';
  transferBank?: 'pichincha' | 'otro';
  bankAccountId?: string;
  /** Reserva para pagar en efectivo en este local (24 h para pagar). */
  cashPointId?: string;
  // Referencia de pago del comprador (ej. 403-K7M2) — la pone el servidor.
  paymentReference?: string;
  // Comprobante de transferencia subido desde la web (bucket privado).
  receiptPath?: string;
  receiptUploadedAt?: string;
  // Transferencia vencida (48 h sin pago ni comprobante) — status 'rejected'.
  expiredAt?: string;
  // Cambio de nombre del acompañante (máximo 1, hasta 48 h antes).
  holderNameChanges?: number;
  // Entrada regalada (cortesía): el invitado puede poner su nombre o el de
  // un acompañante (1 sola vez, hasta 48 h antes).
  isAdminCourtesy?: boolean;
  checkedInAt?: string;
  // Palco (entrada tipo grupo): filas que comparten groupBatchId pertenecen
  // a la misma compra — cada una es la entrada individual (con su propio
  // QR) de una persona del grupo. groupHolderName es el nombre de ESA
  // persona (el titular usa su propio buyerName). isGroupPrimary marca la
  // fila que lleva el precio total (las demás quedan en $0).
  groupBatchId?: string;
  groupHolderName?: string;
  isGroupPrimary?: boolean;
}

// Lista de espera de una localidad agotada.
export interface TierAvailability {
  capacity: number;
  sold: number;
  held: number;
  /** null = localidad sin aforo limitado */
  available: number | null;
  waitlistStatus: 'waiting' | 'offered' | null;
  waitlistPosition: number | null;
  holdUntil: string | null;
  waitlistSeats: number | null;
  /** Entradas que le quedan por un pase de compra que le dio King. */
  pass: number;
}

export interface WaitlistEntry {
  id: string;
  eventId: string;
  tierId: string;
  seats: number;
  status: 'waiting' | 'offered' | 'purchased' | 'expired' | 'cancelled';
  holdUntil?: string;
  createdAt: string;
}

// Mejora de entrada (ej. General → VIP) pagando la diferencia.
export interface TicketUpgrade {
  id: string;
  ticketId: string;
  eventId?: string;
  fromTier: string;
  fromTierName?: string;
  toTier: string;
  toTierName?: string;
  priceDifference: number;
  cardFee: number;
  amount: number;
  currency: string;
  method: 'transfer' | 'card';
  status: 'pending' | 'valid' | 'rejected' | 'cancelled';
  bankAccountId?: string;
  transferBank?: 'pichincha' | 'otro';
  paymentReference?: string;
  receiptPath?: string;
  receiptUploadedAt?: string;
  expiredAt?: string;
  createdAt: string;
}

/** Local habilitado para pagar en efectivo (se configura en King). */
export interface CashPoint {
  id: string;
  eventId: string;
  name: string;
  address?: string;
  hours?: string;
  mapsUrl?: string;
  displayOrder: number;
}

export interface BankAccount {
  id: string;
  eventId: string;
  bankName: string;
  accountNumber: string;
  documentId: string;
  accountHolder?: string;
  qrImageUrl?: string;
  displayOrder: number;
}

export interface TicketTier {
  id: string;
  name: string;
  price: number;
  // Descripción corta y opcional — qué incluye o qué distingue a esta
  // localidad (ej. "Acceso a zona VIP con barra exclusiva").
  description?: string;
  // Fase de venta (ej. "Preventa 1") con su rango de fechas — solo
  // informativo, no cambia el precio automáticamente ni bloquea la
  // compra fuera de esas fechas.
  phaseLabel?: string;
  phaseStartDate?: string;
  phaseEndDate?: string;
  // Aforo máximo de esta localidad. 0 o undefined = sin límite (se puede
  // comprar libremente hasta que tú establezcas un número).
  capacity?: number;
  // Lista de cosas concretas que incluye esta localidad (ej. "1 bebida de
  // cortesía", "Acceso a zona VIP") — se muestra como lista con check,
  // separada de la descripción corta de arriba.
  perks?: string[];
  // Localidad tipo "Palco": precio fijo por un paquete que cubre a varias
  // personas juntas — cada una recibe su propia entrada/QR al comprar.
  isGroupTier?: boolean;
  groupSize?: number;
  // 'grupal' = se muestra como "Entrada grupal" en vez de "Palco" (funciona igual).
  groupKind?: 'palco' | 'grupal';
  // Marcada como agotada a mano desde King: no se puede comprar.
  soldOut?: boolean;
  // Exclusiva: solo la ve y compra quien tiene un pase de King.
  exclusive?: boolean;
}

// Pase de compra activo de la persona (King → "Habilitar compra").
export interface MyPurchasePass {
  tierId: string;
  seatsLeft: number;
  expiresAt: string;
}

export const EVENT_ICONS = [
  'crown', 'skull', 'flame', 'moon', 'sword', 'shield',
  'eye', 'star', 'ghost', 'bird', 'paw', 'waves',
] as const;
export type EventIcon = typeof EVENT_ICONS[number];

export interface WaitingRoom {
  enabled: boolean;
  title: string;
  message: string;
  position: number;
  total: number;
  // Segundos que dura la espera antes de dar acceso (máx. 60).
  seconds: number;
}

export interface EventConfig {
  id: string;
  slug: string;
  status: 'open' | 'coming_soon';
  icon: EventIcon;
  eventName: string;
  edition: string;
  city: string;
  country: string;
  currency: string;
  targetDate: string; // ISO string
  // Zona horaria IANA del evento (ej. "America/Guayaquil") — se usa para
  // mostrar fecha/hora del evento tal cual es allá, no la del navegador.
  timezone?: string;
  // Canción propia de esta ciudad (opcional) — subida desde King, suena
  // en vez del paisaje sonoro genérico al abrir la ciudad.
  backgroundMusicUrl?: string;
  // Colaboración de marca (opcional) — cuando existe, esta ciudad se
  // muestra con un diseño completamente distinto (video de fondo, logo
  // del socio, color de acento propio) en vez del tema vino/dorado de
  // siempre. Pensado para casos como "403 × DVOID" en Quito.
  collabPartnerName?: string;
  collabPartnerLogoUrl?: string;
  collabBackgroundVideoUrl?: string;
  collabAccentColor?: string; // hex, ej. "#ff5a1f"
  collabTextColor?: string; // hex, ej. "#f2ead9"
  collabFontFamily?: string; // 'Marcellus' | 'Cinzel' | 'Cinzel Decorative' | 'Cormorant Garamond'
  specialLogoUrl?: string;
  // Plantilla de la página pública (debajo del ritual): video de fondo
  // propio de la plantilla Main Event (NO activa el diseño collab) y los
  // géneros musicales que menciona el texto. Vacíos = defaults.
  landingVideoUrl?: string;
  musicGenres?: string;
  // Categoría del evento — define la etiqueta junto al nombre de la
  // ciudad, la descripción fija en su página, y el efecto visual
  // (llama o neón) que rodea sus botones.
  category?: 'main_event' | 'secret_sessions';
  minAge: number;
  // % de recargo que se suma SOLO al pagar con tarjeta (dLocal Go) — se
  // configura desde King por evento. 0 = sin recargo.
  cardFeePercent?: number;
  // Programa de referidos activo en este evento (King → Eventos → Entradas).
  referralsEnabled?: boolean;
  unlisted?: boolean;
  locationRevealed: boolean;
  secretVenueName: string;
  secretAddress: string;
  secretCoordinates: string;
  // Coordenadas reales (lat/lng) para los botones de abrir en Google Maps /
  // Apple Maps — separadas de secretCoordinates (que es solo texto de
  // ambientación, no necesariamente coordenadas exactas).
  secretLat?: number;
  secretLng?: number;
  secretHints: string[];
  whatToFindItems: {
    title: string;
    description: string;
    iconName: string;
    locked: boolean;
  }[];
  // Line Up del evento — vacío = el sitio muestra una animación de
  // "Próximamente" en bucle en vez de la lista.
  lineup: { artist: string; time: string }[];
  ticketTiers: TicketTier[];
  // Aviso manual tipo "50% AGOTADO" (lo escribe el equipo en King, no se
  // calcula solo) — undefined/null = no se muestra ningún aviso.
  soldOutPercent?: number;
  // Sala de espera (lista de espera) — la activa King por ciudad. Mientras
  // está activa, "Solicitar acceso" muestra la sala en vez del formulario.
  waitingRoom?: WaitingRoom;
  // Localidades exclusivas: NO van en ticketTiers (nadie las ve); solo se
  // le muestran a quien tiene un pase de King para ellas.
  exclusiveTiers?: TicketTier[];
}

// "Uncensored [Ciudad]" — posts tipo blog, propios de cada evento/ciudad,
// administrados desde King (a diferencia del blog general de la marca, que
// es fijo en el código).
export interface CityBlogPost {
  id: string;
  eventId: string;
  slug: string;
  title: string;
  // Etiqueta/subtítulo corto tipo "CRÓNICA 001" — se muestra arriba del
  // título con la estética Uncensored (opcional).
  subtitle?: string;
  excerpt: string;
  imageUrl?: string;
  // Imagen grande de fondo/portada del post (distinta de imageUrl, que es
  // la miniatura chica de la tarjeta en el listado).
  coverImageUrl?: string;
  content: string[];
  displayOrder: number;
  published: boolean;
  createdAt: string;
}

// Ficha ligera para la home multi-evento (botones por ciudad)
export interface PublicEventSummary {
  id: string;
  slug: string;
  city: string;
  country: string;
  eventName: string;
  icon: EventIcon;
  status: 'open' | 'coming_soon';
  category?: 'main_event' | 'secret_sessions';
  // Fecha y localidades — SOLO se llenan y se muestran públicamente para
  // ciudades ya abiertas (status: 'open'), así cualquiera puede ver
  // fecha, tipos de entrada y precio sin necesidad de solicitar acceso.
  targetDate?: string;
  currency?: string;
  tiers?: { id: string; name: string; price: number; perks?: string[]; soldOut?: boolean }[];
}

// -------------------------------------------------------------------------
// Experiencia 403 (migration-experiencia-403.sql)
// -------------------------------------------------------------------------
export interface EventCharacter {
  id: string;
  eventId: string;
  name: string;
  tagline: string;
  description: string;
  palette: string[];
  tips: string[];
  imageUrls: string[];
}

export interface MapLevel {
  level: number;
  title: string;
  teaser: string;
  unlockAt: string;
  unlocked: boolean;
  /** Solo llega si el nivel está abierto y la persona tiene entrada. */
  body?: string;
  placeLabel?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface MapLevelsState {
  hasAccess: boolean;
  serverNow: string;
  levels: MapLevel[];
}

export interface ContestFinalist {
  id: string;
  name: string;
  characterName?: string;
  photoUrl?: string;
  votes?: number;
}

export interface ContestState {
  status: 'closed' | 'open' | 'finished';
  title?: string;
  prize?: string;
  winnerId?: string | null;
  canVote?: boolean;
  myVote?: string | null;
  finalists?: ContestFinalist[];
}
