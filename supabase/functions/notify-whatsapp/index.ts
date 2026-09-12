// Edge Function: notify-whatsapp
//
// Manda una notificación al WhatsApp del admin cuando llega una solicitud
// de acceso o una compra nueva, usando CallMeBot (servicio gratuito para
// mandarte mensajes de WhatsApp a ti mismo desde un sistema — no requiere
// WhatsApp Business ni verificación de Meta).
//
// Setup (una sola vez):
//   1. Agrega el contacto de CallMeBot en tu WhatsApp: +34 621 68 89 39
//   2. Mándale por WhatsApp el mensaje: "I allow callmebot to send me messages"
//   3. Te responde con tu API key personal (un número).
//   4. Corre en tu terminal (con Supabase CLI):
//        supabase secrets set ADMIN_WHATSAPP_PHONE=tu_numero_sin_mas_ni_espacios
//        supabase secrets set CALLMEBOT_API_KEY=la_key_que_te_dieron
//   5. Deploy: supabase functions deploy notify-whatsapp --no-verify-jwt
//
// IMPORTANTE (seguridad): esta función se llama sin autenticación desde
// el navegador de cualquier visitante (un invitado anónimo solicitando
// acceso no tiene ninguna sesión que verificar). Por eso NUNCA acepta un
// mensaje de texto libre desde quien la llama — arma el mensaje ELLA
// MISMA, a partir de un "type" fijo y campos concretos, con un tope de
// longitud. Así, aunque alguien llame a esta función directo (sin pasar
// por el sitio), lo único que puede hacer es rellenar una plantilla fija
// con datos falsos — nunca mandar texto arbitrario al WhatsApp real del
// admin.
//
// Si algún día quieres notificar a MÁS de un admin, este es el único
// archivo que habría que tocar (agregar más números y repetir el fetch).

const ADMIN_WHATSAPP_PHONE = Deno.env.get("ADMIN_WHATSAPP_PHONE");
const CALLMEBOT_API_KEY = Deno.env.get("CALLMEBOT_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Recorta cualquier campo a un largo razonable — para que nadie pueda
// mandar un "nombre" de 10,000 caracteres y saturar el mensaje.
function clip(value: unknown, maxLen = 80): string {
  const str = typeof value === "string" ? value : "";
  return str.slice(0, maxLen).replace(/[\r\n]+/g, " ").trim() || "(sin dato)";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método no permitido" }, 405);
  }

  // Si todavía no se configuró CallMeBot, no rompemos nada — solo avisamos
  // por consola y respondemos ok, para que el flujo de solicitud/compra
  // del usuario nunca se vea afectado por esto.
  if (!ADMIN_WHATSAPP_PHONE || !CALLMEBOT_API_KEY) {
    console.warn("⚠️ notify-whatsapp: faltan ADMIN_WHATSAPP_PHONE o CALLMEBOT_API_KEY");
    return json({ success: false, skipped: true });
  }

  try {
    const body = await req.json();
    const { type, fields } = body ?? {};

    let message: string;

    if (type === "new_request") {
      message = `🆕 *Nueva solicitud de acceso*\n${clip(fields?.fullName)}\n${clip(fields?.city)}\n${clip(fields?.email)}`;
    } else if (type === "new_purchase") {
      message = `💰 *Nueva compra*\n${clip(fields?.buyerName)}\n${clip(fields?.tierName)} x${clip(fields?.quantity, 4)}\n${clip(fields?.totalFormatted, 40)}`;
    } else {
      return json({ error: 'type debe ser "new_request" o "new_purchase".' }, 400);
    }

    const url = `https://api.callmebot.com/whatsapp.php?phone=${ADMIN_WHATSAPP_PHONE}&text=${encodeURIComponent(
      message
    )}&apikey=${CALLMEBOT_API_KEY}`;

    const resp = await fetch(url);
    const text = await resp.text();

    if (!resp.ok) {
      console.error("❌ CallMeBot respondió con error:", text);
      return json({ success: false, error: text }, 502);
    }

    return json({ success: true });
  } catch (err) {
    console.error("❌ Error enviando notificación de WhatsApp:", err);
    return json({ success: false, error: (err as Error).message }, 500);
  }
});
