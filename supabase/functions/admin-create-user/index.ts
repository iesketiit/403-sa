// Edge Function: admin-create-user
// Permite que un usuario con role='admin' cree cuentas de 'admin' o 'promoter'.
// Usa la SERVICE ROLE KEY (nunca expuesta al navegador) para crear el usuario
// de Supabase Auth y su perfil. Despliega con:
//   supabase functions deploy admin-create-user
// y define el secreto una sola vez con:
//   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=tu_clave_secreta
// (SUPABASE_URL y SUPABASE_ANON_KEY ya existen automáticamente en el entorno
// de toda Edge Function de tu proyecto).

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método no permitido" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";

    // Cliente "como el llamador" para verificar quién está autenticado y su rol.
    const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !user) {
      return json({ error: "No autenticado" }, 401);
    }

    const { data: callerProfile, error: profileErr } = await callerClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileErr || !callerProfile || callerProfile.role !== "admin") {
      return json({ error: "Solo un administrador puede crear usuarios" }, 403);
    }

    const body = await req.json();
    const {
      email,
      password,
      fullName,
      role,
      city,
      phone,
      instagram,
      tiktok,
      commissionRate,
      maxCourtesies,
    } = body ?? {};

    if (!email || !password || !fullName || !role) {
      return json({ error: "Faltan campos obligatorios (email, password, fullName, role)" }, 400);
    }
    if (role !== "admin" && role !== "promoter") {
      return json({ error: "El rol debe ser 'admin' o 'promoter'" }, 400);
    }
    if (String(password).length < 8) {
      return json({ error: "La contraseña debe tener al menos 8 caracteres" }, 400);
    }

    // Cliente con permisos elevados, solo dentro de esta función server-side.
    const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createErr || !created.user) {
      return json({ error: createErr?.message || "No se pudo crear el usuario" }, 400);
    }

    const promoterData = role === "promoter"
      ? {
        code: `ARCONTE-403-${String(fullName).trim().split(/\s+/)[0].toUpperCase()}`,
        commission_rate: typeof commissionRate === "number" ? commissionRate : 0.10,
        total_sales_count: 0,
        total_earned: 0,
        max_courtesies: typeof maxCourtesies === "number" ? maxCourtesies : 4,
        courtesies_sent: [],
      }
      : null;

    const { error: insertErr } = await adminClient.from("profiles").insert({
      id: created.user.id,
      full_name: fullName,
      email,
      role,
      city: city ?? null,
      phone: phone ?? null,
      instagram: instagram ?? null,
      tiktok: tiktok ?? null,
      invitation_code: role === "admin"
        ? `ADMIN-MASTER-${created.user.id.slice(0, 8).toUpperCase()}`
        : promoterData?.code,
      promoter_data: promoterData,
    });

    if (insertErr) {
      // Revertir la creación del usuario de Auth si el perfil no se pudo crear.
      await adminClient.auth.admin.deleteUser(created.user.id);
      return json({ error: insertErr.message }, 400);
    }

    return json({ success: true, userId: created.user.id });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Error inesperado" }, 500);
  }
});
