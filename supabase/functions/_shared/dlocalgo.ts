// Lógica compartida de dLocal Go para dlocalgo-confirm y
// dlocalgo-verify-status: consultar un pago con NUESTRAS llaves, clasificar
// su estado y aprobar la compra (una sola vez, con avisos).
//
// Nunca se confía en lo que mande el navegador o un webhook: solo en lo que
// responde la API de dLocal Go a una llamada servidor-a-servidor.

import { notifyCardPurchaseApproved } from './notifyPurchase.ts';

export const DLOCALGO_API_KEY = Deno.env.get('DLOCALGO_API_KEY')!;
export const DLOCALGO_API_SECRET = Deno.env.get('DLOCALGO_API_SECRET')!;
export const DLOCALGO_API_URL = Deno.env.get('DLOCALGO_API_URL') || 'https://api-sbx.dlocalgo.com';

export const authHeader = () => `Bearer ${DLOCALGO_API_KEY}:${DLOCALGO_API_SECRET}`;

// Cualquier estado que no reconozcamos como aprobado se trata como NO
// aprobado, nunca al revés.
export const APPROVED_STATUSES = ['PAID', 'COMPLETED', 'APPROVED', 'SUCCEEDED'];
export const REJECTED_STATUSES = ['REJECTED', 'CANCELLED', 'DECLINED', 'EXPIRED'];

export type PaymentVerdict = 'approved' | 'rejected' | 'pending';

export function classifyStatus(status: unknown): PaymentVerdict {
  const s = String(status ?? '').toUpperCase();
  if (APPROVED_STATUSES.includes(s)) return 'approved';
  if (REJECTED_STATUSES.includes(s)) return 'rejected';
  return 'pending';
}

// deno-lint-ignore no-explicit-any
export type DlocalPayment = Record<string, any>;

// GET /v1/payments/{id} — el endpoint documentado para consultar un pago.
export async function fetchPaymentById(paymentId: string): Promise<DlocalPayment | null> {
  if (!paymentId) return null;
  const resp = await fetch(`${DLOCALGO_API_URL}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: authHeader() },
  });
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  const payment = Array.isArray(data) ? data[0] : data;
  return payment && typeof payment === 'object' ? payment : null;
}

// Respaldo: búsqueda por order_id (se mantiene por compatibilidad con la
// versión anterior; si la API no la soporta, simplemente devuelve null).
export async function fetchPaymentByOrderId(orderId: string): Promise<DlocalPayment | null> {
  if (!orderId) return null;
  const resp = await fetch(`${DLOCALGO_API_URL}/v1/payments?order_id=${encodeURIComponent(orderId)}`, {
    headers: { Authorization: authHeader() },
  });
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  const payment = Array.isArray(data) ? data[0] : Array.isArray(data?.data) ? data.data[0] : data;
  return payment && typeof payment === 'object' && payment.status ? payment : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A qué compra pertenece un pago: primero por el order_id que guardamos;
// si esa compra ya tuvo otro intento después (order_id sobrescrito), por el
// ID de compra con el que armamos el order_id ("<uuid>-<sufijo>").
// deno-lint-ignore no-explicit-any
export async function findPurchaseIdForPayment(admin: any, payment: DlocalPayment): Promise<string | null> {
  const orderId = String(payment.order_id ?? '');
  if (!orderId || orderId.startsWith('U')) return null;

  const { data: byOrder } = await admin
    .from('purchased_tickets')
    .select('id')
    .eq('dlocalgo_order_id', orderId)
    .maybeSingle();
  if (byOrder?.id) return byOrder.id;

  const candidate = orderId.slice(0, 36);
  if (!UUID_RE.test(candidate)) return null;
  const { data: byId } = await admin.from('purchased_tickets').select('id').eq('id', candidate).maybeSingle();
  return byId?.id ?? null;
}

// El monto cobrado debe cubrir el total guardado en NUESTRA base de datos.
export function amountMatches(payment: DlocalPayment, totalPrice: number, currency?: string | null): boolean {
  if (payment.amount == null) return true; // la respuesta no trae monto: no hay con qué comparar
  const paid = Number(payment.amount);
  if (!Number.isFinite(paid)) return false;
  if (currency && payment.currency && String(payment.currency).toUpperCase() !== String(currency).toUpperCase()) {
    return false;
  }
  return paid + 0.01 >= Number(totalPrice || 0);
}

// Aprueba la compra (y su grupo) SOLO si todavía no estaba válida — así,
// si dos caminos llegan a la vez (confirm, verify, webhook), solo uno hace
// la transición y manda correo + WhatsApp.
// deno-lint-ignore no-explicit-any
export async function approveCardPurchase(admin: any, purchaseId: string, paymentId: string | null): Promise<boolean> {
  const { data: current } = await admin
    .from('purchased_tickets')
    .select('id, status, group_batch_id')
    .eq('id', purchaseId)
    .single();
  if (!current) return false;
  if (current.status === 'valid' || current.status === 'used') return false;

  const { data: transitioned, error } = await admin
    .from('purchased_tickets')
    .update({ status: 'valid', ...(paymentId ? { dlocalgo_payment_id: paymentId } : {}) })
    .eq('id', purchaseId)
    .neq('status', 'valid')
    .select('id');
  if (error) throw new Error(error.message);

  if (current.group_batch_id) {
    await admin
      .from('purchased_tickets')
      .update({ status: 'valid' })
      .eq('group_batch_id', current.group_batch_id)
      .neq('id', purchaseId);
  }

  if (transitioned && transitioned.length > 0) {
    await notifyCardPurchaseApproved(admin, purchaseId);
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Mejoras de entrada (order_id "U<id de la mejora>-<sufijo>")
// ---------------------------------------------------------------------------

export const isUpgradeOrder = (orderId: unknown) => String(orderId ?? '').startsWith('U');

// deno-lint-ignore no-explicit-any
export async function findUpgradeIdForPayment(admin: any, payment: DlocalPayment): Promise<string | null> {
  const orderId = String(payment.order_id ?? '');
  if (!isUpgradeOrder(orderId)) return null;

  const { data: byOrder } = await admin
    .from('ticket_upgrades')
    .select('id')
    .eq('dlocalgo_order_id', orderId)
    .maybeSingle();
  if (byOrder?.id) return byOrder.id;

  const candidate = orderId.slice(1, 37);
  if (!UUID_RE.test(candidate)) return null;
  const { data: byId } = await admin.from('ticket_upgrades').select('id').eq('id', candidate).maybeSingle();
  return byId?.id ?? null;
}

// Cambia la localidad de la entrada (una sola vez; la función SQL es
// idempotente). Devuelve true si la aplicó ahora.
// deno-lint-ignore no-explicit-any
export async function approveUpgrade(admin: any, upgradeId: string, paymentId: string | null): Promise<boolean> {
  const { data, error } = await admin.rpc('apply_ticket_upgrade', {
    p_upgrade_id: upgradeId,
    p_payment_id: paymentId,
  });
  if (error) throw new Error(error.message);
  return data === true;
}
