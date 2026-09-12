// Edge Function: payphone-confirm
//
// Cuando alguien paga con la Cajita de Pagos de Payphone, el navegador
// nos manda de vuelta un "id" y "clientTransactionId" — pero NUNCA hay
// que confiar en eso solo (cualquiera podría fabricar esos parámetros
// en la URL sin haber pagado nada de verdad). Esta función le pregunta
// a Payphone DIRECTAMENTE, con nuestro token secreto, si esa transacción
// específica de verdad se aprobó — y solo entonces confirma la compra
// en nuestra base de datos.
//
// Deploy: supabase functions deploy payphone-confirm --no-verify-jwt
// Requiere: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PAYPHONE_TOKEN

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const PAYPHONE_TOKEN = Deno.env.get('PAYPHONE_TOKEN')!;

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

    const { id, clientTransactionId, pendingPurchaseId } = await req.json();

    if (!id || !clientTransactionId || !pendingPurchaseId) {
      return json({ error: 'Faltan datos (id, clientTransactionId o pendingPurchaseId).' }, 400);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Busca la compra pendiente que YA habíamos creado en nuestra base
    // antes de mostrarle el widget a la persona (con estado 'pending').
    const { data: pending, error: pendingError } = await admin
      .from('purchased_tickets')
      .select('*')
      .eq('id', pendingPurchaseId)
      .single();

    if (pendingError || !pending) {
      return json({ error: 'No se encontró la compra pendiente asociada.' }, 404);
    }

    // Si ya se confirmó antes (alguien recargó la página de confirmación
    // por accidente), no la vuelve a procesar — solo informa el estado
    // que ya tiene.
    if (pending.status === 'valid') {
      return json({ success: true, alreadyConfirmed: true, purchaseId: pending.id });
    }

    // La pregunta real: ¿Payphone de verdad aprobó este pago?
    const confirmResp = await fetch('https://paymentbox.payphonetodoesposible.com/api/confirm', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${PAYPHONE_TOKEN}`,
      },
      body: JSON.stringify({ id, clientTxId: clientTransactionId }),
    });

    const confirmData = await confirmResp.json().catch(() => null);

    if (!confirmResp.ok || !confirmData) {
      return json({ error: 'No se pudo confirmar la transacción con Payphone.' }, 502);
    }

    // Payphone responde con statusCode: 3 = Aprobada. Otros valores son
    // cancelada/fallida/pendiente — cualquier cosa que no sea 3 se trata
    // como NO aprobada, para no arriesgarse a confirmar algo que en
    // realidad no se cobró.
    const approved = confirmData.statusCode === 3 || confirmData.transactionStatus === 'Approved';

    if (!approved) {
      await admin
        .from('purchased_tickets')
        .update({ status: 'rejected' })
        .eq('id', pendingPurchaseId);

      return json({ success: false, approved: false, reason: confirmData.transactionStatus ?? 'unknown' });
    }

    // Aprobado de verdad — se marca como válida. Esto dispara los mismos
    // triggers que ya existían (comisión del Arconte, cortesías, etc.)
    // porque cambia el mismo campo `status` que usa el resto del sistema.
    const { error: updateError } = await admin
      .from('purchased_tickets')
      .update({
        status: 'valid',
        payphone_transaction_id: String(id),
      })
      .eq('id', pendingPurchaseId);

    if (updateError) {
      return json({ error: updateError.message }, 500);
    }

    return json({ success: true, approved: true, purchaseId: pending.id });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
