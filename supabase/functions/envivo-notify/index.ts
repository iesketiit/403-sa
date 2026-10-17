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
// Bot: el del 361 (Ibarra), el MISMO al que la persona le escribe desde
// /envivo y el que usan los avisos de compra. Secretos que ya existen:
//   WHATSAPP_BOT_URL_EC, WHATSAPP_BOT_API_KEY_EC
// (No se usa WHATSAPP_BOT_URL: ese es el bot IA del 707.)

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const WHATSAPP_BOT_URL = Deno.env.get("WHATSAPP_BOT_URL_EC");
const WHATSAPP_BOT_API_KEY = Deno.env.get("WHATSAPP_BOT_API_KEY_EC");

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

// Estado del bot antes de mandar: si no está listo, se avisa en vez de decir
// "enviado" cuando el mensaje se iba a quedar en cola.
const BOT_PROBLEM: Record<string, string> = {
  desconectado: "El bot de WhatsApp (361) está desconectado. Reconéctalo en Railway y vuelve a intentar.",
  esperando_qr: "El bot de WhatsApp (361) pide escanear el QR otra vez.",
  sin_entregar: "El bot (361) está conectado pero los mensajes no se están entregando. Hay que volver a vincularlo.",
  caido: "El servidor del bot (361) no responde. Revisa Railway.",
};

async function botProblem(base: string, key: string): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const resp = await fetch(`${base}/health`, { headers: { Authorization: `Bearer ${key}` }, signal: ctrl.signal });
    clearTimeout(t);
    if (!resp.ok) return null; // bot sin /health: se intenta igual
    const data = await resp.json();
    const h = String(data?.health ?? "ok");
    return BOT_PROBLEM[h] ?? null;
  } catch {
    return BOT_PROBLEM.caido;
  }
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
    return json({ error: "El bot de WhatsApp (361) no está configurado: faltan WHATSAPP_BOT_URL_EC / WHATSAPP_BOT_API_KEY_EC." }, 500);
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

    const base = WHATSAPP_BOT_URL.replace(/\/+$/, "");
    const problem = await botProblem(base, WHATSAPP_BOT_API_KEY);
    if (problem) {
      await caller.rpc("envivo_mark_notified", { p_id: id, p_error: problem });
      return json({ error: problem }, 502);
    }

    const botResp = await fetch(`${base}/send-message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${WHATSAPP_BOT_API_KEY}`,
      },
      // kind="envivo": respuesta 1 a 1 a quien pidió entrar desde /envivo.
      // El bot (modo seguro) debe tenerlo en IMPORTANT_KINDS.
      body: JSON.stringify({ phone, message, kind: "envivo" }),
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
