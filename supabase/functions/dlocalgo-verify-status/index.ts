// Edge Function: dlocalgo-verify-status
//
// A esta se llega después de que el comprador vuelve de la autenticación
// 3DS (redirect_url). La página de confirmación NO recibe ningún dato de
// pago fiable en la URL de vuelta, así que aquí NUNCA se confía en nada que
// traiga el navegador salvo el ID de la compra pendiente (pendingPurchaseId)
// o de la mejora de entrada (upgradeId). Con ese ID buscamos, en nuestra
// base de datos, el pago que guardamos al crearlo y le preguntamos a
// dLocal Go, con nuestras llaves, cuál es su estado real.
//
// Un pago rechazado NO marca la compra como 'rejected' (queda como intento
// pendiente, invisible) — el comprador puede reintentar.
//
// Deploy: supabase functions deploy dlocalgo-verify-status --no-verify-jwt
// Requiere: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//           DLOCALGO_API_KEY, DLOCALGO_API_SECRET,
//           DLOCALGO_API_URL (opcional, default sandbox)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  classifyStatus,
  fetchPaymentById,
  fetchPaymentByOrderId,
  amountMatches,
  approveCardPurchase,
  approveUpgrade,
} from '../_shared/dlocalgo.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return json({ error: 'Método no permitido.' }, 405);
    }

    const { pendingPurchaseId, upgradeId } = await req.json();
    if (!pendingPurchaseId && !upgradeId) {
      return json({ error: 'Falta pendingPurchaseId.' }, 400);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const table = upgradeId ? 'ticket_upgrades' : 'purchased_tickets';
    const rowId: string = upgradeId ?? pendingPurchaseId;

    // Estado actual + referencias de dLocal Go guardadas por nosotros.
    let orderId: string | null = null;
    let paymentId: string | null = null;
    let total = 0;
    let currency: string | null = null;

    if (upgradeId) {
      const { data: upg } = await admin
        .from('ticket_upgrades')
        .select('id, status, dlocalgo_order_id, dlocalgo_payment_id, amount, currency')
        .eq('id', upgradeId)
        .single();
      if (!upg) return json({ error: 'No se encontró la mejora.' }, 404);
      if (upg.status === 'valid') return json({ success: true, approved: true, alreadyConfirmed: true });
      if (upg.status !== 'pending') return json({ success: false, approved: false, reason: upg.status });
      orderId = upg.dlocalgo_order_id;
      paymentId = upg.dlocalgo_payment_id;
      total = Number(upg.amount);
      currency = upg.currency;
    } else {
      const { data: pending, error: pendingError } = await admin
        .from('purchased_tickets')
        .select('id, status, dlocalgo_order_id, dlocalgo_payment_id, total_price, currency')
        .eq('id', pendingPurchaseId)
        .single();
      if (pendingError || !pending) {
        return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
      }
      if (pending.status === 'valid' || pending.status === 'used') {
        return json({ success: true, approved: true, alreadyConfirmed: true, purchaseId: pending.id });
      }
      orderId = pending.dlocalgo_order_id;
      paymentId = pending.dlocalgo_payment_id;
      total = Number(pending.total_price);
      currency = pending.currency;
    }

    if (!orderId && !paymentId) {
      return json({ error: 'No hay un pago de dLocal Go iniciado.' }, 409);
    }

    // Primero por el ID del pago (endpoint documentado); si no, por order_id.
    const payment =
      (paymentId ? await fetchPaymentById(paymentId) : null) ??
      (orderId ? await fetchPaymentByOrderId(orderId) : null);

    if (!payment) {
      // Todavía no se puede consultar: se trata como pendiente y la página
      // vuelve a preguntar.
      return json({ success: false, approved: false, pending: true, reason: 'unavailable' });
    }

    const verdict = classifyStatus(payment.status);

    if (verdict === 'approved') {
      if (!amountMatches(payment, total, currency)) {
        console.error('dLocal Go verify: el monto no coincide, no se aprueba', rowId, payment.id);
        return json({ error: 'No pudimos validar el monto del pago. Escríbenos por WhatsApp.' }, 409);
      }
      if (upgradeId) {
        await approveUpgrade(admin, upgradeId, payment.id ?? null);
      } else {
        await approveCardPurchase(admin, pendingPurchaseId, payment.id ?? null);
      }
      return json({ success: true, approved: true, purchaseId: pendingPurchaseId ?? null, upgradeId: upgradeId ?? null });
    }

    if (verdict === 'rejected') {
      await admin.from(table).update({ dlocalgo_checkout_token: null }).eq('id', rowId);
      return json({ success: false, approved: false, reason: String(payment.status ?? '') });
    }

    return json({ success: false, approved: false, pending: true, reason: String(payment.status ?? '') });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
