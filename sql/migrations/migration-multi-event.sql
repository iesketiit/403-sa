-- =========================================================================
-- Migración: soporte multi-evento (varias ciudades al mismo tiempo)
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Es seguro volver a ejecutarlo (usa IF NOT EXISTS / ON CONFLICT).
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1) Tabla de eventos: cada fila es una ciudad/edición completa, con TODO
--    lo que antes vivía en la fila única de event_config.
-- -------------------------------------------------------------------------

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  event_name text not null default '403',
  edition text not null default '',
  city text not null,
  country text not null default 'Ecuador',
  currency text not null default 'USD',
  target_date timestamptz not null default (now() + interval '18 days'),
  location_revealed boolean not null default false,
  secret_venue_name text,
  secret_address text,
  secret_coordinates text,
  secret_hints jsonb not null default '[]'::jsonb,
  what_to_find_revealed boolean not null default false,
  what_to_find_items jsonb not null default '[]'::jsonb,
  ticket_tiers jsonb not null default '[]'::jsonb,
  status text not null default 'coming_soon' check (status in ('open','coming_soon')),
  created_at timestamptz not null default now()
);

-- Migra el evento actual (event_config id=1) como el primer evento: Ibarra.
-- Si ya corriste esto antes, no duplica nada (on conflict do nothing).
insert into public.events (
  slug, event_name, edition, city, country, currency, target_date, location_revealed,
  secret_venue_name, secret_address, secret_coordinates, secret_hints,
  what_to_find_revealed, what_to_find_items, ticket_tiers, status
)
select
  'ibarra', event_name, edition, city, country, currency, target_date, location_revealed,
  secret_venue_name, secret_address, secret_coordinates, secret_hints,
  what_to_find_revealed, what_to_find_items, ticket_tiers, 'open'
from public.event_config
where id = 1
on conflict (slug) do nothing;

-- -------------------------------------------------------------------------
-- 2) event_id en las tablas que ya existían, para saber a qué evento
--    pertenece cada solicitud y cada compra.
-- -------------------------------------------------------------------------

alter table public.access_requests add column if not exists event_id uuid references public.events(id);
alter table public.purchased_tickets add column if not exists event_id uuid references public.events(id);

update public.access_requests set event_id = (select id from public.events where slug = 'ibarra')
  where event_id is null;
update public.purchased_tickets set event_id = (select id from public.events where slug = 'ibarra')
  where event_id is null;

-- -------------------------------------------------------------------------
-- 3) RLS de events: cualquiera puede LEER (la home pública necesita ver
--    la lista de ciudades y sus datos), solo un admin puede crear/editar.
-- -------------------------------------------------------------------------

alter table public.events enable row level security;

drop policy if exists "events_select_public" on public.events;
create policy "events_select_public" on public.events for select
  using (true);

drop policy if exists "events_insert_admin" on public.events;
create policy "events_insert_admin" on public.events for insert
  with check (public.is_admin());

drop policy if exists "events_update_admin" on public.events;
create policy "events_update_admin" on public.events for update
  using (public.is_admin())
  with check (public.is_admin());

-- -------------------------------------------------------------------------
-- 4) submit_access_request ahora acepta el evento al que aplica la
--    solicitud (p_event_id). Se recrea porque cambia la firma.
-- -------------------------------------------------------------------------

drop function if exists public.submit_access_request(text, text, text, text, text, text);

create or replace function public.submit_access_request(
  p_full_name text,
  p_city text,
  p_email text,
  p_phone text,
  p_instagram text,
  p_tiktok text,
  p_event_id uuid default null
)
returns public.access_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  new_row public.access_requests;
begin
  insert into public.access_requests (full_name, city, email, phone, instagram, tiktok, status, event_id)
  values (p_full_name, p_city, p_email, p_phone, p_instagram, p_tiktok, 'pending', p_event_id)
  returning * into new_row;

  return new_row;
end;
$$;

grant execute on function public.submit_access_request(text, text, text, text, text, text, uuid) to anon, authenticated;

-- =========================================================================
-- Fin de la migración.
-- =========================================================================
