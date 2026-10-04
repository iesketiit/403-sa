-- =========================================================================
-- UBICACIÓN SECRETA PROTEGIDA
--
-- Antes: el nombre del lugar, la dirección y las coordenadas vivían en la
-- tabla "events", que cualquiera puede leer (la web pública la necesita).
-- Con conocimientos técnicos se podía ver la dirección ANTES de revelarla.
--
-- Ahora viven en "event_secrets", que solo King puede leer. La web las pide
-- con get_event_location(), que solo responde si:
--   - la ubicación ya fue revelada en King, y
--   - quien pregunta tiene entrada aprobada/usada en ese evento (o es
--     Arconte), o es del equipo (admin / admin de ciudad).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo. Sube los cambios de King y de la web
-- junto con este archivo.
-- =========================================================================

-- Por si alguna columna no existe en esta base (migraciones viejas).
alter table public.events
  add column if not exists secret_lat double precision,
  add column if not exists secret_lng double precision,
  add column if not exists secret_locations jsonb not null default '[]'::jsonb;

create table if not exists public.event_secrets (
  event_id uuid primary key references public.events(id) on delete cascade deferrable initially deferred,
  venue_name text,
  address text,
  coordinates text,
  lat double precision,
  lng double precision,
  hints jsonb not null default '[]'::jsonb,
  locations jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.event_secrets enable row level security;

drop policy if exists "event_secrets_team" on public.event_secrets;
create policy "event_secrets_team" on public.event_secrets
  for all using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));
-- Sin lectura pública: la web usa get_event_location().

-- 1) Copiar lo que ya existe (no pisa lo que ya esté en event_secrets).
insert into public.event_secrets (event_id, venue_name, address, coordinates, lat, lng, hints, locations)
select id, secret_venue_name, secret_address, secret_coordinates, secret_lat, secret_lng,
       coalesce(secret_hints, '[]'::jsonb), coalesce(secret_locations, '[]'::jsonb)
  from public.events
 where coalesce(secret_venue_name, '') <> ''
    or coalesce(secret_address, '') <> ''
    or coalesce(secret_coordinates, '') <> ''
    or secret_lat is not null
    or secret_lng is not null
    or coalesce(jsonb_array_length(secret_hints), 0) > 0
    or coalesce(jsonb_array_length(secret_locations), 0) > 0
on conflict (event_id) do nothing;

-- 2) Vaciar las columnas públicas.
update public.events
   set secret_venue_name = null,
       secret_address = null,
       secret_coordinates = null,
       secret_lat = null,
       secret_lng = null,
       secret_hints = '[]'::jsonb,
       secret_locations = '[]'::jsonb;

-- 3) Red de seguridad: si algo (ej. una versión vieja de King) vuelve a
--    escribir la ubicación en "events", se mueve sola a event_secrets.
create or replace function public.move_event_secrets()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.secret_venue_name, '') <> ''
     or coalesce(new.secret_address, '') <> ''
     or coalesce(new.secret_coordinates, '') <> ''
     or new.secret_lat is not null
     or new.secret_lng is not null
     or coalesce(jsonb_array_length(new.secret_hints), 0) > 0
     or coalesce(jsonb_array_length(new.secret_locations), 0) > 0 then
    insert into public.event_secrets as s (event_id, venue_name, address, coordinates, lat, lng, hints, locations, updated_at)
    values (
      new.id,
      nullif(new.secret_venue_name, ''),
      nullif(new.secret_address, ''),
      nullif(new.secret_coordinates, ''),
      new.secret_lat,
      new.secret_lng,
      coalesce(new.secret_hints, '[]'::jsonb),
      coalesce(new.secret_locations, '[]'::jsonb),
      now()
    )
    on conflict (event_id) do update set
      venue_name  = coalesce(excluded.venue_name, s.venue_name),
      address     = coalesce(excluded.address, s.address),
      coordinates = coalesce(excluded.coordinates, s.coordinates),
      lat         = coalesce(excluded.lat, s.lat),
      lng         = coalesce(excluded.lng, s.lng),
      hints       = case when jsonb_array_length(excluded.hints) > 0 then excluded.hints else s.hints end,
      locations   = case when jsonb_array_length(excluded.locations) > 0 then excluded.locations else s.locations end,
      updated_at  = now();
  end if;

  new.secret_venue_name := null;
  new.secret_address := null;
  new.secret_coordinates := null;
  new.secret_lat := null;
  new.secret_lng := null;
  new.secret_hints := '[]'::jsonb;
  new.secret_locations := '[]'::jsonb;
  return new;
end;
$$;

revoke all on function public.move_event_secrets() from public, anon, authenticated;

drop trigger if exists trg_move_event_secrets on public.events;
create trigger trg_move_event_secrets
  before insert or update on public.events
  for each row
  execute function public.move_event_secrets();

-- 4) Lo que ve la web.
create or replace function public.get_event_location(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_revealed boolean;
  v_team boolean := coalesce(public.has_event_access(p_event_id), false);
  v_allowed boolean;
  s public.event_secrets;
begin
  select location_revealed into v_revealed from public.events where id = p_event_id;
  if v_revealed is null then
    return jsonb_build_object('revealed', false, 'access', false);
  end if;

  v_allowed := v_team or (
    v_revealed and auth.uid() is not null and (
      exists (
        select 1 from public.purchased_tickets t
         where t.user_id = auth.uid() and t.event_id = p_event_id and t.status in ('valid', 'used')
      )
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'promoter')
    )
  );

  if not v_allowed then
    return jsonb_build_object('revealed', v_revealed, 'access', false);
  end if;

  select * into s from public.event_secrets where event_id = p_event_id;

  return jsonb_build_object(
    'revealed', v_revealed,
    'access', true,
    'venueName', coalesce(s.venue_name, ''),
    'address', coalesce(s.address, ''),
    'coordinates', coalesce(s.coordinates, ''),
    'lat', s.lat,
    'lng', s.lng,
    'hints', coalesce(s.hints, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_event_location(uuid) from public;
grant execute on function public.get_event_location(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK (devuelve la ubicación a "events" — vuelve a quedar pública)
--
-- drop trigger if exists trg_move_event_secrets on public.events;
-- update public.events e set secret_venue_name = s.venue_name, secret_address = s.address,
--   secret_coordinates = s.coordinates, secret_lat = s.lat, secret_lng = s.lng,
--   secret_hints = s.hints, secret_locations = s.locations
--   from public.event_secrets s where s.event_id = e.id;
-- drop function if exists public.get_event_location(uuid);
-- drop function if exists public.move_event_secrets();
-- drop table if exists public.event_secrets;
-- =========================================================================
