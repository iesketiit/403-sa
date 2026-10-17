// Edge Function: envivo-notify
//
// Cuando el curador acepta o rechaza una solicitud de /envivo, la web de
// caja llama a esta función y el bot de WhatsApp le escribe a la persona:
//   - Aceptada: le manda su RADICADO (6 dígitos) y que se acerque a caja.
//   - Rechazada: un aviso corto y amable.
//
// Seguridad: quién puede pedirlo lo decide la base (envivo_notify_info exige
// el permiso "curador" de esa ciudad). La clave del bot vive solo aquí.
//
// Deploy: supabase functions deploy envivo-notify
// Secretos (ya los usa send-whatsapp-nudge; son los mismos del proyecto):
//   WHATSAPP_BOT_URL, WHATSAPP_BOT_API_KEY

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const WHATSAPP_BOT_URL = Deno.env.get("WHATSAPP_BOT_URL");
const WHATSAPP_BOT_API_KEY = Deno.env.get("WHATSAPP_BOT_API_KEY");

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

function firstName(full: string): string {
  const f = (full || "").trim().split(/\s+/)[0] || "";
  return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : "";
}

function acceptedMessage(name: string, radicado: string): string {
  const n = firstName(name);
  return (
    `Hola${n ? ` ${n}` : ""}, soy 403. 🖤\n\n` +
    `Tu solicitud fue *aceptada*.\n\n` +
    `Tu radicado es: *${radicado}*\n\n` +
    `Acércate a caja, di tu radicado y compra tu entrada en efectivo. ` +
    `Lleva tu cédula.\n\n` +
    `Este número es solo tuyo: sin él no te venden la entrada. No lo compartas.\n\n` +
    `Código 403. No se compra, se merece.`
  );
}

function rejectedMessage(name: string): string {
  const n = firstName(name);
  return (
    `Hola${n ? ` ${n}` : ""}, soy 403.\n\n` +
    `Revisamos tu solicitud y esta vez no pudo ser aprobada. ` +
    `Gracias por querer ser parte.\n\n` +
    `Código 403.`
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método no permitido" }, 405);
  }

  if (!WHATSAPP_BOT_URL || !WHATSAPP_BOT_API_KEY) {
    return json({ error: "El bot de WhatsApp no está configurado." }, 500);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const caller = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userErr } = await caller.auth.getUser();
    if (userErr || !user) {
      return json({ error: "No autenticado" }, 401);
    }

    const { id } = await req.json();
    if (!id || typeof id !== "string") {
      return json({ error: "Falta id" }, 400);
    }

    // La base decide si esta persona puede notificar esta solicitud.
    const { data: info, error: infoErr } = await caller.rpc("envivo_notify_info", { p_id: id });
    if (infoErr || !info) {
      return json({ error: "No tienes permiso o la solicitud no existe." }, 403);
    }

    const { name, phone, status, radicado } = info as {
      name: string;
      phone: string;
      status: "accepted" | "rejected";
      radicado: string | null;
    };

    const message = status === "accepted" && radicado
      ? acceptedMessage(name, radicado)
      : rejectedMessage(name);

    const botResp = await fetch(`${WHATSAPP_BOT_URL}/send-message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${WHATSAPP_BOT_API_KEY}`,
      },
      body: JSON.stringify({ phone, message }),
    });

    let botData: { error?: string } = {};
    try {
      botData = await botResp.json();
    } catch {
      /* respuesta sin JSON */
    }

    if (!botResp.ok) {
      const msg = botData?.error || "El bot de WhatsApp respondió con un error.";
      await caller.rpc("envivo_mark_notified", { p_id: id, p_error: msg });
      return json({ error: msg }, 502);
    }

    await caller.rpc("envivo_mark_notified", { p_id: id, p_error: null });
    return json({ success: true });
  } catch (err) {
    return json({ error: (err as Error).message }, 500);
  }
});
