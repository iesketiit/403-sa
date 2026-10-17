// Edge Function: send-request-confirmation
//
// Manda el correo de "solicitud recibida" — a diferencia de las
// funciones de King, esta SÍ la llama un visitante anónimo (sin sesión
// de admin), porque es justo el momento en que alguien envía su
// solicitud de acceso desde el sitio público.
//
// Como no hay una sesión de admin que verificar aquí, la seguridad es
// distinta: en vez de aceptar un correo/nombre libres (lo que permitiría
// mandar cualquier texto a cualquier correo), esta función solo acepta
// el ID de una solicitud real ya guardada, y arma el correo ELLA MISMA
// con los datos reales de esa fila — nunca con texto que mande quien
// llama. Además:
//   - Solo funciona con solicitudes creadas en los últimos 10 minutos
//     (evita que alguien reuse un ID viejo encontrado en otro lado para
//     spamear un correo repetido mucho después).
//   - Solo manda el correo UNA vez por solicitud (si ya se registró un
//     envío de este tipo para este correo, no lo repite, y la columna
//     confirmation_sent_at evita el doble envío cuando la base de datos y el
//     navegador la llaman al mismo tiempo — migration-correo-solicitud-unico.sql).
//
// Deploy: supabase functions deploy send-request-confirmation --no-verify-jwt
// Requiere: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

    const { requestId } = await req.json();
    if (!requestId) {
      return json({ error: 'requestId es obligatorio.' }, 400);
    }

    // Correo de "solicitud recibida" APAGADO: por correo solo salen
    // aprobación, rechazo, compra aprobada/rechazada y cortesías.
    // Para volver a encenderlo: secreto CORREO_SOLICITUD_RECIBIDA=on.
    if (Deno.env.get('CORREO_SOLICITUD_RECIBIDA') !== 'on') {
      return json({ success: true, skipped: 'correo de solicitud recibida apagado' });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: reqRow, error: reqError } = await admin
      .from('access_requests')
      .select('id, email, full_name, event_id, created_at')
      .eq('id', requestId)
      .single();

    if (reqError || !reqRow) {
      // No revela si existe o no — solo dice ok, para no darle a nadie
      // una forma de confirmar IDs válidos probando al azar.
      return json({ success: true });
    }

    const ageMs = Date.now() - new Date(reqRow.created_at).getTime();
    if (ageMs > 10 * 60 * 1000) {
      return json({ success: true });
    }

    const { data: existingLog } = await admin
      .from('email_log')
      .select('id')
      .ilike('email', reqRow.email)
      .eq('event_type', 'request-received')
      .limit(1);

    if (existingLog && existingLog.length > 0) {
      return json({ success: true });
    }

    // La base de datos y el navegador llaman a esta función casi al mismo
    // tiempo: las dos pasaban la revisión de arriba antes de que ninguna
    // registrara el envío, y el correo salía DOBLE. Ahora la primera que
    // "marca" la solicitud es la única que envía.
    const { data: claimed, error: claimError } = await admin
      .from('access_requests')
      .update({ confirmation_sent_at: new Date().toISOString() })
      .eq('id', reqRow.id)
      .is('confirmation_sent_at', null)
      .select('id');
    if (!claimError && (!claimed || claimed.length === 0)) {
      return json({ success: true });
    }

    await fetch(`${SUPABASE_URL}/functions/v1/send-status-email`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: reqRow.email,
        name: reqRow.full_name || 'invitado',
        type: 'request-received',
        eventId: reqRow.event_id ?? null,
      }),
    });

    return json({ success: true });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
