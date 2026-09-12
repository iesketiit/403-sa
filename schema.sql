-- =========================================================================
-- 403 — Esquema de base de datos Supabase
-- Ejecutar completo en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Es seguro volver a ejecutarlo (usa IF NOT EXISTS / OR REPLACE / ON CONFLICT).
-- =========================================================================

create extension if not exists pgcrypto;

-- -------------------------------------------------------------------------
-- TABLAS
-- -------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null check (role in ('guest','promoter','admin')),
  city text,
  phone text,
  instagram text,
  tiktok text,
  invitation_code text,
  promoter_data jsonb, -- { code, commission_rate, total_sales_count, total_earned, max_courtesies }
  created_at timestamptz not null default now()
);

create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  city text not null,
  email text not null,
  phone text not null,
  instagram text not null,
  tiktok text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  invitation_code text,
  courtesy_from_promoter jsonb,
  redeemed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.promoter_courtesies (
  id uuid primary key default gen_random_uuid(),
  promoter_id uuid not null references public.profiles(id) on delete cascade,
  promoter_code text not null,
  guest_name text not null,
  guest_city text,
  guest_email text not null,
  guest_phone text,
  guest_instagram text,
  guest_tiktok text,
  courtesy_code text not null,
  status text not null default 'aprobada_automatica',
  created_at timestamptz not null default now()
);

create table if not exists public.purchased_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  buyer_name text not null,
  buyer_email text not null,
  ticket_tier text not null,
  tier_name text not null,
  quantity int not null,
  unit_price numeric not null,
  discount_applied numeric not null default 0,
  total_price numeric not null,
  currency text not null default 'USD',
  promoter_code_used text,
  purchase_date timestamptz not null default now(),
  qr_payload text not null,
  companion jsonb,
  transfer_bank text check (transfer_bank in ('pichincha','otro')),
  status text not null default 'pending_verification'
    check (status in ('pending_verification','valid','used','rejected'))
);

create table if not exists public.event_config (
  id int primary key,
  event_name text not null,
  edition text not null,
  city text not null,
  country text not null default 'Colombia',
  currency text not null default 'COP',
  target_date timestamptz not null,
  location_revealed boolean not null default false,
  secret_venue_name text,
  secret_address text,
  secret_coordinates text,
  secret_hints jsonb not null default '[]'::jsonb,
  what_to_find_revealed boolean not null default false,
  what_to_find_items jsonb not null default '[]'::jsonb,
  ticket_tiers jsonb not null default '[]'::jsonb,
  constraint event_config_single_row check (id = 1)
);

-- Si la tabla ya existía de antes (sin estas columnas), esto las agrega sin romper nada:
alter table public.event_config add column if not exists country text not null default 'Colombia';
alter table public.event_config add column if not exists currency text not null default 'COP';
alter table public.event_config add column if not exists ticket_tiers jsonb not null default '[]'::jsonb;

insert into public.event_config (
  id, event_name, edition, city, target_date, location_revealed,
  secret_venue_name, secret_address, secret_coordinates, secret_hints,
  what_to_find_revealed, what_to_find_items
) values (
  1, '403', 'RITUAL I — EL UMBRAL PROHIBIDO', 'MEDELLÍN, COLOMBIA',
  now() + interval '18 days', false,
  'EL BUNKER SUBTERRÁNEO — NÚCLEO 403',
  'Sector El Poblado / Manilla Clandestino (Acceso por código QR personal)',
  '6.2088° N, 75.5678° W [ZONA RESTRINGIDA]',
  '["Ubicado en las profundidades arquitectónicas del Valle de Aburrá.","Punto de encuentro seguro con guardia privada y valet blindado.","No se admiten cámaras no autorizadas; lentes sellados al ingresar."]'::jsonb,
  false,
  '[{"title":"Sistema de Audio Inmersivo 360°","description":"Acústica calibrada de frecuencias subgraves oscuras y ritual sonoro en vivo.","iconName":"Volume2","locked":false},{"title":"Barra de Elixires Alquímicos 403","description":"Mixología botánica de autor con infusiones de humo y destilados añejados bajo tierra.","iconName":"Wine","locked":false},{"title":"Dress Code: Total Black & Platinum Elements","description":"Código de vestimenta estricto: Negro absoluto, detalles en plata u obsidiana y antifaz ceremonial.","iconName":"Sparkles","locked":false},{"title":"Cámara Sensorial Prohibida","description":"Instalación lumínica reactiva a la temperatura y pulso de los asistentes.","iconName":"Eye","locked":true},{"title":"Lineup Secreto Internacional","description":"3 Headliners de la escena underground berlinesa y francesa sin anunciar públicamente.","iconName":"Radio","locked":true}]'::jsonb
)
on conflict (id) do nothing;

-- -------------------------------------------------------------------------
-- FUNCIONES AUXILIARES
-- -------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Autoregistro de invitado: canjea un código aprobado por access_requests
-- y crea su perfil (guest). Se llama DESPUÉS de que el invitado ya creó
-- su cuenta de Supabase Auth (signUp) con el mismo correo.
create or replace function public.redeem_invitation(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  req record;
  uid uuid := auth.uid();
  uemail text := lower(coalesce(auth.email(), ''));
begin
  if uid is null then
    raise exception 'No autenticado';
  end if;

  select * into req from public.access_requests
    where invitation_code = p_code
      and status = 'approved'
      and redeemed = false
      and lower(email) = uemail
    limit 1;

  if req.id is null then
    raise exception 'Código de invitación inválido, ya usado, o no coincide con tu correo';
  end if;

  insert into public.profiles (id, full_name, email, role, city, phone, instagram, tiktok, invitation_code)
  values (uid, req.full_name, req.email, 'guest', req.city, req.phone, req.instagram, req.tiktok, req.invitation_code)
  on conflict (id) do nothing;

  update public.access_requests set redeemed = true where id = req.id;
end;
$$;

grant execute on function public.redeem_invitation(text) to authenticated;

-- Consulta pública y segura del estado de una solicitud (no expone la tabla completa)
create or replace function public.lookup_access_request(p_query text)
returns table(id uuid, full_name text, city text, email text, instagram text, status text, invitation_code text, created_at timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select id, full_name, city, email, instagram, status, invitation_code, created_at
  from public.access_requests
  where lower(email) = lower(p_query)
     or lower(instagram) = lower(p_query)
     or phone = p_query
  order by created_at desc
  limit 1;
$$;

grant execute on function public.lookup_access_request(text) to anon, authenticated;

-- Envía una solicitud de acceso pública y devuelve SOLO esa fila puntual
-- (evita tener que dar permiso de SELECT público sobre toda la tabla,
-- que expondría los datos de todos los solicitantes).
create or replace function public.submit_access_request(
  p_full_name text,
  p_city text,
  p_email text,
  p_phone text,
  p_instagram text,
  p_tiktok text
)
returns public.access_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  new_row public.access_requests;
begin
  insert into public.access_requests (full_name, city, email, phone, instagram, tiktok, status)
  values (p_full_name, p_city, p_email, p_phone, p_instagram, p_tiktok, 'pending')
  returning * into new_row;

  return new_row;
end;
$$;

grant execute on function public.submit_access_request(text, text, text, text, text, text) to anon, authenticated;

-- Un promotor emite una cortesía: crea el registro de cortesía y una
-- solicitud de acceso ya aprobada para que el invitado se autoregistre.
create or replace function public.create_courtesy(
  p_guest_name text,
  p_guest_city text,
  p_guest_email text,
  p_guest_phone text,
  p_guest_instagram text,
  p_guest_tiktok text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  promoter record;
  pdata jsonb;
  max_c int;
  current_c int;
  new_code text;
  new_courtesy_id uuid;
begin
  select * into promoter from public.profiles where id = auth.uid() and role = 'promoter';
  if promoter.id is null then
    raise exception 'Solo los promotores pueden emitir cortesías';
  end if;

  pdata := coalesce(promoter.promoter_data, '{}'::jsonb);
  max_c := coalesce((pdata->>'max_courtesies')::int, 4);
  select count(*) into current_c from public.promoter_courtesies where promoter_id = promoter.id;

  if current_c >= max_c then
    raise exception 'Límite de % cortesías alcanzado', max_c;
  end if;

  new_code := 'CRT-ARC-' || floor(1000 + random() * 9000)::int || '-' || right(coalesce(pdata->>'code', 'ARC'), 3);

  insert into public.promoter_courtesies
    (promoter_id, promoter_code, guest_name, guest_city, guest_email, guest_phone, guest_instagram, guest_tiktok, courtesy_code)
  values
    (promoter.id, pdata->>'code', p_guest_name, p_guest_city, p_guest_email, p_guest_phone, p_guest_instagram, p_guest_tiktok, new_code)
  returning id into new_courtesy_id;

  insert into public.access_requests
    (full_name, city, email, phone, instagram, tiktok, status, invitation_code, courtesy_from_promoter, redeemed)
  values
    (p_guest_name, p_guest_city, p_guest_email, p_guest_phone, p_guest_instagram, p_guest_tiktok, 'approved', new_code,
     jsonb_build_object('promoterId', promoter.id, 'promoterName', promoter.full_name, 'promoterCode', pdata->>'code'),
     false);

  return jsonb_build_object('id', new_courtesy_id, 'courtesyCode', new_code);
end;
$$;

grant execute on function public.create_courtesy(text, text, text, text, text, text) to authenticated;

-- Al APROBAR una compra (status pasa a 'valid') con código de promotor, se acredita su comisión.
create or replace function public.apply_promoter_commission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  promo record;
  pdata jsonb;
  rate numeric;
begin
  if new.promoter_code_used is not null then
    select * into promo from public.profiles
      where role = 'promoter' and (promoter_data->>'code') ilike new.promoter_code_used
      limit 1;
    if promo.id is not null then
      pdata := coalesce(promo.promoter_data, '{}'::jsonb);
      rate := coalesce((pdata->>'commission_rate')::numeric, 0.10);
      update public.profiles set promoter_data = jsonb_set(
        jsonb_set(pdata, '{total_sales_count}', to_jsonb(coalesce((pdata->>'total_sales_count')::int, 0) + new.quantity)),
        '{total_earned}', to_jsonb(coalesce((pdata->>'total_earned')::numeric, 0) + (new.total_price * rate))
      ) where id = promo.id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_apply_commission on public.purchased_tickets;
create trigger trg_apply_commission
  after update of status on public.purchased_tickets
  for each row
  when (new.status = 'valid' and old.status is distinct from 'valid')
  execute function public.apply_promoter_commission();

-- -------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- -------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.access_requests enable row level security;
alter table public.promoter_courtesies enable row level security;
alter table public.purchased_tickets enable row level security;
alter table public.event_config enable row level security;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
-- No hay policy de INSERT: los perfiles solo se crean vía funciones
-- SECURITY DEFINER (redeem_invitation, create_courtesy) o vía la Edge
-- Function admin-create-user (con la service role key, que ignora RLS).

drop policy if exists "access_requests_insert_public" on public.access_requests;
create policy "access_requests_insert_public" on public.access_requests for insert
  to anon, authenticated
  with check (status = 'pending');

drop policy if exists "access_requests_select_admin" on public.access_requests;
create policy "access_requests_select_admin" on public.access_requests for select
  using (public.is_admin());

drop policy if exists "access_requests_update_admin" on public.access_requests;
create policy "access_requests_update_admin" on public.access_requests for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "courtesies_select" on public.promoter_courtesies;
create policy "courtesies_select" on public.promoter_courtesies for select
  using (promoter_id = auth.uid() or public.is_admin());

drop policy if exists "tickets_select" on public.purchased_tickets;
create policy "tickets_select" on public.purchased_tickets for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "tickets_insert_own" on public.purchased_tickets;
create policy "tickets_insert_own" on public.purchased_tickets for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "tickets_update_admin" on public.purchased_tickets;
create policy "tickets_update_admin" on public.purchased_tickets for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "event_config_select_public" on public.event_config;
create policy "event_config_select_public" on public.event_config for select
  using (true);

drop policy if exists "event_config_update_admin" on public.event_config;
create policy "event_config_update_admin" on public.event_config for update
  using (public.is_admin());

-- =========================================================================
-- Fin del esquema. Después de ejecutarlo:
-- 1) Crea tu primer admin manualmente (ver README-SUPABASE.md paso 3).
-- 2) Despliega la Edge Function admin-create-user (ver README-SUPABASE.md).
-- =========================================================================
