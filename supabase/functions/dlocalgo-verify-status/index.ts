// Edge Function: dlocalgo-verify-status
//
// A esta se llega después de que el comprador vuelve de la autenticación
// 3DS (redirect_url) — la página de confirmación NO recibe ningún dato
// de pago fiable en la URL de vuelta, así que aquí NUNCA se confía en
// nada que traiga el navegador salvo el ID de la compra pendiente. Con
// ese ID buscamos, en nuestra propia base de datos, el order_id que
// nosotros guardamos al crear el pago (dlocalgo-create-payment) y le
// preguntamos a dLocal Go directamente, con nuestras llaves secretas,
// cuál es el estado real de esa transacción.
//
// Deploy: supabase functions deploy dlocalgo-verify-status --no-verify-jwt
// Requiere: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//           DLOCALGO_API_KEY, DLOCALGO_API_SECRET,
//           DLOCALGO_API_URL (opcional, default sandbox)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { notifyCardPurchaseApproved } from '../_shared/notifyPurchase.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DLOCALGO_API_KEY = Deno.env.get('DLOCALGO_API_KEY')!;
const DLOCALGO_API_SECRET = Deno.env.get('DLOCALGO_API_SECRET')!;
const DLOCALGO_API_URL = Deno.env.get('DLOCALGO_API_URL') || 'https://api-sbx.dlocalgo.com';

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

const APPROVED_STATUSES = ['PAID', 'COMPLETED', 'APPROVED', 'SUCCEEDED'];
const REJECTED_STATUSES = ['REJECTED', 'CANCELLED', 'DECLINED', 'EXPIRED'];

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
      .select('id, status, dlocalgo_order_id, group_batch_id')
      .eq('id', pendingPurchaseId)
      .single();

    if (pendingError || !pending) {
      return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
    }

    if (pending.status === 'valid') {
      return json({ success: true, approved: true, alreadyConfirmed: true, purchaseId: pending.id });
    }

    if (!pending.dlocalgo_order_id) {
      return json({ error: 'Esta compra no tiene un pago de dLocal Go iniciado.' }, 409);
    }

    const authorizationHeader = `Bearer ${DLOCALGO_API_KEY}:${DLOCALGO_API_SECRET}`;

    const statusResp = await fetch(
      `${DLOCALGO_API_URL}/v1/payments?order_id=${encodeURIComponent(pending.dlocalgo_order_id)}`,
      { headers: { Authorization: authorizationHeader } }
    );

    const statusData = await statusResp.json().catch(() => null);
    // La API puede devolver un solo objeto o una lista según el endpoint
    // exacto — cubrimos ambos casos.
    const payment = Array.isArray(statusData) ? statusData[0] : statusData;

    if (!statusResp.ok || !payment) {
      return json({ error: 'No se pudo consultar el estado del pago con dLocal Go.' }, 502);
    }

    const status = String(payment.status ?? '').toUpperCase();
    const approved = APPROVED_STATUSES.includes(status);
    const rejected = REJECTED_STATUSES.includes(status);

    if (approved) {
      // neq('status','valid'): solo una de las funciones (esta o
      // dlocalgo-confirm) hace la transición — y solo esa manda los avisos.
      const { data: transitioned, error: updateError } = await admin
        .from('purchased_tickets')
        .update({ status: 'valid', dlocalgo_payment_id: payment.id ?? pending.id })
        .eq('id', pendingPurchaseId)
        .neq('status', 'valid')
        .select('id');
      if (updateError) return json({ error: updateError.message }, 500);
      // Palco: esta fila es la "cabecera" que llevó el cobro — el resto de
      // personas del grupo (mismo group_batch_id) se activan junto con ella.
      if (pending.group_batch_id) {
        await admin
          .from('purchased_tickets')
          .update({ status: 'valid' })
          .eq('group_batch_id', pending.group_batch_id)
          .neq('id', pendingPurchaseId);
      }
      if (transitioned && transitioned.length > 0) {
        await notifyCardPurchaseApproved(admin, pendingPurchaseId);
      }
      return json({ success: true, approved: true, purchaseId: pending.id });
    }

    if (rejected) {
      await admin.from('purchased_tickets').update({ status: 'rejected' }).eq('id', pendingPurchaseId);
      if (pending.group_batch_id) {
        await admin
          .from('purchased_tickets')
          .update({ status: 'rejected' })
          .eq('group_batch_id', pending.group_batch_id)
          .neq('id', pendingPurchaseId);
      }
      return json({ success: false, approved: false, reason: status || 'unknown' });
    }

    return json({ success: false, approved: false, pending: true, reason: status });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
