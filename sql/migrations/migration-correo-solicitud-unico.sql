-- =========================================================================
-- "403 — Tu solicitud fue recibida" llegaba DOS veces.
--
-- Al enviar una solicitud, la base de datos y el navegador llaman casi al
-- mismo tiempo a send-request-confirmation. Las dos llamadas revisaban
-- email_log antes de que ninguna hubiera registrado el envío, así que
-- ambas mandaban el correo.
--
-- Esta columna permite que solo la PRIMERA llamada envíe (la función la
-- marca de forma atómica antes de mandar el correo).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Después, publicar send-request-confirmation. Es seguro volver a ejecutarlo.
-- =========================================================================

alter table public.access_requests
  add column if not exists confirmation_sent_at timestamptz;

-- Las solicitudes que ya existen se dan por confirmadas.
update public.access_requests
   set confirmation_sent_at = coalesce(created_at, now())
 where confirmation_sent_at is null
   and created_at < now() - interval '15 minutes';

notify pgrst, 'reload schema';
