-- =========================================================================
-- Migración: ícono por ciudad + permitir eliminar un evento
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 1) Ícono por evento (crown, skull, flame, moon, sword, shield, eye, star,
--    ghost, bird, paw, waves) — se elige desde King, pestaña "Eventos".
alter table public.events
  add column if not exists icon text not null default 'crown';

-- 2) Al eliminar un evento desde King, sus solicitudes y compras YA
--    existentes no se borran — solo quedan sin ciudad asignada
--    (event_id = null), en vez de bloquear el borrado o desaparecer.
alter table public.access_requests
  drop constraint if exists access_requests_event_id_fkey;
alter table public.access_requests
  add constraint access_requests_event_id_fkey
  foreign key (event_id) references public.events(id) on delete set null;

alter table public.purchased_tickets
  drop constraint if exists purchased_tickets_event_id_fkey;
alter table public.purchased_tickets
  add constraint purchased_tickets_event_id_fkey
  foreign key (event_id) references public.events(id) on delete set null;

-- =========================================================================
-- Fin de la migración.
-- =========================================================================
