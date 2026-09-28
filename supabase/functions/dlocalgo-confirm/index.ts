// Edge Function: dlocalgo-confirm
//
// Cumple DOS papeles:
//
// 1) Confirmar el cobro desde el navegador. El frontend ya tokenizó la
//    tarjeta con SmartFields (el número de tarjeta NUNCA pasa por nuestro
//    servidor) y nos manda ese `cardToken` con los datos del titular, junto
//    con el ID de la compra (pendingPurchaseId) o de la mejora de entrada
//    (upgradeId). Esta función NUNCA confía en un checkoutToken del
//    navegador — usa el que guardamos en dlocalgo-create-payment.
//
// 2) Recibir el aviso automático (webhook) de dLocal Go. Es la
//    `notification_url` de cada pago: dLocal Go manda solo el ID del pago
//    ({ payment_id }). Con ese ID le preguntamos a dLocal Go, con nuestras
//    llaves, el estado real — y si está pagado, aprobamos la compra (o la
//    mejora). Así, si el comprador cierra la pestaña después del 3D Secure,
//    igual recibe su entrada.
//
// Una tarjeta rechazada NO marca la compra como 'rejected': queda como
// intento pendiente (invisible para el comprador y para King) y el
// comprador puede reintentar con otra tarjeta.
//
// Deploy: supabase functions deploy dlocalgo-confirm --no-verify-jwt
// Requiere: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//           DLOCALGO_API_KEY, DLOCALGO_API_SECRET,
//           DLOCALGO_API_URL (opcional, default sandbox)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  DLOCALGO_API_URL,
  authHeader,
  classifyStatus,
  fetchPaymentById,
  findPurchaseIdForPayment,
  findUpgradeIdForPayment,
  isUpgradeOrder,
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

// deno-lint-ignore no-explicit-any
async function handleWebhook(admin: any, paymentId: string) {
  const payment = await fetchPaymentById(paymentId);
  if (!payment) {
    console.warn('dLocal Go webhook: no se pudo consultar el pago', paymentId);
    return json({ received: true });
  }

  if (classifyStatus(payment.status) !== 'approved') {
    return json({ received: true, status: String(payment.status ?? '') });
  }

  const realPaymentId = String(payment.id ?? paymentId);

  if (isUpgradeOrder(payment.order_id)) {
    const upgradeId = await findUpgradeIdForPayment(admin, payment);
    if (!upgradeId) {
      console.error('dLocal Go webhook: mejora pagada sin registro asociado', paymentId, payment.order_id);
      return json({ received: true, unmatched: true });
    }
    const { data: upg } = await admin.from('ticket_upgrades').select('amount, currency').eq('id', upgradeId).single();
    if (!upg || !amountMatches(payment, upg.amount, upg.currency)) {
      console.error('dLocal Go webhook: monto de mejora no coincide', upgradeId, paymentId);
      return json({ received: true, amountMismatch: true });
    }
    await approveUpgrade(admin, upgradeId, realPaymentId);
    return json({ received: true, approved: true });
  }

  const purchaseId = await findPurchaseIdForPayment(admin, payment);
  if (!purchaseId) {
    console.error('dLocal Go webhook: pago aprobado sin compra asociada', paymentId, payment.order_id);
    return json({ received: true, unmatched: true });
  }

  const { data: ticket } = await admin
    .from('purchased_tickets')
    .select('id, total_price, currency')
    .eq('id', purchaseId)
    .single();
  if (!ticket || !amountMatches(payment, ticket.total_price, ticket.currency)) {
    console.error('dLocal Go webhook: el monto no coincide, no se aprueba', purchaseId, paymentId);
    return json({ received: true, amountMismatch: true });
  }

  await approveCardPurchase(admin, purchaseId, realPaymentId);
  return json({ received: true, approved: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return json({ error: 'Método no permitido.' }, 405);
    }

    const body = await req.json().catch(() => ({}));
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Aviso automático de dLocal Go (no trae cardToken, solo el ID del pago).
    if (body?.payment_id && !body?.cardToken) {
      return await handleWebhook(admin, String(body.payment_id));
    }

    const {
      pendingPurchaseId,
      upgradeId,
      cardToken,
      clientFirstName,
      clientLastName,
      clientDocumentType,
      clientDocument,
      clientEmail,
      installmentsId,
    } = body ?? {};

    if ((!pendingPurchaseId && !upgradeId) || !cardToken || !clientDocumentType || !clientDocument) {
      return json({ error: 'Faltan datos obligatorios para confirmar el pago.' }, 400);
    }

    // Qué se está pagando: una compra o una mejora de entrada.
    const table = upgradeId ? 'ticket_upgrades' : 'purchased_tickets';
    const rowId: string = upgradeId ?? pendingPurchaseId;

    let checkoutToken: string | null = null;
    if (upgradeId) {
      const { data: upg } = await admin
        .from('ticket_upgrades')
        .select('id, status, method, dlocalgo_checkout_token')
        .eq('id', upgradeId)
        .single();
      if (!upg) return json({ error: 'No se encontró la mejora pendiente.' }, 404);
      if (upg.status === 'valid') return json({ success: true, approved: true, alreadyConfirmed: true });
      if (upg.status !== 'pending' || upg.method !== 'card') {
        return json({ error: 'Esta mejora ya no admite pago con tarjeta.' }, 409);
      }
      checkoutToken = upg.dlocalgo_checkout_token;
    } else {
      const { data: pending, error: pendingError } = await admin
        .from('purchased_tickets')
        .select('id, status, dlocalgo_checkout_token')
        .eq('id', pendingPurchaseId)
        .single();
      if (pendingError || !pending) {
        return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
      }
      if (pending.status === 'valid') {
        return json({ success: true, approved: true, alreadyConfirmed: true, purchaseId: pending.id });
      }
      if (pending.status !== 'pending_verification') {
        return json({ error: 'Esta compra ya no admite pago con tarjeta. Inicia una compra nueva.' }, 409);
      }
      checkoutToken = pending.dlocalgo_checkout_token;
    }

    if (!checkoutToken) {
      return json({ error: 'El pago expiró. Vuelve a intentarlo.', needsNewPayment: true }, 409);
    }

    const confirmBody: Record<string, unknown> = {
      cardToken,
      clientFirstName,
      clientLastName,
      clientDocumentType,
      clientDocument,
      clientEmail,
    };
    if (installmentsId) confirmBody.installmentsId = installmentsId;

    const confirmResp = await fetch(`${DLOCALGO_API_URL}/v1/payments/confirm/${checkoutToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader() },
      body: JSON.stringify(confirmBody),
    });

    const confirmData = await confirmResp.json().catch(() => null);

    // Cada checkout token sirve para UN intento: se borra para que un
    // reintento pida un pago nuevo (dlocalgo-create-payment).
    const clearToken = () => admin.from(table).update({ dlocalgo_checkout_token: null }).eq('id', rowId);

    // Error del lado de dLocal Go (5xx o sin respuesta): el cobro podría
    // haberse procesado igual — NO se habilita un reintento inmediato (evita
    // cobrar dos veces); el webhook lo resolverá si sí se cobró.
    if (confirmResp.status >= 500 || !confirmData) {
      console.warn('dLocal Go confirm sin respuesta válida', confirmResp.status);
      return json({
        success: false,
        approved: false,
        pending: true,
        reason: 'No pudimos confirmar con dLocal Go. Si ves el cargo en tu tarjeta, se activará solo en unos minutos.',
      });
    }

    if (!confirmResp.ok) {
      console.warn('dLocal Go confirm rechazado', confirmResp.status, confirmData?.code ?? '', confirmData?.message ?? '');
      await clearToken();
      return json({
        success: false,
        approved: false,
        needsNewPayment: true,
        reason: confirmData?.message || 'La tarjeta no fue aceptada.',
      });
    }

    // Autenticación 3DS: mandar al comprador a su banco. Al volver,
    // dlocalgo-verify-status consulta el estado real; y si no vuelve, el
    // aviso automático (webhook) lo aprueba igual.
    if (confirmData.redirect_url) {
      return json({ redirectUrl: confirmData.redirect_url });
    }

    // Esta cuenta de dLocal Go devuelve "success": true/false en vez de un
    // campo "status" — se cubren los dos casos.
    const verdict =
      confirmData.success === true
        ? 'approved'
        : confirmData.success === false
        ? 'rejected'
        : classifyStatus(confirmData.status);

    if (verdict === 'approved') {
      const paymentId = confirmData.payment_id ?? confirmData.id ?? null;
      if (upgradeId) {
        await approveUpgrade(admin, upgradeId, paymentId);
      } else {
        await approveCardPurchase(admin, pendingPurchaseId, paymentId);
      }
      return json({ success: true, approved: true, purchaseId: pendingPurchaseId ?? null, upgradeId: upgradeId ?? null });
    }

    if (verdict === 'rejected') {
      await clearToken();
      return json({
        success: false,
        approved: false,
        needsNewPayment: true,
        reason: String(confirmData.status ?? confirmData.message ?? 'rechazada'),
      });
    }

    // Ni aprobado ni rechazado todavía (ej. "PENDING") — el webhook o
    // dlocalgo-verify-status lo resolverán.
    return json({ success: false, approved: false, pending: true, reason: String(confirmData.status ?? '') });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
