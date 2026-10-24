---
name: checklist-seguridad
description: Checklist de seguridad para estos proyectos Vite + Supabase (secretos y variables de entorno, validación de entradas, XSS, auth, RLS y funciones SECURITY DEFINER, Edge Functions y CORS, pagos, subida de archivos, dependencias) para usar cuando se toque auth, acceso a datos, pagos, Edge Functions o entradas del usuario.
---
<!-- Adaptado de everything-claude-code (Affaan Mustafa), licencia MIT — https://github.com/affaan-m/everything-claude-code -->

# Checklist de seguridad (React + Vite + Supabase)

Los tres proyectos (403-sa, 403puerta, king) son SPA sin servidor propio: todo lo que llega al navegador es público y cualquiera puede llamar a Supabase con la anon key saltándose la interfaz. La seguridad real vive en **RLS**, en las **funciones SQL SECURITY DEFINER** y en las **Edge Functions** (Deno). Validar en React es solo experiencia de usuario.

## Cómo trabajar

- Inspecciona antes de proponer: `src/utils/supabaseClient.ts`, `src/utils/api.ts` (en king reexporta `src/utils/api/`), `supabase/functions/` (403-sa y king), las migraciones (`sql/migrations/`; en 403puerta, `supabase/*.sql`) y `schema.sql` (403-sa).
- No inventes tablas, columnas, RPC ni Edge Functions: búscalas con grep. Si algo solo existe en la base (no en el repo), dilo y pide el SQL real.
- Mantén el diseño y la lógica existentes; entrega código completo, no fragmentos con `...`.
- Nunca despliegues (`supabase functions deploy`, `supabase secrets set`, Vercel), ni ejecutes SQL en producción, ni borres datos sin autorización explícita. Entrega las migraciones como archivo con su sección de ROLLBACK, como las que ya existen.

## 1. Secretos y variables de entorno

- Solo las `VITE_*` llegan al bundle, y **toda** `VITE_*` es pública aunque se llame "secret" (`VITE_SECRET_KNOCK_CODE` es un easter egg, no un secreto).
- Públicas por diseño: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key), `VITE_DLOCALGO_SMARTFIELDS_KEY`.
- Solo como secrets de Edge Function: la service_role (`SUPABASE_SERVICE_ROLE_KEY` o `SB_SERVICE_ROLE_KEY`, según la función), `DLOCALGO_API_KEY`/`DLOCALGO_API_SECRET`, `PAYPHONE_TOKEN`, `BROADCAST_CRON_SECRET`, `RESEND_*`, `VAPID_PRIVATE_KEY`, `WHATSAPP_*`, `CALLMEBOT_API_KEY`.

```ts
// ❌ Una clave privada con prefijo VITE_ termina en dist/ y la ve cualquiera
const key = import.meta.env.VITE_SERVICE_ROLE_KEY;

// ✅ En el navegador, solo la publishable key (src/utils/supabaseClient.ts)
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

// ✅ En la Edge Function, el secreto se lee de Deno.env y nunca se devuelve al cliente
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
```

- [ ] `.gitignore` con `.env*` y `!.env.example`; `.env.example` solo con valores de ejemplo.
- [ ] Ningún secreto en el código ni en el historial (`git log -p -S "<fragmento>"`).
- [ ] Tras `npm run build`, buscar en `dist/` las claves privadas conocidas (o `sb_secret_`): no deben aparecer.
- [ ] En Vercel solo variables `VITE_*`; los secretos van en Supabase.

## 2. Validación de entradas

- El navegador nunca decide precio, estado, rol ni dueño de una fila. Ejemplo real: `guard_ticket_insert` y `validate_ticket_prices` (403-sa, `migration-seguridad-precios.sql`) recalculan en el servidor lo que manda la web.
- En Edge Functions, el body es `unknown` hasta validarlo: tipo, longitud, formato y listas blancas (patrón de `status-lookup`):

```ts
const body = await req.json().catch(() => ({}));
const email = String(body?.email ?? '').trim().toLowerCase();
if (!email || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  return json({ ok: false, error: 'Escribe un correo válido.' }, 400);
}
const KINDS = ['ticket', 'upgrade'] as const;
const kind = KINDS.find(k => k === body?.kind);
if (!kind) return json({ error: 'Tipo inválido.' }, 400);
```

- Filtros de PostgREST: pasa cada valor como argumento de su método (`.eq`, `.ilike`, `.in`). Nunca interpoles texto del usuario en `.or()` o `.filter()`: ahí el texto es sintaxis de filtro y puede ampliar los resultados (grave con el cliente service_role, que no tiene RLS).

```ts
// ❌ El texto del usuario se convierte en sintaxis de filtro
supabase.from('access_requests').select('id').or(`email.eq.${input},full_name.ilike.%${input}%`);

// ✅ Valor como parámetro; en ilike escapa % y _ (como escapeLike en status-lookup).
// PostgREST también trata * como comodín: si el valor no debe llevarlo, recházalo antes.
const escapeLike = (s: string) => s.replace(/[\\%_]/g, c => '\\' + c);
supabase.from('access_requests').select('id').ilike('email', escapeLike(input));
```

- En plpgsql, SQL dinámico solo con `format('%I', ...)` o `execute ... using`; nunca concatenando.
- Los errores de negocio salen como códigos (`raise exception 'NOT_AUTHORIZED' using errcode = 'P0001'`) y el front los traduce a un mensaje amable (como hace `rpcError` en 403-sa con `TIER_SOLD_OUT`).

## 3. XSS y Content Security Policy

- React escapa el texto por defecto. No uses `dangerouslySetInnerHTML` con datos de la base o del usuario; si fuera inevitable, sanitiza con DOMPurify (dependencia nueva: pide permiso antes).
- URLs dinámicas en `href`/`src`: `javascript:` es XSS. Permite solo el mismo origen, `https:`, `mailto:` y `tel:`:

```ts
const SAFE_PROTOCOLS = ['https:', 'mailto:', 'tel:'];
export const safeHref = (url: string): string | undefined => {
  try {
    const u = new URL(url, window.location.origin);
    return u.origin === window.location.origin || SAFE_PROTOCOLS.includes(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
};
```

- Correos HTML desde Edge Functions: escapa todo texto variable (`escapeHtml` de `send-broadcast-email`; si va dentro de un atributo, escapa también `"` y `'`).
- supabase-js guarda la sesión en `localStorage`: un XSS equivale a robar la cuenta. No guardes otros tokens a mano.
- CSP como una regla más dentro del array `headers` de `vercel.json` (403-sa ya lo tiene; king y 403puerta no tienen `vercel.json`: confirma su configuración en Vercel antes de crear uno). Empieza en modo Report-Only en un Preview, revisa las violaciones en la consola del navegador y ajusta con lo que realmente cargue (Supabase con `wss:` para Realtime, Google Fonts, dLocal Go). Ejemplo de partida, no lista final:

```json
{
  "source": "/(.*)",
  "headers": [
    { "key": "Content-Security-Policy-Report-Only", "value": "default-src 'self'; script-src 'self' https://checkout.dlocalgo.com https://checkout-sbx.dlocalgo.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://<proyecto>.supabase.co wss://<proyecto>.supabase.co; frame-src https://checkout.dlocalgo.com https://checkout-sbx.dlocalgo.com; frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
    { "key": "X-Content-Type-Options", "value": "nosniff" },
    { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
  ]
}
```

## 4. Autenticación y autorización

- Ocultar una pestaña en King o filtrar por rol en 403puerta es solo UX. La autorización está en RLS, en las funciones SQL y en las Edge Functions.
- En una Edge Function privilegiada, valida el JWT y el rol en `profiles` antes de tocar nada (patrón de `admin-delete-user`):

```ts
const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
if (!jwt) return json({ error: 'No autenticado.' }, 401);

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
const { data: caller, error: callerError } = await admin.auth.getUser(jwt);
if (callerError || !caller.user) return json({ error: 'Sesión inválida.' }, 401);

const { data: profile } = await admin
  .from('profiles')
  .select('role, event_id')
  .eq('id', caller.user.id)
  .single();
if (profile?.role !== 'admin' && profile?.role !== 'local_admin') {
  return json({ error: 'No tienes permisos de administrador.' }, 403);
}
// local_admin: comprueba además que el recurso sea de su misma ciudad (event_id).
```

- `verify_jwt` solo comprueba que el token sea válido, no quién es ni qué rol tiene. Las funciones con `--no-verify-jwt` (webhooks, cron, `status-lookup`) se protegen solas: secreto compartido que falla cerrado si no está configurado (`BROADCAST_CRON_SECRET` en `notify-tick`), la service_role como Bearer en llamadas entre funciones (`send-status-email`), consulta al proveedor o límites de uso.
- Con el cliente service_role no hay RLS: verifica tú la pertenencia y el rol antes de leer o escribir en nombre de alguien.
- `local_admin` solo actúa sobre su ciudad: en SQL usa `public.has_event_access(event_id)`; en Edge Functions, compara `event_id` como hace `admin-delete-user`.

## 5. RLS y funciones SECURITY DEFINER

- [ ] Toda tabla nueva en `public` con `enable row level security`. Sin policy no hay acceso (buen punto de partida).
- [ ] Policies con `to anon` / `to authenticated` explícito y `with check` en insert/update (como `access_requests_insert_public`, que fuerza `status = 'pending'`).
- [ ] **RLS filtra filas, no columnas.** Una policy que deja actualizar el propio perfil también deja cambiar `role` o `event_id`. Protege esas columnas con un trigger `BEFORE UPDATE`, con privilegios por columna (`revoke update` + `grant update (<columnas editables>)`) o moviendo el cambio a una función angosta.
- [ ] Vistas nuevas con `with (security_invoker = true)`; si no, ignoran la RLS de las tablas.
- [ ] Storage privado con policies por carpeta: `(storage.foldername(name))[1] = auth.uid()::text`.

Plantilla de función SECURITY DEFINER (basada en `set_event_card_fee_percent`):

```sql
create or replace function public.set_event_card_fee_percent(p_event_id uuid, p_percent numeric)
returns void
language plpgsql
security definer
set search_path = public          -- obligatorio: evita que otro schema "suplante" tablas o funciones
as $$
begin
  if not public.can_edit_finance() then          -- autorización dentro de la función
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if p_percent is null or p_percent < 0 or p_percent > 100 then   -- validación: null no cumple "< 0" ni "> 100"
    raise exception 'INVALID_PERCENT' using errcode = 'P0001';
  end if;
  update public.events set card_fee_percent = p_percent where id = p_event_id;
end;
$$;

-- En Supabase, anon y authenticated reciben EXECUTE por defecto: revocar solo de public no basta
-- (attach_transfer_receipt ya lo hace bien; varias funciones antiguas solo revocan de public).
revoke all on function public.set_event_card_fee_percent(uuid, numeric) from public, anon;
grant execute on function public.set_event_card_fee_percent(uuid, numeric) to authenticated;
```

- Funciones de trigger y auxiliares internas: `revoke all ... from public, anon, authenticated`, como `guard_ticket_insert`.
- Devuelve solo las columnas necesarias (como `search_door_directory`, que no expone tablas completas).

## 6. Edge Functions y CORS

- CORS no es autenticación: solo limita a los navegadores; `curl` lo ignora.
- Las funciones de administración de King (`admin-*`, `approve-access-request`, `reject-access-request`, `revoke-approved-access`, `resend-credentials`) leen el origen de `KING_ALLOWED_ORIGIN` con respaldo `'*'`: confirma que el secreto esté puesto en producción. El resto (pagos de 403-sa, `status-lookup`, `create-courtesy`, etc.) responde `'*'`. Si hacen falta varios orígenes, refleja `Origin` solo si está en la lista y añade `Vary: Origin`; nunca reflejes cualquier origen.
- Responde `OPTIONS`, rechaza otros métodos con 405 y parsea el body con `.catch(() => ({}))`.
- Al público, mensajes genéricos; el detalle va a `console.error` (logs de Supabase). No devuelvas `error.message` de la base a usuarios anónimos.
- Imports de Deno con versión fija cuando sea posible: `npm:@supabase/supabase-js@2` y `https://esm.sh/@supabase/supabase-js@2` solo fijan la versión mayor.

## 7. Pagos (dLocal Go, Payphone, transferencias)

- Los datos de tarjeta nunca pasan por nuestro servidor: SmartFields tokeniza en el navegador.
- Nunca confíes en `id`, estado o monto que manden el navegador o un webhook: consulta al proveedor servidor a servidor con nuestras llaves (`fetchPaymentById`, `payphone-confirm`).
- Compara monto y moneda con la base (`amountMatches`); un estado desconocido cuenta como no aprobado (`classifyStatus`).
- Aprobación idempotente (`approveCardPurchase`): solo se aprueba si la compra aún no estaba válida, porque la confirmación del navegador, `dlocalgo-verify-status` y el webhook (`notification_url`) pueden llegar a la vez.
- El precio lo calcula el servidor; el `total_price` del cliente se valida, nunca se acepta tal cual.
- En logs, IDs de pago y de compra; nunca `cardToken`, documento completo ni llaves.

## 8. Subida de archivos

Patrón de `uploadTransferReceipt` (403-sa): límite de tamaño, lista blanca de MIME, extensión saneada, ruta `${uid}/...`, `upsert: false`, bucket privado y asociación por RPC, que comprueba la pertenencia en el servidor.

- [ ] Los límites del cliente son UX: repítelos en el bucket (`file_size_limit`, `allowed_mime_types`) y en las policies de storage.
- [ ] Archivos privados se muestran con `createSignedUrl(path, segundos)` (como King con los comprobantes), no con `getPublicUrl`.
- [ ] No aceptes `image/svg+xml` sin sanitizar, menos aún en buckets públicos: un SVG puede llevar scripts.

## 9. Límites de uso y abuso

- Las funciones públicas limitan por correo y por IP usando una tabla (`status_lookups` en `status-lookup`) y responden 429 al superarlos.
- Respuestas idénticas exista o no el dato (el `GENERIC` de `status-lookup`), para que no se pueda averiguar quién está registrado.
- `x-forwarded-for` es una pista, no una identidad: combínalo con límites por correo o por usuario.
- Usa restricciones de la base (`unique`, `check`) contra duplicados, además de las validaciones del front. Revisa los límites de Supabase Auth en el dashboard.

## 10. Datos sensibles y logs

- Evita dejar logs de depuración sueltos en el código final. El mensaje de consola de 403-sa (`src/utils/consoleSecret.ts`) es intencional: no lo quites.
- Nunca registres contraseñas, tokens, `cardToken`, llaves ni datos personales completos; en las Edge Functions registra IDs.
- Selecciona solo las columnas necesarias; evita `select('*')` en datos de personas (correo, teléfono, documento).

## 11. Dependencias

- `npm audit --omit=dev` (lo que llega al navegador) y `npm outdated`; `package-lock.json` siempre commiteado. La CI ya usa `npm ci`.
- 403-sa tiene además `bun.lock`: si cambias dependencias, que ambos lockfiles queden coherentes o pregunta cuál manda.
- No agregues dependencias nuevas sin preguntar. `npm audit fix` cambia el lockfile: propónlo y verifica después; `--force` (sube versiones mayores) nunca sin permiso.

## 12. Verificación antes de entregar

En cada proyecto tocado, lo mismo que corre la CI:

```bash
npm run lint    # tsc --noEmit
npm test        # vitest run
npm run build
```

- Para helpers de validación puros, agrega pruebas en `src/utils/__tests__/` siguiendo el estilo de `sanitize.test.ts`.
- Prueba los cambios de RLS o de funciones sin sesión (anon) y con un usuario sin privilegios (guest o promoter), no solo con admin.

## Checklist rápido

- [ ] Ningún secreto en el navegador, en el repo ni en `dist/`.
- [ ] Entradas validadas en el servidor (RLS `with check`, triggers, funciones, Edge Functions).
- [ ] Sin `.or()`/`.filter()` con texto del usuario; SQL dinámico solo con `format`/`using`.
- [ ] Sin `dangerouslySetInnerHTML` con datos externos; URLs dinámicas filtradas.
- [ ] Edge Functions: JWT y rol verificados, o secreto/consulta al proveedor si son públicas.
- [ ] RLS activa; columnas sensibles protegidas; SECURITY DEFINER con `set search_path` y grants revisados.
- [ ] Pagos verificados con el proveedor; monto y moneda comparados; aprobación idempotente.
- [ ] Archivos limitados en el bucket y servidos con URL firmada si son privados.
- [ ] Errores genéricos al público; sin datos sensibles en logs.
- [ ] `npm run lint`, `npm test` y `npm run build` en verde.
- [ ] Nada desplegado, ejecutado en producción ni borrado sin autorización.
