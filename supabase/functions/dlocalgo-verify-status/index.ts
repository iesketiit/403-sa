// Edge Function: dlocalgo-verify-status
//
// A esta se llega después de que el comprador vuelve de la autenticación
// 3DS (redirect_url). La página de confirmación NO recibe ningún dato de
// pago fiable en la URL de vuelta, así que aquí NUNCA se confía en nada que
// traiga el navegador salvo el ID de la compra pendiente. Con ese ID
// buscamos, en nuestra base de datos, el pago que nosotros guardamos al
// crearlo (dlocalgo-create-payment) y le preguntamos a dLocal Go, con
// nuestras llaves, cuál es su estado real.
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

    const { pendingPurchaseId } = await req.json();
    if (!pendingPurchaseId) {
      return json({ error: 'Falta pendingPurchaseId.' }, 400);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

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

    if (!pending.dlocalgo_order_id && !pending.dlocalgo_payment_id) {
      return json({ error: 'Esta compra no tiene un pago de dLocal Go iniciado.' }, 409);
    }

    // Primero por el ID del pago (endpoint documentado); si no, por order_id.
    const payment =
      (pending.dlocalgo_payment_id ? await fetchPaymentById(pending.dlocalgo_payment_id) : null) ??
      (pending.dlocalgo_order_id ? await fetchPaymentByOrderId(pending.dlocalgo_order_id) : null);

    if (!payment) {
      // Todavía no se puede consultar (p. ej. dLocal Go aún procesando):
      // se trata como pendiente, la página vuelve a preguntar.
      return json({ success: false, approved: false, pending: true, reason: 'unavailable' });
    }

    const verdict = classifyStatus(payment.status);

    if (verdict === 'approved') {
      if (!amountMatches(payment, pending.total_price, pending.currency)) {
        console.error('dLocal Go verify: el monto no coincide, no se aprueba', pendingPurchaseId, payment.id);
        return json({ error: 'No pudimos validar el monto del pago. Escríbenos por WhatsApp.' }, 409);
      }
      await approveCardPurchase(admin, pendingPurchaseId, payment.id ?? null);
      return json({ success: true, approved: true, purchaseId: pending.id });
    }

    if (verdict === 'rejected') {
      await admin.from('purchased_tickets').update({ dlocalgo_checkout_token: null }).eq('id', pendingPurchaseId);
      return json({ success: false, approved: false, reason: String(payment.status ?? '') });
    }

    return json({ success: false, approved: false, pending: true, reason: String(payment.status ?? '') });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
