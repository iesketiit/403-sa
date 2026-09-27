// Edge Function: dlocalgo-create-payment
//
// Primer paso del pago con tarjeta (dLocal Go SmartFields / Transparent
// Checkout). El navegador NO nos manda el monto a cobrar — eso sería
// confiar en el cliente para decidir cuánto se cobra. En vez de eso, esta
// función recibe solo el ID de la compra pendiente que ya creamos antes
// (con savePurchasedTicket, status = 'pending_verification'), busca ESA
// fila en nuestra base de datos, y usa el monto/moneda que YA quedaron
// guardados ahí como la única fuente de verdad.
//
// Con eso crea el pago en dLocal Go (POST /v1/payments, con
// allow_transparent: true) y devuelve el merchant_checkout_token al
// frontend — nunca las llaves secretas.
//
// Deploy: supabase functions deploy dlocalgo-create-payment --no-verify-jwt
// Requiere: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//           DLOCALGO_API_KEY, DLOCALGO_API_SECRET,
//           DLOCALGO_API_URL (opcional, default sandbox),
//           SITE_URL (opcional, default https://www.403events.com)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DLOCALGO_API_KEY = Deno.env.get('DLOCALGO_API_KEY')!;
const DLOCALGO_API_SECRET = Deno.env.get('DLOCALGO_API_SECRET')!;
const DLOCALGO_API_URL = Deno.env.get('DLOCALGO_API_URL') || 'https://api-sbx.dlocalgo.com';
const SITE_URL = Deno.env.get('SITE_URL') || 'https://www.403events.com';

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

// dLocal Go pide el país como código ISO de 2 letras. Nuestra tabla
// `events` guarda el nombre completo (ej. "Ecuador") — este mapa cubre
// los países donde 403 opera hoy. Si aparece uno nuevo que no está en la
// lista, se usa 'EC' como respaldo razonable en vez de romper el pago.
const COUNTRY_ISO: Record<string, string> = {
  ecuador: 'EC',
  colombia: 'CO',
  brasil: 'BR',
  brazil: 'BR',
  mexico: 'MX',
  méxico: 'MX',
  peru: 'PE',
  perú: 'PE',
  argentina: 'AR',
  chile: 'CL',
  'estados unidos': 'US',
  'united states': 'US',
};

function toIsoCountry(name: string | null | undefined): string {
  if (!name) return 'EC';
  return COUNTRY_ISO[name.trim().toLowerCase()] ?? 'EC';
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
      .select('id, status, total_price, currency, tier_name, buyer_email, event_id, quantity, group_batch_id')
      .eq('id', pendingPurchaseId)
      .single();

    if (pendingError || !pending) {
      return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
    }

    if (pending.status === 'valid') {
      return json({ error: 'Esta compra ya fue confirmada.' }, 409);
    }

    if (pending.status !== 'pending_verification') {
      return json({ error: 'Esta compra ya no admite pago con tarjeta.' }, 409);
    }

    // Tarjeta solo para compras de 2 o más entradas juntas (misma regla que
    // la web): cantidad >= 2, o un grupo (Palco / tú + acompañantes) de 2+.
    let seats = Number(pending.quantity) || 1;
    if (pending.group_batch_id) {
      const { count } = await admin
        .from('purchased_tickets')
        .select('id', { count: 'exact', head: true })
        .eq('group_batch_id', pending.group_batch_id);
      seats = Math.max(seats, count ?? 0);
    }
    if (seats < 2) {
      return json({ error: 'El pago con tarjeta está disponible desde 2 entradas. Para 1 entrada usa transferencia.' }, 409);
    }

    let countryName: string | null = null;
    if (pending.event_id) {
      const { data: eventRow } = await admin
        .from('events')
        .select('country')
        .eq('id', pending.event_id)
        .single();
      countryName = eventRow?.country ?? null;
    }

    // Cada intento usa un order_id distinto (aunque sea la misma compra
    // pendiente) — así, si alguien cierra y reintenta el pago, dLocal Go
    // no lo rechaza por un order_id repetido. Guardamos el order_id real
    // usado en la fila, para poder consultarlo después SOLO por lo que
    // nosotros guardamos, nunca por lo que mande el navegador.
    const orderId = `${pendingPurchaseId}-${Date.now().toString(36)}`;

    const authorizationHeader = `Bearer ${DLOCALGO_API_KEY}:${DLOCALGO_API_SECRET}`;

    const requestBody = {
      amount: pending.total_price,
      currency: pending.currency || 'USD',
      country: toIsoCountry(countryName),
      order_id: orderId,
      description: `403 Events — ${pending.tier_name}`.slice(0, 100),
      notification_url: `${SUPABASE_URL}/functions/v1/dlocalgo-confirm`,
      success_url: `${SITE_URL}/pago-confirmado?purchaseId=${pendingPurchaseId}`,
      back_url: `${SITE_URL}/pago-confirmado?purchaseId=${pendingPurchaseId}&cancelado=1`,
      allow_transparent: true,
    };

    const dlResp = await fetch(`${DLOCALGO_API_URL}/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authorizationHeader,
      },
      body: JSON.stringify(requestBody),
    });

    const dlData = await dlResp.json().catch(() => null);

    if (!dlResp.ok || !dlData?.merchant_checkout_token) {
      return json({ error: 'No se pudo iniciar el pago con dLocal Go.', detail: dlData }, 502);
    }

    // Guardamos el order_id, el payment id y el checkout token en NUESTRA
    // base de datos — son la referencia que usaremos después para
    // verificar el estado real del pago, nunca lo que mande el navegador.
    await admin
      .from('purchased_tickets')
      .update({
        dlocalgo_order_id: orderId,
        dlocalgo_payment_id: dlData.id ?? null,
        dlocalgo_checkout_token: dlData.merchant_checkout_token,
      })
      .eq('id', pendingPurchaseId);

    return json({ merchantCheckoutToken: dlData.merchant_checkout_token });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
