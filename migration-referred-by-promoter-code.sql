-- =========================================================================
-- Aplicar automáticamente el 10% de descuento de Arconte en la COMPRA
-- cuando la persona ya usó un código de Arconte válido al REGISTRARSE
-- (solicitud de acceso) — para que no tenga que volver a escribirlo.
--
-- El código va guardado en access_requests.promoter_code_used desde que
-- se agregó esa opción (migration-request-promoter-code.sql), pero
-- approve-access-request nunca lo copiaba al crear el perfil del
-- invitado — así que se perdía justo cuando más se necesita.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

alter table public.profiles
  add column if not exists referred_by_promoter_code text;

comment on column public.profiles.referred_by_promoter_code is
  'Código de Arconte que esta persona usó al registrarse (copiado de access_requests.promoter_code_used al aprobar). Se usa para aplicar el 10% de descuento automáticamente en su primera compra, sin que tenga que volver a escribirlo.';

-- =========================================================================
-- ROLLBACK
--
-- alter table public.profiles drop column if exists referred_by_promoter_code;
-- =========================================================================
