import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseClient';

// Lectura pública con plan B: si el cliente de Supabase tarda (a veces se
// queda esperando la sesión, sobre todo en celulares con poca señal o justo
// después de cambiar la contraseña), se pide directo a la API pública, sin
// sesión. Solo para tablas que cualquiera puede leer.
async function publicSelect<T>(
  viaClient: () => PromiseLike<{ data: T[] | null; error: unknown }>,
  restPath: string,
  ms = 5000
): Promise<T[] | null> {
  const timeout = new Promise<'timeout'>(r => setTimeout(() => r('timeout'), ms));
  try {
    const res = await Promise.race([viaClient(), timeout]);
    if (res !== 'timeout' && !res.error && res.data) return res.data;
  } catch {
    // sigue al plan B
  }
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10000);
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/${restPath}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!resp.ok) return null;
    return (await resp.json()) as T[];
  } catch {
    return null;
  }
}
import { formatMoney } from './money';
import { stripSpaces } from './sanitize';
import {
  UserAccount,
  AccessRequest,
  PurchasedTicket,
  EventConfig,
  PromoterCourtesy,
  PublicEventSummary,
  BankAccount,
  CashPoint,
  CityBlogPost,
  TierAvailability,
  WaitlistEntry,
  TicketUpgrade,
  EventCharacter,
  MapLevelsState,
  ContestState,
  WaitingRoom,
  TicketTier,
  MyPurchasePass,
} from '../types';

// ---------------------------------------------------------------------------
// Mappers: filas de Supabase (snake_case) <-> tipos de la app (camelCase)
// ---------------------------------------------------------------------------

const mapPromoterData = (pdata: any) =>
  pdata
    ? {
        code: pdata.code,
        commissionRate: pdata.commission_rate ?? 0.1,
        totalSalesCount: pdata.total_sales_count ?? 0,
        totalEarned: pdata.total_earned ?? 0,
        maxCourtesies: pdata.max_courtesies ?? 0,
        courtesiesSent: (pdata.courtesies_sent ?? []) as PromoterCourtesy[],
        raffleTickets: pdata.raffle_tickets ?? 1,
      }
    : undefined;

const mapReferralData = (rdata: any) =>
  rdata && Object.keys(rdata).length > 0
    ? {
        saldo403: Number(rdata.saldo_403 ?? 0),
        usesCount: Number(rdata.uses_count ?? 0),
      }
    : undefined;

const mapProfile = (row: any): UserAccount => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  role: row.role,
  city: row.city ?? '',
  phone: row.phone ?? '',
  instagram: row.instagram ?? '',
  tiktok: row.tiktok ?? undefined,
  invitationCode: row.invitation_code ?? '',
  eventId: row.event_id ?? undefined,
  promoterData: mapPromoterData(row.promoter_data),
  referredByPromoterCode: row.referred_by_promoter_code ?? undefined,
  referredByReferralCode: row.referred_by_referral_code ?? undefined,
  referralCode: row.referral_code ?? undefined,
  referralData: mapReferralData(row.referral_data),
});

const mapAccessRequest = (row: any): AccessRequest => ({
  id: row.id,
  fullName: row.full_name,
  city: row.city,
  email: row.email,
  phone: row.phone,
  instagram: row.instagram,
  tiktok: row.tiktok ?? undefined,
  status: row.status,
  createdAt: row.created_at,
  invitationCode: row.invitation_code ?? undefined,
  courtesyFromPromoter: row.courtesy_from_promoter ?? undefined,
  promoterCodeUsed: row.promoter_code_used ?? undefined,
  referralCodeUsed: row.referral_code_used ?? undefined,
});

const mapTicket = (row: any): PurchasedTicket => ({
  id: row.id,
  userId: row.user_id,
  buyerName: row.buyer_name,
  buyerEmail: row.buyer_email,
  ticketTier: row.ticket_tier,
  tierName: row.tier_name,
  quantity: row.quantity,
  unitPrice: Number(row.unit_price),
  discountApplied: Number(row.discount_applied),
  totalPrice: Number(row.total_price),
  currency: row.currency,
  promoterCodeUsed: row.promoter_code_used ?? undefined,
  referralCodeUsed: row.referral_code_used ?? undefined,
  saldo403Applied: row.saldo_403_applied != null ? Number(row.saldo_403_applied) : undefined,
  promoCodeUsed: row.promo_code_used ?? undefined,
  promoDiscount: row.promo_discount != null ? Number(row.promo_discount) : undefined,
  purchaseDate: row.purchase_date,
  qrPayload: row.qr_payload,
  companion: row.companion ?? undefined,
  companion2: row.companion2 ?? undefined,
  status: row.status,
  transferBank: row.transfer_bank ?? undefined,
  bankAccountId: row.bank_account_id ?? undefined,
  cashPointId: row.cash_point_id ?? undefined,
  paymentReference: row.payment_reference ?? undefined,
  receiptPath: row.receipt_path ?? undefined,
  receiptUploadedAt: row.receipt_uploaded_at ?? undefined,
  expiredAt: row.expired_at ?? undefined,
  holderNameChanges: row.holder_name_changes ?? 0,
  isAdminCourtesy: row.is_admin_courtesy ?? undefined,
  checkedInAt: row.checked_in_at ?? undefined,
  eventId: row.event_id ?? undefined,
  groupBatchId: row.group_batch_id ?? undefined,
  groupHolderName: row.group_holder_name ?? undefined,
  isGroupPrimary: row.is_group_primary ?? undefined,
});

// ---------------------------------------------------------------------------
// Autenticación / Perfil actual
// ---------------------------------------------------------------------------

export const getCurrentUser = async (): Promise<UserAccount | null> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .single();

  if (error || !data) return null;
  return mapProfile(data);
};

export const signIn = async (
  email: string,
  password: string,
  eventId?: string
): Promise<{ user?: UserAccount; error?: string; redirectSlug?: string }> => {
  const cleanEmail = stripSpaces(email).toLowerCase();
  const cleanPassword = stripSpaces(password);
  let { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: cleanPassword });
  // Las contraseñas que generamos van en MAYÚSCULAS (ej. KTVR4821) y el
  // celular a veces las escribe en minúsculas: se prueba también así.
  // Confusiones típicas en nuestras claves (4 letras + 4 números, sin I ni O):
  // O/o en vez de 0 e I/i/l en vez de 1 en la parte de números.
  const fixedPassword = /^[a-z]{4}[0-9oil]{4}$/i.test(cleanPassword)
    ? cleanPassword.slice(0, 4).toUpperCase() +
      cleanPassword.slice(4).replace(/[oO]/g, '0').replace(/[iIlL]/g, '1')
    : cleanPassword.toUpperCase();
  if ((error || !data.user) && fixedPassword !== cleanPassword) {
    ({ data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password: fixedPassword }));
  }
  if (error || !data.user) {
    return {
      error:
        'Correo o contraseña incorrectos. Usa la contraseña del ÚLTIMO correo o WhatsApp que te enviamos (cada envío nueva reemplaza la anterior), o toca "¿Olvidaste tu contraseña?" para crear una nueva.',
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return { error: 'Tu cuenta existe pero aún no tiene un perfil 403 asociado. Contacta al equipo de 403.' };
  }

  // Tu cuenta pertenece a la ciudad para la que fuiste aprobado — no se
  // puede usar para entrar a la página de otra ciudad distinta.
  if (eventId && profile.event_id && profile.event_id !== eventId) {
    // Entró desde la página de otra ciudad: se le lleva a la suya (con la
    // sesión ya iniciada) en vez de mostrarle un error.
    const { data: ev } = await supabase.from('events').select('slug').eq('id', profile.event_id).maybeSingle();
    if (ev?.slug) return { redirectSlug: String(ev.slug) };
    await supabase.auth.signOut();
    return {
      error: 'Esta cuenta pertenece a otra ciudad de 403. Inicia sesión desde la página de esa ciudad.',
    };
  }

  return { user: mapProfile(profile) };
};

// "Entrar con enlace a mi correo" (Edge Function magic-login): manda un
// botón de un solo uso al correo. Siempre responde lo mismo, exista o no.
export const requestMagicLogin = async (email: string): Promise<{ message?: string; error?: string }> => {
  const { data, error } = await supabase.functions.invoke('magic-login', { body: { email } });
  if (error) {
    try {
      const ctx = (error as { context?: Response }).context;
      const j = ctx ? await ctx.json() : null;
      if (j?.error) return { error: String(j.error) };
    } catch {
      /* sin detalle */
    }
    return { error: 'No se pudo enviar el enlace. Intenta de nuevo en un momento.' };
  }
  return { message: (data as { message?: string })?.message };
};

export const signOutUser = async (): Promise<void> => {
  await supabase.auth.signOut();
};

// Manda el correo de recuperación de contraseña (lo maneja Supabase Auth
// directamente — la plantilla y el remitente se configuran del lado de
// Supabase, no aquí). El link del correo trae al usuario de vuelta a
// /reset-password con una sesión temporal ya activa, desde donde puede
// definir su nueva contraseña con changePassword() de abajo.
export const sendPasswordResetEmail = async (
  email: string
): Promise<{ success: boolean; error?: string }> => {
  const { error } = await supabase.auth.resetPasswordForEmail(stripSpaces(email).toLowerCase(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  // Por seguridad, Supabase no distingue "no existe" de "ya se mandó" en su
  // respuesta normal — igual devolvemos éxito salvo un error real (de red,
  // de formato, etc.) para no filtrar qué correos están registrados.
  if (error) return { success: false, error: error.message };
  return { success: true };
};

// Permite al invitado cambiar la contraseña temporal que le enviamos por
// correo al aprobar su solicitud, por una que él prefiera.
export const changePassword = async (
  newPassword: string
): Promise<{ success: boolean; error?: string }> => {
  if (/\s/.test(newPassword)) {
    return { success: false, error: 'La contraseña no puede tener espacios.' };
  }
  if (newPassword.length < 8) {
    return { success: false, error: 'La nueva contraseña debe tener al menos 8 caracteres.' };
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { success: false, error: error.message };
  return { success: true };
};

// Autoregistro de invitado aprobado: crea la cuenta de Auth y canjea el código.
//
// IMPORTANTE: esta función es "auto-reparable". Si el usuario ya tiene una
// cuenta de Auth creada de un intento anterior (código equivocado la primera
// vez, conexión caída a medio proceso, doble clic, etc.), Supabase devuelve
// "User already registered" en el signUp. Antes, eso dejaba a la persona
// atrapada para siempre: no podía "registrarse" (la cuenta ya existía) pero
// tampoco tenía perfil (nunca se llegó a canjear el código). Ahora, si el
// signUp falla por esa razón, intentamos iniciar sesión con la contraseña que
// la persona acaba de escribir y seguimos con el canje normalmente.
export const registerWithInvitation = async (
  email: string,
  password: string,
  invitationCode: string
): Promise<{ user?: UserAccount; error?: string }> => {
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });

  let hasSession = !!signUpData?.session;

  if (signUpError) {
    const alreadyRegistered = /already registered|already exists/i.test(signUpError.message);

    if (!alreadyRegistered) {
      return { error: signUpError.message };
    }

    // La cuenta de Auth ya existía. Probamos entrar con la contraseña que
    // la persona ingresó ahora mismo en este formulario.
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    if (signInError) {
      // Puede que ya haya completado la activación antes (perfil ya existe)
      // o que simplemente esté escribiendo mal la contraseña de esa cuenta.
      return {
        error:
          'Ya existe una cuenta con este correo. Si ya activaste tu invitación antes, ve a "Iniciar Sesión" con tu contraseña. Si no la recuerdas, usa la opción de recuperar contraseña — no vuelvas a intentar "Activar Invitación" con otra contraseña.',
      };
    }

    hasSession = true;
  }

  // Si la confirmación de correo está activada en el proyecto, puede no haber
  // sesión inmediata tras el signUp. Intentamos iniciar sesión igualmente.
  if (!hasSession) {
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      return {
        error:
          'Cuenta creada. Si tu proyecto requiere confirmación por correo, verifica tu bandeja y luego inicia sesión para activar tu invitación.',
      };
    }
  }

  const { error: redeemError } = await supabase.rpc('redeem_invitation', {
    p_code: invitationCode.trim(),
  });

  if (redeemError) {
    // Si el canje falla (p. ej. porque ya se había canjeado en un intento
    // previo que sí llegó hasta aquí), revisamos si el perfil ya existe antes
    // de reportar error — así no bloqueamos a alguien que en realidad ya
    // completó su registro.
    const existingUser = await getCurrentUser();
    if (existingUser) {
      return { user: existingUser };
    }
    return { error: redeemError.message };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { error: 'No se pudo cargar tu perfil después del registro. Intenta iniciar sesión.' };
  }
  return { user };
};

export const updateProfile = async (
  userId: string,
  updates: Partial<Pick<UserAccount, 'fullName' | 'city' | 'phone' | 'instagram' | 'tiktok'>>
): Promise<UserAccount | null> => {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: updates.fullName,
      city: updates.city,
      phone: updates.phone,
      instagram: updates.instagram,
      tiktok: updates.tiktok,
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error || !data) return null;
  return mapProfile(data);
};

export const refreshUser = async (userId: string): Promise<UserAccount | null> => {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error || !data) return null;
  return mapProfile(data);
};

// ---------------------------------------------------------------------------
// Solicitudes de acceso
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Notificación de WhatsApp al admin (solicitud o compra nueva). Nunca
// bloquea ni rompe el flujo del usuario si falla — solo se registra en
// consola, la persona que está solicitando/comprando no debe notarlo.
//
// El mensaje se arma DENTRO de la función del servidor (nunca se manda
// texto libre desde aquí) — así, aunque alguien intente llamar a la
// función directo, no puede inyectar contenido arbitrario al WhatsApp
// real del admin.
// ---------------------------------------------------------------------------
const notifyAdminWhatsApp = (type: 'new_request' | 'new_purchase', fields: Record<string, string | number>) => {
  supabase.functions.invoke('notify-whatsapp', { body: { type, fields } }).catch((err: unknown) => {
    console.error('❌ 403 — Error enviando notificación de WhatsApp:', err);
  });
};

// Versiones vigentes de las políticas — deben coincidir con el pie de
// página de /privacidad y /terminos. Cámbialas ahí y aquí cuando publiques
// una actualización real de esos textos.
export const PRIVACY_POLICY_VERSION = '2026-08-30';
export const TERMS_VERSION = '2026-08-30';

export const saveAccessRequest = async (
  req: Pick<
    AccessRequest,
    'fullName' | 'city' | 'email' | 'phone' | 'instagram' | 'tiktok' | 'promoterCodeUsed' | 'referralCodeUsed'
  >,
  eventId: string | undefined,
  consent: { birthdate: string; privacyConsent: boolean; socialReviewConsent: boolean; marketingConsent: boolean }
): Promise<{ data?: AccessRequest; error?: string }> => {
  const { data, error } = await supabase
    .rpc('submit_access_request', {
      p_full_name: req.fullName,
      p_city: req.city,
      p_email: req.email,
      p_phone: req.phone,
      p_instagram: req.instagram,
      p_tiktok: req.tiktok ?? null,
      p_event_id: eventId ?? null,
      p_birthdate: consent.birthdate,
      p_privacy_consent: consent.privacyConsent,
      p_social_review_consent: consent.socialReviewConsent,
      p_marketing_consent: consent.marketingConsent,
      p_privacy_policy_version: PRIVACY_POLICY_VERSION,
      p_terms_version: TERMS_VERSION,
      p_promoter_code_used: req.promoterCodeUsed?.trim() ? req.promoterCodeUsed.trim().toUpperCase() : null,
      p_referral_code_used: req.referralCodeUsed?.trim() ? req.referralCodeUsed.trim().toUpperCase() : null,
    })
    .single();

  if (error || !data) {
    const msg = error?.message ?? '';
    if (msg.includes('DUPLICATE_REQUEST')) {
      return {
        error:
          'Ya existe una solicitud registrada con este correo para este evento. Si crees que esto es un error, escríbenos por WhatsApp.',
      };
    }
    if (msg.includes('UNDER_AGE')) {
      return { error: 'No cumples la edad mínima requerida para este evento. No podemos procesar tu solicitud.' };
    }
    if (msg.includes('INVALID_PROMOTER_CODE')) {
      return { error: 'El código de Arconte que ingresaste no es válido. Corrígelo o déjalo vacío para continuar.' };
    }
    if (msg.includes('INVALID_REFERRAL_CODE')) {
      return { error: 'El código de Referido que ingresaste no es válido. Corrígelo o déjalo vacío para continuar.' };
    }
    if (msg.includes('OWN_REFERRAL_CODE')) {
      return { error: 'No puedes usar tu propio código de Referido. Bórralo para continuar.' };
    }
    if (msg.includes('REFERRAL_CODE_EXHAUSTED')) {
      return { error: 'Ese código de Referido ya llegó a su límite de usos. Corrígelo o déjalo vacío para continuar.' };
    }
    if (msg.includes('CONSENT_REQUIRED')) {
      return { error: 'Debes aceptar la Política de Privacidad y autorizar la revisión de tus redes para continuar.' };
    }
    if (msg.includes('WAITING_ROOM')) {
      return { error: 'Las solicitudes de esta ciudad aún no están abiertas. Intenta de nuevo en un momento.' };
    }
    if (msg.includes('FUTURE_BIRTHDATE') || msg.includes('INVALID_BIRTHDATE')) {
      return { error: 'Revisa tu fecha de nacimiento: no parece válida.' };
    }
    if (msg.includes('BIRTHDATE_REQUIRED')) {
      return { error: 'Tu fecha de nacimiento es obligatoria.' };
    }
    return { error: error?.message || 'No se pudo enviar la solicitud.' };
  }

  const mapped = mapAccessRequest(data);

  // -------------------------------------------------------------------------
  // Enviar correo de confirmación de solicitud recibida
  // -------------------------------------------------------------------------

  const { data: emailData, error: emailError } = await supabase.functions.invoke(
    'send-request-confirmation',
    {
      body: {
        requestId: mapped.id,
      },
    }
  );

  if (emailError) {
    console.error('❌ 403 — Error enviando correo de solicitud recibida:', emailError);
  } else {
    console.log('📧 403 — Correo de solicitud recibida enviado:', emailData);
  }

  notifyAdminWhatsApp('new_request', {
    fullName: mapped.fullName,
    city: mapped.city,
    email: mapped.email,
  });

  return { data: mapped };
};

export const lookupAccessRequest = async (query: string): Promise<AccessRequest | null> => {
  const { data, error } = await supabase.rpc('lookup_access_request', { p_query: query.trim() });
  if (error || !data || data.length === 0) return null;
  const row = data[0];
  return {
    id: row.id,
    fullName: row.full_name,
    city: row.city,
    email: row.email ?? '',
    phone: '',
    instagram: row.instagram ?? '',
    status: row.status,
    createdAt: row.created_at,
    invitationCode: row.invitation_code ?? undefined,
  };
};

// ---------------------------------------------------------------------------
// Cortesías de promotor
// ---------------------------------------------------------------------------

// Un promotor regala una cortesía. Ya no queda pendiente de que el
// invitado "active" nada: la Edge Function create-courtesy crea la cuenta
// directamente (correo + contraseña simple) y le manda el correo con esas
// credenciales listas, igual que pasa al aprobar una solicitud normal.
export const addPromoterCourtesy = async (
  courtesyData: Omit<
    PromoterCourtesy,
    'id' | 'createdAt' | 'status' | 'courtesyCode' | 'promoterId' | 'promoterCode'
  >
): Promise<{ success: boolean; error?: string; courtesy?: { id: string; courtesyCode: string } }> => {
  const { data, error } = await supabase.functions.invoke('create-courtesy', {
    body: {
      guestName: courtesyData.guestName,
      guestCity: courtesyData.guestCity,
      guestEmail: courtesyData.guestEmail,
      guestPhone: courtesyData.guestPhone,
      guestInstagram: courtesyData.guestInstagram,
      guestTiktok: courtesyData.guestTiktok ?? null,
      ticketTier: courtesyData.ticketTier,
    },
  });

  if (error) return { success: false, error: error.message };
  if (!data?.success) return { success: false, error: data?.error || 'No se pudo crear la cortesía.' };

  return { success: true, courtesy: data.courtesy };
};

export const getPromoterCourtesies = async (promoterId: string): Promise<PromoterCourtesy[]> => {
  const { data, error } = await supabase
    .from('promoter_courtesies')
    .select('*')
    .eq('promoter_id', promoterId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data.map((row: any) => ({
    id: row.id,
    promoterId: row.promoter_id,
    promoterCode: row.promoter_code,
    guestName: row.guest_name,
    guestCity: row.guest_city ?? '',
    guestEmail: row.guest_email,
    guestPhone: row.guest_phone ?? '',
    guestInstagram: row.guest_instagram ?? '',
    guestTiktok: row.guest_tiktok ?? undefined,
    courtesyCode: row.courtesy_code,
    status: row.status,
    createdAt: row.created_at,
    ticketTier: row.ticket_tier ?? undefined,
  }));
};

// ---------------------------------------------------------------------------
// Entradas
// ---------------------------------------------------------------------------

export const getPurchasedTickets = async (userId: string): Promise<PurchasedTicket[]> => {
  const { data, error } = await supabase
    .from('purchased_tickets')
    .select('*')
    .eq('user_id', userId)
    .order('purchase_date', { ascending: false });

  if (error || !data) return [];
  return data.map(mapTicket);
};

// Cuántas entradas de esta localidad ya están vendidas/reservadas — para
// respetar el aforo máximo que se configura en King (0 = sin límite).
// Verifica si un código de promotor es real antes de aplicar el
// descuento — antes esto solo revisaba si el texto contenía "ARCONTE" o
// "403", lo cual dejaba aplicar el descuento con cualquier código
// inventado. Ahora sí se confirma contra la base de datos.
export const validatePromoterCode = async (code: string): Promise<boolean> => {
  const { data, error } = await supabase.rpc('validate_promoter_code', { p_code: code });
  if (error) return false;
  return !!data;
};

// ---------------------------------------------------------------------------
// Programa de Referidos
// ---------------------------------------------------------------------------

// Campo unificado (registro y compra): acepta un código de Arconte O de
// Referido, y el servidor detecta cuál es de los dos.
export const validateAccessCode = async (
  code: string,
  eventId?: string
): Promise<{ valid: boolean; type: 'promoter' | 'referral' | null; ownCode?: boolean; referralsOff?: boolean }> => {
  if (!code.trim()) return { valid: false, type: null };
  // Con el evento, la base sabe si los códigos de Referido aplican en esta
  // edición. Si esa versión aún no existe, se usa la de siempre.
  let res = eventId
    ? await supabase.rpc('validate_access_code', { p_code: code.trim(), p_event_id: eventId })
    : await supabase.rpc('validate_access_code', { p_code: code.trim() });
  if (res.error && eventId) res = await supabase.rpc('validate_access_code', { p_code: code.trim() });
  const { data, error } = res;
  if (error || !data) return { valid: false, type: null };
  // Su propio código de Referido: no se puede usar en uno mismo.
  if (data.reason === 'OWN_CODE') return { valid: false, type: null, ownCode: true };
  if (data.reason === 'REFERRALS_DISABLED') return { valid: false, type: 'referral', referralsOff: true };
  return { valid: !!data.valid, type: data.type ?? null };
};

export const REFERRALS_OFF_MESSAGE = 'Los códigos de Referido no aplican en esta edición. Puedes usar un código de Arconte.';

export const OWN_REFERRAL_MESSAGE =
  'No puedes usar tu propio código de Referido. Compártelo: tus amigos tienen 5% de descuento y tú ganas Saldo 403.';

// Genera (o recupera, si ya existe) el código de Referido propio del
// invitado actual. Solo funciona para aprobados que NO son Arconte — el
// servidor rechaza a cualquier otro rol.
export const generateReferralCode = async (): Promise<{ code?: string; error?: string }> => {
  const { data, error } = await supabase.rpc('generate_referral_code');
  if (error) {
    if (error.message.includes('REFERRALS_DISABLED')) {
      return { error: 'El Programa de Referidos no está activo en esta edición.' };
    }
    if (error.message.includes('ONLY_GUESTS_CAN_REFER')) {
      return { error: 'El Programa de Referidos es solo para invitados aprobados que no son Arconte.' };
    }
    return { error: error.message || 'No se pudo generar tu código de Referido.' };
  }
  return { code: data as string };
};

// ---------------------------------------------------------------------------
// Verificar el estado real de un pago con tarjeta (dLocal Go) después de
// volver de la autenticación 3DS — nunca confía en los parámetros de la
// URL por sí solos, el servidor le pregunta a dLocal Go directamente,
// usando el order_id que NOSOTROS guardamos, si el pago de verdad se
// aprobó.
// ---------------------------------------------------------------------------
export const verifyDlocalGoPayment = async (
  pendingPurchaseId: string
): Promise<{ approved?: boolean; pending?: boolean; error?: string }> => {
  const { data, error } = await supabase.functions.invoke('dlocalgo-verify-status', {
    body: { pendingPurchaseId },
  });
  if (error) {
    return { error: error.message || 'No se pudo confirmar el pago.' };
  }
  if (data?.error) {
    return { error: data.error };
  }
  return { approved: !!data?.approved, pending: !!data?.pending };
};

// Cupos ocupados de una localidad. Se calcula en el servidor
// (tier_sold_quantity) porque el navegador solo puede leer SUS propias
// compras — y ahí ya no cuentan intentos de tarjeta abandonados ni
// transferencias vencidas. Si esa función aún no existe (SQL sin correr),
// se usa el conteo anterior para no romper la compra.
export const getTierSoldQuantity = async (eventId: string, tierId: string): Promise<number> => {
  const rpc = await supabase.rpc('tier_sold_quantity', { p_event_id: eventId, p_tier: tierId });
  if (!rpc.error && typeof rpc.data === 'number') return rpc.data;

  const { data, error } = await supabase
    .from('purchased_tickets')
    .select('quantity')
    .eq('event_id', eventId)
    .eq('ticket_tier', tierId)
    .in('status', ['valid', 'pending_verification', 'used']);
  if (error || !data) return 0;
  return data.reduce((sum, r) => sum + (r.quantity || 0), 0);
};

// ---------------------------------------------------------------------------
// Transferencias: referencia de pago y comprobante
// ---------------------------------------------------------------------------

// Referencia única del comprador (ej. 403-K7M2) para la descripción de la
// transferencia. La crea el servidor la primera vez.
export const getMyPaymentReference = async (): Promise<string | null> => {
  const { data, error } = await supabase.rpc('my_payment_reference');
  if (error || typeof data !== 'string') return null;
  return data;
};

const RECEIPT_MAX_BYTES = 8 * 1024 * 1024;
const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

// Sube el comprobante al bucket privado "transfer-receipts" (carpeta del
// propio usuario) y lo asocia a la compra pendiente desde el servidor.
export const uploadTransferReceipt = async (
  ticketId: string,
  file: File,
  kind: 'ticket' | 'upgrade' = 'ticket'
): Promise<{ receiptPath?: string; receiptUploadedAt?: string; error?: string }> => {
  if (file.size > RECEIPT_MAX_BYTES) return { error: 'El archivo pesa más de 8 MB. Sube una captura más liviana.' };
  const type = (file.type || '').toLowerCase();
  if (type && !RECEIPT_TYPES.includes(type)) return { error: 'Sube una imagen (JPG, PNG) o un PDF.' };

  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  if (!uid) return { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };

  const rawExt = (file.name.split('.').pop() || '').toLowerCase();
  const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : type === 'application/pdf' ? 'pdf' : 'jpg';
  const path = `${uid}/${ticketId}-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('transfer-receipts')
    .upload(path, file, { upsert: false, contentType: type || undefined });
  if (upErr) return { error: 'No se pudo subir el comprobante. Revisa tu conexión e intenta de nuevo.' };

  const { data, error } =
    kind === 'upgrade'
      ? await supabase.rpc('attach_upgrade_receipt', { p_upgrade_id: ticketId, p_path: path })
      : await supabase.rpc('attach_transfer_receipt', { p_ticket_id: ticketId, p_path: path });
  if (error) return { error: error.message || 'No se pudo guardar el comprobante.' };
  return { receiptPath: path, receiptUploadedAt: typeof data === 'string' ? data : new Date().toISOString() };
};

// ---------------------------------------------------------------------------
// Lista de espera, mejoras de entrada y cambio de nombre del acompañante
// ---------------------------------------------------------------------------

const rpcError = (error: { message?: string } | null, fallback: string) => {
  const msg = error?.message || '';
  if (msg.includes('TIER_SOLD_OUT')) return 'Esa localidad está agotada en este momento.';
  return msg || fallback;
};

const mapAvailability = (d: any): TierAvailability => ({
  capacity: Number(d?.capacity ?? 0),
  sold: Number(d?.sold ?? 0),
  held: Number(d?.held ?? 0),
  available: d?.available == null ? null : Number(d.available),
  waitlistStatus: d?.waitlistStatus ?? null,
  waitlistPosition: d?.waitlistPosition ?? null,
  holdUntil: d?.holdUntil ?? null,
  waitlistSeats: d?.waitlistSeats ?? null,
  pass: Number(d?.pass ?? 0),
});

// Cupos disponibles para quien pregunta (descuenta lo reservado por la
// lista de espera para otros). null si el SQL aún no se corrió.
// Mis pases de compra activos en este evento (King → "Habilitar compra").
// [] si no tengo o si el SQL aún no se corrió.
export const getMyPurchasePasses = async (eventId: string): Promise<MyPurchasePass[]> => {
  const { data, error } = await supabase.rpc('my_purchase_passes', { p_event_id: eventId });
  if (error || !Array.isArray(data)) return [];
  return data
    .map((d: any) => ({ tierId: String(d.tierId), seatsLeft: Number(d.seatsLeft) || 0, expiresAt: String(d.expiresAt) }))
    .filter(p => p.seatsLeft > 0);
};

export const getTierAvailability = async (eventId: string, tierId: string): Promise<TierAvailability | null> => {
  const { data, error } = await supabase.rpc('tier_availability', { p_event_id: eventId, p_tier: tierId });
  if (error || !data) return null;
  return mapAvailability(data);
};

export const joinWaitlist = async (
  eventId: string,
  tierId: string,
  seats: number
): Promise<{ data?: TierAvailability; error?: string }> => {
  const { data, error } = await supabase.rpc('join_waitlist', { p_event_id: eventId, p_tier: tierId, p_seats: seats });
  if (error || !data) return { error: rpcError(error, 'No se pudo unir a la lista de espera.') };
  return { data: mapAvailability(data) };
};

export const leaveWaitlist = async (eventId: string, tierId: string): Promise<{ error?: string }> => {
  const { error } = await supabase.rpc('leave_waitlist', { p_event_id: eventId, p_tier: tierId });
  return error ? { error: rpcError(error, 'No se pudo salir de la lista.') } : {};
};

export const getMyWaitlist = async (eventId: string): Promise<WaitlistEntry[]> => {
  const { data, error } = await supabase
    .from('tier_waitlist')
    .select('id, event_id, tier_id, seats, status, hold_until, created_at')
    .eq('event_id', eventId)
    .in('status', ['waiting', 'offered'])
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return data
    .map((r: any) => ({
      id: r.id,
      eventId: r.event_id,
      tierId: r.tier_id,
      seats: r.seats,
      status: r.status,
      holdUntil: r.hold_until ?? undefined,
      createdAt: r.created_at,
    }))
    .filter((w: WaitlistEntry) => w.status === 'waiting' || !w.holdUntil || new Date(w.holdUntil) > new Date());
};

const mapUpgrade = (r: any): TicketUpgrade => ({
  id: r.id,
  ticketId: r.ticket_id,
  eventId: r.event_id ?? undefined,
  fromTier: r.from_tier,
  fromTierName: r.from_tier_name ?? undefined,
  toTier: r.to_tier,
  toTierName: r.to_tier_name ?? undefined,
  priceDifference: Number(r.price_difference),
  cardFee: Number(r.card_fee ?? 0),
  amount: Number(r.amount),
  currency: r.currency ?? 'USD',
  method: r.method,
  status: r.status,
  bankAccountId: r.bank_account_id ?? undefined,
  transferBank: r.transfer_bank ?? undefined,
  paymentReference: r.payment_reference ?? undefined,
  receiptPath: r.receipt_path ?? undefined,
  receiptUploadedAt: r.receipt_uploaded_at ?? undefined,
  expiredAt: r.expired_at ?? undefined,
  createdAt: r.created_at,
});

export const requestTicketUpgrade = async (input: {
  ticketId: string;
  toTier: string;
  method: 'transfer' | 'card';
  bankAccountId?: string;
  transferBank?: 'pichincha' | 'otro';
}): Promise<{ data?: TicketUpgrade; error?: string }> => {
  const { data, error } = await supabase.rpc('request_ticket_upgrade', {
    p_ticket_id: input.ticketId,
    p_to_tier: input.toTier,
    p_method: input.method,
    p_bank_account_id: input.bankAccountId ?? null,
    p_transfer_bank: input.transferBank ?? null,
  });
  if (error || !data) return { error: rpcError(error, 'No se pudo solicitar la mejora.') };
  return { data: mapUpgrade(Array.isArray(data) ? data[0] : data) };
};

export const getMyUpgrades = async (): Promise<TicketUpgrade[]> => {
  const { data, error } = await supabase
    .from('ticket_upgrades')
    .select('*')
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data.map(mapUpgrade);
};

export const cancelTicketUpgrade = async (upgradeId: string): Promise<{ error?: string }> => {
  const { error } = await supabase.rpc('cancel_ticket_upgrade', { p_upgrade_id: upgradeId });
  return error ? { error: rpcError(error, 'No se pudo cancelar.') } : {};
};

export const verifyDlocalGoUpgrade = async (
  upgradeId: string
): Promise<{ approved?: boolean; pending?: boolean; error?: string }> => {
  const { data, error } = await supabase.functions.invoke('dlocalgo-verify-status', { body: { upgradeId } });
  if (error) return { error: error.message || 'No se pudo confirmar el pago.' };
  if (data?.error) return { error: data.error };
  return { approved: !!data?.approved, pending: !!data?.pending };
};

export const renameCompanionTicket = async (
  ticketId: string,
  newName: string
): Promise<{ name?: string; error?: string }> => {
  const { data, error } = await supabase.rpc('rename_companion_ticket', { p_ticket_id: ticketId, p_new_name: newName });
  if (error || typeof data !== 'string') return { error: rpcError(error, 'No se pudo cambiar el nombre.') };
  return { name: data };
};

// Nombre + Instagram de una persona del Palco / grupo (ver
// sql/migrations/migration-datos-palco.sql). Llenar el nombre genérico
// ("Acompañante 2 de …") no gasta el cambio de nombre.
export const updateGroupGuest = async (
  ticketId: string,
  fullName: string,
  instagram: string
): Promise<{ name?: string; instagram?: string; holderNameChanges?: number; error?: string }> => {
  const { data, error } = await supabase.rpc('update_group_guest', {
    p_ticket_id: ticketId,
    p_full_name: fullName,
    p_instagram: instagram,
  });
  if (error || !data) {
    if (error?.message?.includes('update_group_guest')) {
      return { error: 'Esta opción todavía no está activa. Intenta más tarde.' };
    }
    return { error: rpcError(error, 'No se pudieron guardar los datos.') };
  }
  const d = data as { name: string; instagram: string; holderNameChanges: number };
  return { name: d.name, instagram: d.instagram, holderNameChanges: d.holderNameChanges };
};

// Transferencia que ya pasó 48 h sin comprobante ni aprobación: el
// servidor la vence (y libera el cupo). Aquí solo sirve para mostrarla
// así mientras King la marca.
export const TRANSFER_EXPIRY_HOURS = 48;
export const isTransferStale = (t: PurchasedTicket): boolean =>
  t.status === 'pending_verification' &&
  ((!!t.bankAccountId &&
    !t.receiptPath &&
    Date.now() - new Date(t.purchaseDate).getTime() > TRANSFER_EXPIRY_HOURS * 3600 * 1000) ||
    (!t.bankAccountId &&
      !!t.cashPointId &&
      Date.now() - new Date(t.purchaseDate).getTime() > CASH_EXPIRY_HOURS * 3600 * 1000));

// Reserva para pagar en efectivo: 24 h para pagar en el local.
export const CASH_EXPIRY_HOURS = 24;
export const cashDeadline = (t: PurchasedTicket): Date =>
  new Date(new Date(t.purchaseDate).getTime() + CASH_EXPIRY_HOURS * 3600 * 1000);
/** Compra "en firme" esperando pago: transferencia enviada o reserva en efectivo. */
export const isCommittedPending = (t: PurchasedTicket): boolean =>
  t.status === 'pending_verification' && (!!t.bankAccountId || !!t.cashPointId);

const mapBankAccount = (row: any): BankAccount => ({
  id: row.id,
  eventId: row.event_id,
  bankName: row.bank_name,
  accountNumber: row.account_number,
  documentId: row.document_id,
  accountHolder: row.account_holder ?? undefined,
  qrImageUrl: row.qr_image_url ?? undefined,
  displayOrder: row.display_order ?? 0,
});

// Cuentas bancarias configuradas para este evento — el comprador elige cuál
// le facilita más. Ya no es una sola cuenta fija para todos los eventos.
export const getBankAccounts = async (eventId: string): Promise<BankAccount[]> => {
  const data = await publicSelect<any>(
    () => supabase.from('event_bank_accounts').select('*').eq('event_id', eventId).order('display_order', { ascending: true }),
    `event_bank_accounts?select=*&event_id=eq.${encodeURIComponent(eventId)}&order=display_order.asc`
  );
  return (data ?? []).map(mapBankAccount);
};

// Locales habilitados para pagar en efectivo en este evento (King → Eventos).
// Si el SQL aún no se corrió o no hay locales, devuelve [] y la web no
// muestra el botón de efectivo.
export const getCashPoints = async (eventId: string): Promise<CashPoint[]> => {
  const data = await publicSelect<any>(
    () =>
      supabase
        .from('cash_points')
        .select('id, event_id, name, address, hours, maps_url, display_order')
        .eq('event_id', eventId)
        .eq('active', true)
        .order('display_order', { ascending: true })
        .order('name', { ascending: true }),
    `cash_points?select=id,event_id,name,address,hours,maps_url,display_order&event_id=eq.${encodeURIComponent(eventId)}&active=eq.true&order=display_order.asc,name.asc`
  );
  if (!data) return [];
  return data.map((r: any) => ({
    id: r.id,
    eventId: r.event_id,
    name: r.name,
    address: r.address ?? undefined,
    hours: r.hours ?? undefined,
    mapsUrl: r.maps_url ?? undefined,
    displayOrder: r.display_order ?? 0,
  }));
};

// Mensajes de los códigos de premio (2×1, descuento, Saldo 403).
const PROMO_MESSAGES: Record<string, string> = {
  PROMO_NOT_FOUND: 'Ese código no existe. Revisa que esté bien escrito.',
  PROMO_INACTIVE: 'Ese código está pausado por ahora.',
  PROMO_NOT_STARTED: 'Ese código todavía no está activo.',
  PROMO_EXPIRED: 'Ese código ya venció.',
  PROMO_WRONG_CITY: 'Ese código no es válido para esta ciudad.',
  PROMO_WRONG_TIER: 'Ese código no aplica a esta localidad.',
  PROMO_SOLD_OUT: 'Ese código ya se agotó.',
  PROMO_ALREADY_USED: 'Ya usaste este código.',
  PROMO_NOT_COMBINABLE: 'El código de premio no se combina con el de Arconte o Referido. Usa solo uno.',
  PROMO_NEEDS_TWO: 'El 2×1 necesita 2 entradas: agrega a tu acompañante (pagas solo 1).',
  PROMO_NOT_SALDO: 'Ese código se usa al comprar tu entrada, no como saldo.',
  OWN_REFERRAL_CODE: 'No puedes usar tu propio código de Referido. Compártelo: tus amigos tienen 5% de descuento y tú ganas Saldo 403.',
};

export const promoErrorMessage = (msg?: string): string | null => {
  if (!msg) return null;
  const key = Object.keys(PROMO_MESSAGES).find(k => msg.includes(k));
  return key ? PROMO_MESSAGES[key] : null;
};

export interface PromoCheck {
  valid: boolean;
  message?: string;
  code?: string;
  kind?: 'two_for_one' | 'fixed' | 'percent' | 'saldo';
  value?: number;
  tierIds?: string[];
}

// ¿Sirve este código de premio en esta ciudad? (la localidad se revisa en
// la compra: si no aplica, se avisa sin quitar el código).
export const checkPromoCode = async (code: string, eventId?: string): Promise<PromoCheck> => {
  const { data, error } = await supabase.rpc('check_promo_code', {
    p_code: code.trim(),
    p_event_id: eventId ?? null,
    p_tier: null,
  });
  if (error || !data) return { valid: false, message: 'Código no reconocido o expirado' };
  const d = data as any;
  return {
    valid: !!d.valid,
    message: d.valid ? undefined : promoErrorMessage(d.reason) ?? 'Código no reconocido o expirado',
    code: d.code,
    kind: d.kind,
    value: Number(d.value ?? 0),
    tierIds: Array.isArray(d.tierIds) ? d.tierIds : [],
  };
};

export interface AutoPromo {
  code: string;
  kind: 'two_for_one' | 'fixed' | 'percent';
  value: number;
  tierIds: string[];
  expiresAt: string | null;
  /** false = esta persona ya la usó. */
  availableForMe: boolean;
}

// Promociones automáticas (sin código) vigentes en una ciudad — se activan
// desde King -> Códigos. [] si no hay o si el SQL aún no se ejecutó.
export const getAutoPromos = async (eventId: string): Promise<AutoPromo[]> => {
  const { data, error } = await supabase.rpc('get_auto_promos', { p_event_id: eventId });
  if (error || !Array.isArray(data)) return [];
  return (data as any[]).map(d => ({
    code: d.code,
    kind: d.kind,
    value: Number(d.value ?? 0),
    tierIds: Array.isArray(d.tierIds) ? d.tierIds : [],
    expiresAt: d.expiresAt ?? null,
    availableForMe: d.availableForMe !== false,
  }));
};

// Canjea un código de Saldo 403: lo suma a la cuenta.
export const redeemPromoSaldo = async (code: string): Promise<{ added?: number; saldo?: number; error?: string }> => {
  const { data, error } = await supabase.rpc('redeem_promo_saldo', { p_code: code.trim() });
  if (error || !data) return { error: promoErrorMessage(error?.message) ?? 'No se pudo canjear el código.' };
  return { added: Number((data as any).added ?? 0), saldo: Number((data as any).saldo ?? 0) };
};

export const savePurchasedTicket = async (
  ticket: Omit<PurchasedTicket, 'id' | 'purchaseDate'>,
  eventId?: string
): Promise<{ data?: PurchasedTicket; groupTickets?: PurchasedTicket[]; error?: string }> => {
  // Compra para 2 o 3 personas (tú + acompañantes): una fila POR PERSONA,
  // cada una con su propio QR — mismo mecanismo que el Palco
  // (group_batch_id). El cobro completo queda en la fila del titular.
  const companionNames = [ticket.companion?.fullName, ticket.companion2?.fullName]
    .map(n => (n ?? '').trim())
    .filter(Boolean);
  if (ticket.quantity > 1 && companionNames.length > 0) {
    const res = await savePalcoPurchase(ticket, companionNames.slice(0, ticket.quantity - 1), eventId, {
      companion: ticket.companion ?? null,
      companion2: ticket.companion2 ?? null,
    });
    if (!res.data) return { error: res.error };
    const primaryTicket = res.data.find(t => t.isGroupPrimary) ?? res.data[0];
    return { data: primaryTicket, groupTickets: res.data };
  }

  const { data, error } = await supabase
    .from('purchased_tickets')
    .insert({
      user_id: ticket.userId,
      buyer_name: ticket.buyerName,
      buyer_email: ticket.buyerEmail,
      ticket_tier: ticket.ticketTier,
      tier_name: ticket.tierName,
      quantity: ticket.quantity,
      unit_price: ticket.unitPrice,
      discount_applied: ticket.discountApplied,
      total_price: ticket.totalPrice,
      currency: ticket.currency,
      promoter_code_used: ticket.promoterCodeUsed ?? null,
      referral_code_used: ticket.referralCodeUsed ?? null,
      promo_code_used: ticket.promoCodeUsed ?? null,
      saldo_403_applied: ticket.saldo403Applied ?? 0,
      qr_payload: ticket.qrPayload,
      companion: ticket.companion ?? null,
      companion2: ticket.companion2 ?? null,
      status: ticket.status,
      transfer_bank: ticket.transferBank ?? null,
      bank_account_id: ticket.bankAccountId ?? null,
      ...(ticket.cashPointId ? { cash_point_id: ticket.cashPointId } : {}),
      event_id: eventId ?? null,
      // Entrada comprada DESPUÉS para un acompañante (1 sola entrada con
      // sus datos): el QR es de esa persona, así que el pase y la puerta
      // deben mostrar SU nombre, no el de quien la pagó.
      group_holder_name:
        ticket.quantity === 1 && ticket.companion?.fullName ? ticket.companion.fullName.trim() : null,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (error?.message?.includes('PURCHASE_DEADLINE_PASSED')) {
      return {
        error:
          'Tu plazo de compra ya venció (24 horas desde tu aprobación, o el día anterior al evento). Contacta al equipo de 403 por WhatsApp si crees que esto es un error.',
      };
    }
    if (error?.message?.includes('DUPLICATE_PURCHASE_DETECTED')) {
      return {
        error:
          'Ya registramos una compra igual a esta hace un momento — evita hacer doble click. Si crees que esto es un error, contacta al equipo de 403 por WhatsApp.',
      };
    }
    if (error?.message?.includes('INSUFFICIENT_SALDO_403')) {
      return { error: 'Tu Saldo 403 ya no alcanza para esto — actualiza la página e intenta de nuevo.' };
    }
    if (error?.message?.includes('TIER_SOLD_OUT')) {
      return { error: 'Esa localidad se acaba de agotar. Puedes unirte a la lista de espera y te avisamos si se libera un cupo.' };
    }
    if (error?.message?.includes('TIER_EXCLUSIVE')) {
      return { error: 'Tu acceso a esta localidad exclusiva venció o ya lo usaste. Escríbenos por WhatsApp.' };
    }
    const promoErr = promoErrorMessage(error?.message);
    if (promoErr) return { error: promoErr };
    if (error?.message?.includes('PRICE_MISMATCH') || error?.message?.includes('INVALID_TIER')) {
      return { error: 'El precio de esta localidad cambió o el código ya no es válido. Actualiza la página e intenta de nuevo.' };
    }
    if (error?.message?.includes('CASH_POINT_UNAVAILABLE')) {
      return { error: 'Ese local ya no recibe pagos en efectivo. Actualiza la página y elige otro.' };
    }
    if (error?.message?.includes('INVALID_PURCHASE')) {
      return { error: 'No pudimos registrar esta compra. Actualiza la página e intenta de nuevo.' };
    }
    return { error: error?.message || 'No se pudo registrar la compra.' };
  }
  const mappedTicket = mapTicket(data);

  notifyAdminWhatsApp('new_purchase', {
    buyerName: mappedTicket.buyerName,
    tierName: mappedTicket.tierName,
    quantity: mappedTicket.quantity,
    totalFormatted: formatMoney(mappedTicket.totalPrice, mappedTicket.currency),
  });

  return { data: mappedTicket };
};

// ---------------------------------------------------------------------------
// Compra de "Palco" (localidad tipo grupo, precio fijo por paquete) — crea
// UNA fila por persona (titular + acompañantes), cada una con su propio QR,
// en vez de una sola fila con quantity > 1. Todas comparten group_batch_id
// para poder mostrarse juntas y para que King apruebe/rechace el pago de
// todo el grupo de una sola vez. El precio total queda en la fila del
// titular (is_group_primary = true); las demás quedan en $0 para no
// duplicar el ingreso en los reportes de Finanzas.
// ---------------------------------------------------------------------------
export const savePalcoPurchase = async (
  primary: Omit<PurchasedTicket, 'id' | 'purchaseDate'>,
  companionFullNames: string[],
  eventId?: string,
  // Solo para compras normales de 2–3 personas: se guardan los datos del
  // acompañante (nombre + Instagram) en la fila del titular, como siempre.
  primaryCompanions?: { companion: unknown; companion2: unknown }
): Promise<{ data?: PurchasedTicket[]; error?: string }> => {
  const groupBatchId = crypto.randomUUID();

  const baseRow = {
    user_id: primary.userId,
    buyer_name: primary.buyerName,
    buyer_email: primary.buyerEmail,
    ticket_tier: primary.ticketTier,
    tier_name: primary.tierName,
    currency: primary.currency,
    promoter_code_used: primary.promoterCodeUsed ?? null,
    referral_code_used: primary.referralCodeUsed ?? null,
    promo_code_used: primary.promoCodeUsed ?? null,
    qr_payload: 'PENDING_SERVER_QR',
    companion: null,
    status: primary.status,
    transfer_bank: primary.transferBank ?? null,
    bank_account_id: primary.bankAccountId ?? null,
    ...(primary.cashPointId ? { cash_point_id: primary.cashPointId } : {}),
    event_id: eventId ?? null,
    group_batch_id: groupBatchId,
  };

  const rows = [
    {
      ...baseRow,
      quantity: 1,
      unit_price: primary.unitPrice,
      discount_applied: primary.discountApplied,
      total_price: primary.totalPrice,
      saldo_403_applied: primary.saldo403Applied ?? 0,
      group_holder_name: primary.buyerName,
      is_group_primary: true,
      ...(primaryCompanions ?? {}),
    },
    ...companionFullNames.map(fullName => ({
      ...baseRow,
      // El código de Arconte/Referido va SOLO en la fila del titular (la que
      // lleva el cobro). Si se copiara aquí, cada acompañante contaría como
      // un "uso" más del código al aprobarse el pago (tope de 5 usos).
      promoter_code_used: null,
      referral_code_used: null,
      promo_code_used: null,
      quantity: 1,
      unit_price: 0,
      discount_applied: 0,
      total_price: 0,
      saldo_403_applied: 0,
      group_holder_name: fullName,
      is_group_primary: false,
    })),
  ];

  const { data, error } = await supabase.from('purchased_tickets').insert(rows).select('*');

  if (error || !data) {
    if (error?.message?.includes('PURCHASE_DEADLINE_PASSED')) {
      return {
        error:
          'Tu plazo de compra ya venció (24 horas desde tu aprobación, o el día anterior al evento). Contacta al equipo de 403 por WhatsApp si crees que esto es un error.',
      };
    }
    if (error?.message?.includes('DUPLICATE_PURCHASE_DETECTED')) {
      return { error: 'Ya registramos una compra igual hace un momento — evita hacer doble click. Revisa "Tus Pases" antes de intentar de nuevo.' };
    }
    if (error?.message?.includes('INSUFFICIENT_SALDO_403')) {
      return { error: 'Tu Saldo 403 ya no alcanza para esto — actualiza la página e intenta de nuevo.' };
    }
    if (error?.message?.includes('TIER_SOLD_OUT')) {
      return { error: 'Esa localidad se acaba de agotar. Puedes unirte a la lista de espera y te avisamos si se libera un cupo.' };
    }
    if (error?.message?.includes('TIER_EXCLUSIVE')) {
      return { error: 'Tu acceso a esta localidad exclusiva venció o ya lo usaste. Escríbenos por WhatsApp.' };
    }
    const promoErr = promoErrorMessage(error?.message);
    if (promoErr) return { error: promoErr };
    if (error?.message?.includes('PRICE_MISMATCH') || error?.message?.includes('INVALID_TIER')) {
      return { error: 'El precio de esta localidad cambió o el código ya no es válido. Actualiza la página e intenta de nuevo.' };
    }
    if (error?.message?.includes('CASH_POINT_UNAVAILABLE')) {
      return { error: 'Ese local ya no recibe pagos en efectivo. Actualiza la página y elige otro.' };
    }
    if (error?.message?.includes('INVALID_PURCHASE')) {
      return { error: 'No pudimos registrar esta compra. Actualiza la página e intenta de nuevo.' };
    }
    return { error: error?.message || 'No se pudo registrar la compra del Palco.' };
  }

  const mappedTickets = data.map(mapTicket);
  const primaryTicket = mappedTickets.find(t => t.isGroupPrimary) ?? mappedTickets[0];

  notifyAdminWhatsApp('new_purchase', {
    buyerName: primaryTicket.buyerName,
    tierName: `${primaryTicket.tierName} (${primaryCompanions ? '' : 'Palco · '}${mappedTickets.length} personas)`,
    quantity: mappedTickets.length,
    totalFormatted: formatMoney(primaryTicket.totalPrice, primaryTicket.currency),
  });

  return { data: mappedTickets };
};

// ---------------------------------------------------------------------------
// Configuración del evento (lectura pública; escritura solo desde king403)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Eventos (multi-ciudad). Lectura pública; escritura solo desde king403.
// ---------------------------------------------------------------------------

const mapTiers = (raw: any): TicketTier[] =>
  (Array.isArray(raw) ? raw : []).map((t: any) => ({
    id: t.id,
    name: t.name,
    price: t.price ?? t.priceUsd ?? 0,
    description: t.description ?? undefined,
    phaseLabel: t.phaseLabel ?? undefined,
    phaseStartDate: t.phaseStartDate ?? undefined,
    phaseEndDate: t.phaseEndDate ?? undefined,
    capacity: t.capacity ?? undefined,
    perks: Array.isArray(t.perks) ? t.perks : [],
    isGroupTier: t.isGroupTier ?? false,
    soldOut: t.soldOut === true,
    groupSize: t.groupSize ?? undefined,
    groupKind: t.groupKind === 'grupal' ? 'grupal' : undefined,
    exclusive: t.exclusive === true,
  }));

const mapEvent = (data: any): EventConfig => ({
  id: data.id,
  slug: data.slug,
  status: data.status,
  icon: data.icon ?? 'crown',
  eventName: data.event_name,
  edition: data.edition,
  city: data.city,
  country: data.country ?? 'Ecuador',
  currency: data.currency ?? 'USD',
  targetDate: data.target_date,
  timezone: data.timezone ?? undefined,
  backgroundMusicUrl: data.background_music_url ?? undefined,
  collabPartnerName: data.collab_partner_name ?? undefined,
  collabPartnerLogoUrl: data.collab_partner_logo_url ?? undefined,
  collabBackgroundVideoUrl: data.collab_background_video_url ?? undefined,
  collabAccentColor: data.collab_accent_color ?? undefined,
  collabTextColor: data.collab_text_color ?? undefined,
  collabFontFamily: data.collab_font_family ?? undefined,
  specialLogoUrl: data.special_logo_url ?? undefined,
  landingVideoUrl: data.landing_video_url ?? undefined,
  musicGenres: data.music_genres ?? undefined,
  category: data.category ?? undefined,
  minAge: data.min_age ?? 18,
  cardFeePercent: data.card_fee_percent != null ? Number(data.card_fee_percent) : 0,
  referralsEnabled: data.referrals_enabled !== false,
  unlisted: data.unlisted ?? false,
  locationRevealed: data.location_revealed,
  secretVenueName: data.secret_venue_name ?? '',
  secretAddress: data.secret_address ?? '',
  secretCoordinates: data.secret_coordinates ?? '',
  secretLat: data.secret_lat != null ? Number(data.secret_lat) : undefined,
  secretLng: data.secret_lng != null ? Number(data.secret_lng) : undefined,
  secretHints: data.secret_hints ?? [],
  whatToFindItems: data.what_to_find_items ?? [],
  lineup: data.lineup ?? [],
  ticketTiers: mapTiers(data.ticket_tiers).filter(t => !t.exclusive),
  exclusiveTiers: mapTiers(data.ticket_tiers).filter(t => t.exclusive),
  soldOutPercent: data.sold_out_percent ?? undefined,
  waitingRoom: mapWaitingRoom(data.waiting_room),
});

// Sala de espera — null/ausente = desactivada.
export const mapWaitingRoom = (raw: any): WaitingRoom | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const total = Math.max(1, Number(raw.total) || 100);
  return {
    enabled: raw.enabled === true,
    title: typeof raw.title === 'string' ? raw.title : '',
    message: typeof raw.message === 'string' ? raw.message : '',
    position: Math.min(total, Math.max(1, Number(raw.position) || 1)),
    total,
    seconds: Math.min(60, Math.max(5, Number(raw.seconds) || 45)),
  };
};


// Lista ligera para la home multi-evento (botones por ciudad). Trae todos
// los eventos (abiertos y "próximamente") para poder pintar ambos estados.
export const getPublicEvents = async (): Promise<PublicEventSummary[]> => {
  const { data, error } = await supabase
    .from('events')
    .select('id, slug, city, country, event_name, status, icon, category, target_date, currency, ticket_tiers')
    .eq('unlisted', false)
    .order('display_order', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true });

  if (error || !data) return [];

  return data.map((row: any) => ({
    id: row.id,
    slug: row.slug,
    city: row.city,
    country: row.country,
    eventName: row.event_name,
    icon: row.icon ?? 'crown',
    status: row.status,
    category: row.category ?? undefined,
    // Fecha y precios públicos — solo tienen sentido para ciudades ya
    // abiertas; para "coming_soon" se ignoran aunque vengan en la fila.
    targetDate: row.status === 'open' ? row.target_date ?? undefined : undefined,
    currency: row.status === 'open' ? row.currency ?? 'USD' : undefined,
    tiers: row.status === 'open'
      ? (row.ticket_tiers ?? []).filter((t: any) => t.exclusive !== true).map((t: any) => ({
          id: t.id,
          name: t.name,
          price: t.price ?? t.priceUsd ?? 0,
          perks: Array.isArray(t.perks) ? t.perks : [],
          soldOut: t.soldOut === true,
        }))
      : undefined,
  }));
};

// Config de un evento por su id (al volver del pago con tarjeta la URL es
// /pago-confirmado, sin ciudad: se usa la ciudad de la cuenta).
export const getEventConfigById = async (id: string): Promise<EventConfig | null> => {
  const { data, error } = await supabase.from('events').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return mapEvent(data);
};

// Config completa de UN evento por su slug (para la página propia de esa ciudad)
export const getEventConfig = async (slug: string): Promise<EventConfig | null> => {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('slug', slug)
    .single();

  if (error || !data) return null;
  return mapEvent(data);
};

// ---------------------------------------------------------------------------
// "Uncensored [Ciudad]" — posts tipo blog por evento, administrados desde
// King. Solo se leen los publicados (RLS ya lo filtra, esto es defensivo).
// ---------------------------------------------------------------------------

// Plazo personal de compra del invitado logueado (para su cuenta regresiva).
// null = sin plazo (o con excepción autorizada) o si la función aún no
// existe en la base — el panel simplemente no muestra la cuenta regresiva.
export const getMyPurchaseDeadline = async (eventId: string): Promise<string | null> => {
  const { data, error } = await supabase.rpc('get_my_purchase_deadline', { p_event_id: eventId });
  if (error || !data) return null;
  return data as string;
};

const mapCityBlogPost = (row: any): CityBlogPost => ({
  id: row.id,
  eventId: row.event_id,
  slug: row.slug,
  title: row.title,
  subtitle: row.subtitle ?? undefined,
  excerpt: row.excerpt ?? '',
  imageUrl: row.image_url ?? undefined,
  coverImageUrl: row.cover_image_url ?? undefined,
  content: Array.isArray(row.content) ? row.content : [],
  displayOrder: row.display_order ?? 0,
  published: row.published ?? true,
  createdAt: row.created_at,
});

export const getCityBlogPosts = async (eventId: string): Promise<CityBlogPost[]> => {
  const { data, error } = await supabase
    .from('city_blog_posts')
    .select('*')
    .eq('event_id', eventId)
    .eq('published', true)
    .order('display_order', { ascending: true });

  if (error || !data) return [];
  return data.map(mapCityBlogPost);
};

export const getCityBlogPost = async (eventId: string, slug: string): Promise<CityBlogPost | null> => {
  const { data, error } = await supabase
    .from('city_blog_posts')
    .select('*')
    .eq('event_id', eventId)
    .eq('slug', slug)
    .eq('published', true)
    .single();

  if (error || !data) return null;
  return mapCityBlogPost(data);
};

// =========================================================================
// Experiencia 403 — dress code, mapa secreto por niveles y concurso
// =========================================================================
const EXPERIENCE_ERRORS: Record<string, string> = {
  NEEDS_TICKET: 'Necesitas una entrada aprobada para elegir tu personaje.',
  INVALID_CHARACTER: 'Ese personaje ya no está disponible.',
  VOTING_CLOSED: 'La votación ya cerró.',
  NEEDS_CHECKIN: 'Solo pueden votar quienes ya entraron al evento.',
  ALREADY_VOTED: 'Ya votaste. Solo hay un voto por persona.',
  INVALID_FINALIST: 'Ese finalista ya no está.',
  NOT_AUTHENTICATED: 'Inicia sesión para continuar.',
};

const experienceError = (error: { message?: string } | null, fallback: string) => {
  const msg = error?.message || '';
  const key = Object.keys(EXPERIENCE_ERRORS).find(k => msg.includes(k));
  return key ? EXPERIENCE_ERRORS[key] : fallback;
};

const toStrArr = (v: unknown): string[] => (Array.isArray(v) ? v.map(x => String(x)) : []);

export const getEventCharacters = async (eventId: string): Promise<EventCharacter[]> => {
  const { data, error } = await supabase
    .from('event_characters')
    .select('id, event_id, name, tagline, description, palette, tips, image_urls, sort_order, created_at')
    .eq('event_id', eventId)
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return (data as any[]).map(r => ({
    id: r.id,
    eventId: r.event_id,
    name: r.name ?? '',
    tagline: r.tagline ?? '',
    description: r.description ?? '',
    palette: toStrArr(r.palette).filter(c => /^#[0-9a-f]{6}$/i.test(c)),
    tips: toStrArr(r.tips),
    imageUrls: toStrArr(r.image_urls),
  }));
};

export const getMyCharacterId = async (eventId: string, userId: string): Promise<string | null> => {
  const { data, error } = await supabase
    .from('guest_characters')
    .select('character_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return (data as any).character_id ?? null;
};

export const chooseCharacter = async (characterId: string): Promise<{ error?: string }> => {
  const { error } = await supabase.rpc('choose_character', { p_character_id: characterId });
  return error ? { error: experienceError(error, 'No se pudo guardar tu personaje.') } : {};
};

export const getMapLevels = async (eventId: string): Promise<MapLevelsState | null> => {
  const { data, error } = await supabase.rpc('get_map_levels', { p_event_id: eventId });
  if (error || !data) return null;
  const d = data as any;
  return {
    hasAccess: !!d.hasAccess,
    serverNow: d.serverNow,
    levels: (Array.isArray(d.levels) ? d.levels : []).map((l: any) => ({
      level: Number(l.level),
      title: l.title ?? '',
      teaser: l.teaser ?? '',
      unlockAt: l.unlockAt,
      unlocked: !!l.unlocked,
      body: l.body ?? undefined,
      placeLabel: l.placeLabel ?? undefined,
      lat: l.lat == null ? null : Number(l.lat),
      lng: l.lng == null ? null : Number(l.lng),
    })),
  };
};

export const getContest = async (eventId: string): Promise<ContestState | null> => {
  const { data, error } = await supabase.rpc('get_contest', { p_event_id: eventId });
  if (error || !data) return null;
  const d = data as any;
  return {
    status: d.status ?? 'closed',
    title: d.title ?? undefined,
    prize: d.prize ?? undefined,
    winnerId: d.winnerId ?? null,
    canVote: !!d.canVote,
    myVote: d.myVote ?? null,
    finalists: (Array.isArray(d.finalists) ? d.finalists : []).map((f: any) => ({
      id: f.id,
      name: f.name ?? '',
      characterName: f.characterName ?? undefined,
      photoUrl: f.photoUrl ?? undefined,
      votes: f.votes == null ? undefined : Number(f.votes),
    })),
  };
};

export const castContestVote = async (finalistId: string): Promise<{ error?: string }> => {
  const { error } = await supabase.rpc('cast_contest_vote', { p_finalist_id: finalistId });
  return error ? { error: experienceError(error, 'No se pudo registrar tu voto.') } : {};
};
