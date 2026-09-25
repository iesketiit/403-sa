// Edge Function: dlocalgo-confirm
//
// Segundo paso del pago con tarjeta. El frontend ya tokenizó la tarjeta
// con SmartFields (el número de tarjeta NUNCA pasa por nuestro servidor)
// y nos manda ese `cardToken` junto con los datos del titular. Esta
// función NUNCA confía en el checkoutToken que mande el navegador — lee
// el que nosotros mismos guardamos en dlocalgo-create-payment, y con ESE
// llama a dLocal Go para confirmar el cobro. Así, aunque alguien
// manipulara la respuesta en su navegador, la única fuente de verdad
// sigue siendo la llamada servidor-a-servidor con nuestras llaves
// secretas.
//
// Deploy: supabase functions deploy dlocalgo-confirm --no-verify-jwt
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

// Valores de estado que hemos visto documentados para dLocal Go. Si en tu
// cuenta real aparece un valor distinto, dímelo y lo agregamos aquí —
// mientras tanto, cualquier estado que no reconozcamos como aprobado se
// trata como NO aprobado, nunca al revés.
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

    const {
      pendingPurchaseId,
      cardToken,
      clientFirstName,
      clientLastName,
      clientDocumentType,
      clientDocument,
      clientEmail,
      installmentsId,
    } = await req.json();

    if (!pendingPurchaseId || !cardToken || !clientDocumentType || !clientDocument) {
      return json({ error: 'Faltan datos obligatorios para confirmar el pago.' }, 400);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: pending, error: pendingError } = await admin
      .from('purchased_tickets')
      .select('id, status, dlocalgo_checkout_token, group_batch_id')
      .eq('id', pendingPurchaseId)
      .single();

    if (pendingError || !pending) {
      return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
    }

    if (pending.status === 'valid') {
      return json({ success: true, alreadyConfirmed: true, purchaseId: pending.id });
    }

    if (!pending.dlocalgo_checkout_token) {
      return json({ error: 'Esta compra no tiene un pago de dLocal Go iniciado.' }, 409);
    }

    const authorizationHeader = `Bearer ${DLOCALGO_API_KEY}:${DLOCALGO_API_SECRET}`;

    const confirmBody: Record<string, unknown> = {
      cardToken,
      clientFirstName,
      clientLastName,
      clientDocumentType,
      clientDocument,
      clientEmail,
    };
    if (installmentsId) confirmBody.installmentsId = installmentsId;

    const confirmResp = await fetch(
      `${DLOCALGO_API_URL}/v1/payments/confirm/${pending.dlocalgo_checkout_token}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authorizationHeader,
        },
        body: JSON.stringify(confirmBody),
      }
    );

    const confirmData = await confirmResp.json().catch(() => null);

    // LOG TEMPORAL — para ver exactamente qué campos manda dLocal Go en tu
    // cuenta y ajustar la detección de estado. Se puede quitar una vez
    // confirmado (búscalo en Supabase → Edge Functions → dlocalgo-confirm
    // → Logs).
    console.log('dLocal Go confirm response:', JSON.stringify(confirmData));

    if (!confirmResp.ok || !confirmData) {
      return json({ error: 'No se pudo confirmar el pago con dLocal Go.', detail: confirmData }, 502);
    }

    // Si dLocal Go pide autenticación 3DS, no hay nada que aprobar todavía
    // — hay que mandar al comprador a esa URL. Cuando vuelva, otra función
    // (dlocalgo-verify-status) vuelve a preguntar el estado real antes de
    // dar por válida la compra.
    if (confirmData.redirect_url) {
      return json({ redirectUrl: confirmData.redirect_url });
    }

    // Tu cuenta de dLocal Go devuelve "success": true/false en vez de un
    // campo "status" en esta respuesta — cubrimos los dos casos, por si
    // otra cuenta/versión sí manda "status".
    const status = String(confirmData.status ?? '').toUpperCase();
    const approved = confirmData.success === true || APPROVED_STATUSES.includes(status);
    const rejected = confirmData.success === false || REJECTED_STATUSES.includes(status);

    if (approved) {
      // Solo pasa a válida si todavía no lo era (neq) — así, si
      // dlocalgo-verify-status también la aprueba al mismo tiempo, solo UNA
      // de las dos manda el correo y el WhatsApp (sin avisos duplicados).
      const { data: transitioned, error: updateError } = await admin
        .from('purchased_tickets')
        .update({
          status: 'valid',
          dlocalgo_payment_id: confirmData.payment_id ?? confirmData.id ?? pending.id,
        })
        .eq('id', pendingPurchaseId)
        .neq('status', 'valid')
        .select('id');

      if (updateError) return json({ error: updateError.message }, 500);

      // Palco: el resto de personas del grupo se activan junto con la
      // cabecera que llevó el cobro (igual que en dlocalgo-verify-status).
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

    // Ni aprobado ni rechazado todavía (ej. "PENDING") — no tocamos el
    // estado, el comprador puede volver a consultar más tarde.
    return json({ success: false, approved: false, pending: true, reason: status || 'unknown' });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
