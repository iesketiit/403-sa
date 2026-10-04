-- =========================================================================
-- EXPERIENCIA 403
--
--   1) Dress code personal: personajes por ciudad (se crean en King) y el
--      personaje que elige cada invitado con entrada.
--   2) Mapa secreto por niveles: la ubicación se revela sola por fechas.
--      Solo quien tiene entrada ve el contenido de cada nivel abierto.
--   3) Premio al mejor personaje: finalistas que sube el equipo en King y
--      votación (1 voto) de quienes ya entraron al evento.
--   4) Recuerdo digital: no necesita tablas nuevas (usa las entradas
--      "usadas" y el personaje elegido).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- -------------------------------------------------------------------------
-- 0) Ayudante: ¿el usuario actual tiene entrada en este evento?
--    p_entered = true -> solo cuenta si ya entró (QR usado en la puerta).
-- -------------------------------------------------------------------------
create or replace function public.user_has_ticket(p_event_id uuid, p_entered boolean default false)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.purchased_tickets t
     where t.user_id = auth.uid()
       and t.event_id = p_event_id
       and (
         (p_entered and (t.status = 'used' or t.checked_in_at is not null))
         or (not p_entered and t.status in ('valid', 'used'))
       )
  );
$$;

revoke all on function public.user_has_ticket(uuid, boolean) from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1) DRESS CODE PERSONAL
-- -------------------------------------------------------------------------
create table if not exists public.event_characters (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  tagline text,
  description text,
  palette jsonb not null default '[]'::jsonb,     -- ["#722F37", "#D4AF37"]
  tips jsonb not null default '[]'::jsonb,        -- ["Guantes de encaje", ...]
  image_urls jsonb not null default '[]'::jsonb,  -- fotos de referencia
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists event_characters_event_idx on public.event_characters (event_id, sort_order);

alter table public.event_characters enable row level security;

-- Los personajes activos son inspiración: cualquiera puede verlos.
drop policy if exists "event_characters_select" on public.event_characters;
create policy "event_characters_select" on public.event_characters
  for select using (active or public.has_event_access(event_id));

drop policy if exists "event_characters_admin" on public.event_characters;
create policy "event_characters_admin" on public.event_characters
  for all using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));

create table if not exists public.guest_characters (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  character_id uuid not null references public.event_characters(id) on delete cascade,
  chosen_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

alter table public.guest_characters enable row level security;

drop policy if exists "guest_characters_select" on public.guest_characters;
create policy "guest_characters_select" on public.guest_characters
  for select using (user_id = auth.uid() or public.has_event_access(event_id));
-- Sin políticas de escritura: se elige solo con choose_character().

create or replace function public.choose_character(p_character_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select event_id into v_event
    from public.event_characters
   where id = p_character_id and active;

  if v_event is null then
    raise exception 'INVALID_CHARACTER' using errcode = 'P0001';
  end if;

  if not public.user_has_ticket(v_event, false) then
    raise exception 'NEEDS_TICKET' using errcode = 'P0001';
  end if;

  insert into public.guest_characters (user_id, event_id, character_id)
  values (auth.uid(), v_event, p_character_id)
  on conflict (user_id, event_id)
  do update set character_id = excluded.character_id, chosen_at = now();

  return p_character_id;
end;
$$;

revoke all on function public.choose_character(uuid) from public, anon;
grant execute on function public.choose_character(uuid) to authenticated;

-- -------------------------------------------------------------------------
-- 2) MAPA SECRETO POR NIVELES
--    La tabla NO se puede leer desde la web: el contenido solo sale por
--    get_map_levels(), y únicamente para niveles ya abiertos y personas
--    con entrada.
-- -------------------------------------------------------------------------
create table if not exists public.event_map_levels (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  level int not null check (level between 1 and 10),
  title text not null,          -- visible siempre (ej. "La zona")
  teaser text,                  -- visible mientras está cerrado
  body text,                    -- se revela al abrir
  place_label text,             -- nombre del lugar para los mapas
  lat double precision,
  lng double precision,
  unlock_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (event_id, level)
);

alter table public.event_map_levels enable row level security;

drop policy if exists "event_map_levels_admin" on public.event_map_levels;
create policy "event_map_levels_admin" on public.event_map_levels
  for all using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));

create or replace function public.get_map_levels(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_admin boolean := coalesce(public.has_event_access(p_event_id), false);
  v_ticket boolean := coalesce(public.user_has_ticket(p_event_id, false), false);
  v_levels jsonb;
begin
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'level', l.level,
             'title', l.title,
             'teaser', l.teaser,
             'unlockAt', l.unlock_at,
             'unlocked', l.unlock_at <= now()
           )
           || case
                when v_admin or (v_ticket and l.unlock_at <= now()) then
                  jsonb_build_object('body', l.body, 'placeLabel', l.place_label, 'lat', l.lat, 'lng', l.lng)
                else '{}'::jsonb
              end
           order by l.level), '[]'::jsonb)
    into v_levels
    from public.event_map_levels l
   where l.event_id = p_event_id;

  return jsonb_build_object(
    'hasAccess', v_admin or v_ticket,
    'serverNow', now(),
    'levels', v_levels
  );
end;
$$;

revoke all on function public.get_map_levels(uuid) from public;
grant execute on function public.get_map_levels(uuid) to anon, authenticated;

-- -------------------------------------------------------------------------
-- 3) PREMIO AL MEJOR PERSONAJE
-- -------------------------------------------------------------------------
create table if not exists public.contest_finalists (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  character_name text,
  photo_url text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists contest_finalists_event_idx on public.contest_finalists (event_id, sort_order);

create table if not exists public.event_contests (
  event_id uuid primary key references public.events(id) on delete cascade,
  status text not null default 'closed' check (status in ('closed', 'open', 'finished')),
  title text not null default 'Mejor personaje de la noche',
  prize text not null default 'Entrada gratis al próximo evento 403',
  winner_finalist_id uuid references public.contest_finalists(id) on delete set null,
  opened_at timestamptz,
  closed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.contest_votes (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  finalist_id uuid not null references public.contest_finalists(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.contest_finalists enable row level security;
alter table public.event_contests enable row level security;
alter table public.contest_votes enable row level security;

drop policy if exists "contest_finalists_admin" on public.contest_finalists;
create policy "contest_finalists_admin" on public.contest_finalists
  for all using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));

drop policy if exists "event_contests_admin" on public.event_contests;
create policy "event_contests_admin" on public.event_contests
  for all using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));

drop policy if exists "contest_votes_admin_select" on public.contest_votes;
create policy "contest_votes_admin_select" on public.contest_votes
  for select using (public.has_event_access(event_id));
-- Sin escritura directa: se vota solo con cast_contest_vote().

-- Lo que ve el invitado. Los votos solo se muestran al terminar.
create or replace function public.get_contest(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_admin boolean := coalesce(public.has_event_access(p_event_id), false);
  c public.event_contests;
  v_my uuid;
  v_finalists jsonb;
begin
  select * into c from public.event_contests where event_id = p_event_id;
  if c.event_id is null or (c.status = 'closed' and not v_admin) then
    return jsonb_build_object('status', 'closed');
  end if;

  select finalist_id into v_my
    from public.contest_votes
   where event_id = p_event_id and user_id = auth.uid();

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id', f.id,
             'name', f.name,
             'characterName', f.character_name,
             'photoUrl', f.photo_url
           )
           || case
                when c.status = 'finished' or v_admin then
                  jsonb_build_object('votes', (select count(*) from public.contest_votes v where v.finalist_id = f.id))
                else '{}'::jsonb
              end
           order by f.sort_order, f.created_at), '[]'::jsonb)
    into v_finalists
    from public.contest_finalists f
   where f.event_id = p_event_id;

  return jsonb_build_object(
    'status', c.status,
    'title', c.title,
    'prize', c.prize,
    'winnerId', case when c.status = 'finished' then c.winner_finalist_id end,
    'canVote', coalesce(public.user_has_ticket(p_event_id, true), false),
    'myVote', v_my,
    'finalists', v_finalists
  );
end;
$$;

revoke all on function public.get_contest(uuid) from public;
grant execute on function public.get_contest(uuid) to anon, authenticated;

create or replace function public.cast_contest_vote(p_finalist_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event uuid;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  select f.event_id, c.status into v_event, v_status
    from public.contest_finalists f
    left join public.event_contests c on c.event_id = f.event_id
   where f.id = p_finalist_id;

  if v_event is null then
    raise exception 'INVALID_FINALIST' using errcode = 'P0001';
  end if;
  if v_status is distinct from 'open' then
    raise exception 'VOTING_CLOSED' using errcode = 'P0001';
  end if;
  if not public.user_has_ticket(v_event, true) then
    raise exception 'NEEDS_CHECKIN' using errcode = 'P0001';
  end if;

  insert into public.contest_votes (event_id, user_id, finalist_id)
  values (v_event, auth.uid(), p_finalist_id)
  on conflict (event_id, user_id) do nothing;

  if not found then
    raise exception 'ALREADY_VOTED' using errcode = 'P0001';
  end if;

  return p_finalist_id;
end;
$$;

revoke all on function public.cast_contest_vote(uuid) from public, anon;
grant execute on function public.cast_contest_vote(uuid) to authenticated;

-- -------------------------------------------------------------------------
-- 4) Fotos de personajes y finalistas (lectura pública, sube el equipo)
-- -------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('experience-media', 'experience-media', true, 8388608,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "experience_media_select" on storage.objects;
create policy "experience_media_select" on storage.objects
  for select using (bucket_id = 'experience-media');

drop policy if exists "experience_media_write_team" on storage.objects;
create policy "experience_media_write_team" on storage.objects
  for all using (
    bucket_id = 'experience-media'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'local_admin'))
  )
  with check (
    bucket_id = 'experience-media'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'local_admin'))
  );

-- Para que la web y King vean las tablas nuevas de inmediato.
notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK
--
-- drop function if exists public.cast_contest_vote(uuid);
-- drop function if exists public.get_contest(uuid);
-- drop table if exists public.contest_votes;
-- drop table if exists public.event_contests;
-- drop table if exists public.contest_finalists;
-- drop function if exists public.get_map_levels(uuid);
-- drop table if exists public.event_map_levels;
-- drop function if exists public.choose_character(uuid);
-- drop table if exists public.guest_characters;
-- drop table if exists public.event_characters;
-- drop function if exists public.user_has_ticket(uuid, boolean);
-- drop policy if exists "experience_media_write_team" on storage.objects;
-- drop policy if exists "experience_media_select" on storage.objects;
-- delete from storage.buckets where id = 'experience-media';
-- =========================================================================
