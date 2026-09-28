// Edge Function: dlocalgo-create-payment
//
// Primer paso del pago con tarjeta (dLocal Go SmartFields / Transparent
// Checkout). El navegador NO nos manda el monto a cobrar — eso sería
// confiar en el cliente para decidir cuánto se cobra. Recibe solo el ID de:
//   · una compra pendiente (pendingPurchaseId), o
//   · una mejora de entrada pendiente (upgradeId),
// busca ESA fila en nuestra base de datos y usa el monto/moneda guardados
// ahí como única fuente de verdad.
//
// Solo el DUEÑO de la compra/mejora (según la sesión que llama) puede
// iniciar el cobro.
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

    const { pendingPurchaseId, upgradeId } = await req.json();

    if (!pendingPurchaseId && !upgradeId) {
      return json({ error: 'Falta pendingPurchaseId.' }, 400);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Quién llama (sesión del navegador). Solo el dueño puede iniciar el pago.
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const callerId = userData?.user?.id ?? null;
    if (!callerId) {
      return json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' }, 401);
    }

    // Datos del cobro, siempre leídos de NUESTRA base de datos.
    let amount: number;
    let currency: string;
    let description: string;
    let eventId: string | null;
    let orderId: string;
    let returnParam: string;
    let table: 'purchased_tickets' | 'ticket_upgrades';
    let rowId: string;

    if (upgradeId) {
      const { data: upg } = await admin
        .from('ticket_upgrades')
        .select('id, user_id, status, method, amount, currency, to_tier_name, event_id')
        .eq('id', upgradeId)
        .single();
      if (!upg || upg.user_id !== callerId) {
        return json({ error: 'No se encontró la mejora pendiente.' }, 404);
      }
      if (upg.status !== 'pending' || upg.method !== 'card') {
        return json({ error: 'Esta mejora ya no admite pago con tarjeta.' }, 409);
      }
      amount = Number(upg.amount);
      currency = upg.currency || 'USD';
      description = `403 Events — Mejora a ${upg.to_tier_name ?? 'otra localidad'}`;
      eventId = upg.event_id;
      // "U" + id: así el aviso automático sabe que es una mejora.
      orderId = `U${upgradeId}-${Date.now().toString(36)}`;
      returnParam = `upgradeId=${upgradeId}`;
      table = 'ticket_upgrades';
      rowId = upgradeId;
    } else {
      const { data: pending, error: pendingError } = await admin
        .from('purchased_tickets')
        .select('id, user_id, status, total_price, currency, tier_name, buyer_email, event_id, quantity, group_batch_id')
        .eq('id', pendingPurchaseId)
        .single();

      if (pendingError || !pending || pending.user_id !== callerId) {
        return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
      }

      if (pending.status === 'valid') {
        return json({ error: 'Esta compra ya fue confirmada.' }, 409);
      }

      if (pending.status !== 'pending_verification') {
        return json({ error: 'Esta compra ya no admite pago con tarjeta.' }, 409);
      }

      // Tarjeta solo para compras de 2 o más entradas juntas (misma regla
      // que la web): cantidad >= 2, o un grupo (Palco / tú + acompañantes).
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

      amount = Number(pending.total_price);
      currency = pending.currency || 'USD';
      description = `403 Events — ${pending.tier_name}`;
      eventId = pending.event_id;
      // Cada intento usa un order_id distinto (aunque sea la misma compra
      // pendiente) — así, si alguien reintenta, dLocal Go no lo rechaza
      // por un order_id repetido.
      orderId = `${pendingPurchaseId}-${Date.now().toString(36)}`;
      returnParam = `purchaseId=${pendingPurchaseId}`;
      table = 'purchased_tickets';
      rowId = pendingPurchaseId;
    }

    let countryName: string | null = null;
    if (eventId) {
      const { data: eventRow } = await admin.from('events').select('country').eq('id', eventId).single();
      countryName = eventRow?.country ?? null;
    }

    const requestBody = {
      amount,
      currency,
      country: toIsoCountry(countryName),
      order_id: orderId,
      description: description.slice(0, 100),
      notification_url: `${SUPABASE_URL}/functions/v1/dlocalgo-confirm`,
      success_url: `${SITE_URL}/pago-confirmado?${returnParam}`,
      back_url: `${SITE_URL}/pago-confirmado?${returnParam}&cancelado=1`,
      allow_transparent: true,
    };

    const dlResp = await fetch(`${DLOCALGO_API_URL}/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${DLOCALGO_API_KEY}:${DLOCALGO_API_SECRET}`,
      },
      body: JSON.stringify(requestBody),
    });

    const dlData = await dlResp.json().catch(() => null);

    if (!dlResp.ok || !dlData?.merchant_checkout_token) {
      return json({ error: 'No se pudo iniciar el pago con dLocal Go.', detail: dlData }, 502);
    }

    // Guardamos el order_id, el payment id y el checkout token en NUESTRA
    // base de datos — son la referencia para verificar el estado real del
    // pago, nunca lo que mande el navegador.
    await admin
      .from(table)
      .update({
        dlocalgo_order_id: orderId,
        dlocalgo_payment_id: dlData.id ?? null,
        dlocalgo_checkout_token: dlData.merchant_checkout_token,
      })
      .eq('id', rowId);

    return json({ merchantCheckoutToken: dlData.merchant_checkout_token });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
