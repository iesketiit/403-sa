-- =========================================================================
-- VENTAS v3
--
--   A) Lista de espera por localidad: cuando se libera un cupo, al primero
--      de la lista se le reserva por 6 horas y le llega un WhatsApp.
--   B) Mejorar la entrada (ej. General → VIP) pagando la diferencia, por
--      transferencia (se aprueba en King) o tarjeta (se aprueba sola).
--   C) Cambiar el nombre del acompañante: 1 vez, hasta 48 h antes.
--   D) Cupos protegidos también en el servidor (antes solo lo revisaba la
--      web): una compra que se pase del aforo de la localidad se rechaza.
--
-- REQUISITO: haber corrido antes migration-transferencias-v2.sql.
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- -------------------------------------------------------------------------
-- 0) Utilidades: leer la localidad desde events.ticket_tiers
-- -------------------------------------------------------------------------
create or replace function public.tier_json(p_event_id uuid, p_tier text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select t
    from public.events e, jsonb_array_elements(coalesce(e.ticket_tiers, '[]'::jsonb)) t
   where e.id = p_event_id and t->>'id' = p_tier
   limit 1;
$$;

revoke all on function public.tier_json(uuid, text) from public, anon, authenticated;

create or replace function public.tier_price(p_event_id uuid, p_tier text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(tj->>'price', '')::numeric, nullif(tj->>'priceUsd', '')::numeric, 0)
    from (select public.tier_json(p_event_id, p_tier) as tj) x;
$$;

revoke all on function public.tier_price(uuid, text) from public, anon, authenticated;

-- 0 o sin valor = sin límite.
create or replace function public.tier_capacity(p_event_id uuid, p_tier text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(tj->>'capacity', '')::numeric, 0)::int
    from (select public.tier_json(p_event_id, p_tier) as tj) x;
$$;

revoke all on function public.tier_capacity(uuid, text) from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1) Tablas nuevas
-- -------------------------------------------------------------------------
create table if not exists public.tier_waitlist (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  tier_id text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seats int not null default 1 check (seats between 1 and 10),
  status text not null default 'waiting'
    check (status in ('waiting', 'offered', 'purchased', 'expired', 'cancelled')),
  offered_at timestamptz,
  hold_until timestamptz,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists tier_waitlist_active_uniq
  on public.tier_waitlist (event_id, tier_id, user_id)
  where status in ('waiting', 'offered');
create index if not exists tier_waitlist_queue_idx
  on public.tier_waitlist (event_id, tier_id, status, created_at);

alter table public.tier_waitlist enable row level security;
drop policy if exists "tier_waitlist_select" on public.tier_waitlist;
create policy "tier_waitlist_select" on public.tier_waitlist
  for select using (user_id = auth.uid() or public.has_event_access(event_id));
-- Sin insert/update/delete directos: todo pasa por las funciones.

create table if not exists public.ticket_upgrades (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.purchased_tickets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  from_tier text not null,
  from_tier_name text,
  to_tier text not null,
  to_tier_name text,
  price_difference numeric not null,
  card_fee numeric not null default 0,
  amount numeric not null,          -- lo que se cobra (diferencia + recargo tarjeta)
  currency text not null default 'USD',
  method text not null check (method in ('transfer', 'card')),
  status text not null default 'pending'
    check (status in ('pending', 'valid', 'rejected', 'cancelled')),
  bank_account_id uuid references public.event_bank_accounts(id),
  transfer_bank text check (transfer_bank in ('pichincha', 'otro')),
  payment_reference text,
  receipt_path text,
  receipt_uploaded_at timestamptz,
  dlocalgo_order_id text,
  dlocalgo_checkout_token text,
  dlocalgo_payment_id text,
  expired_at timestamptz,
  decided_at timestamptz,
  decided_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists ticket_upgrades_ticket_idx on public.ticket_upgrades (ticket_id);
create index if not exists ticket_upgrades_event_status_idx on public.ticket_upgrades (event_id, status);
create unique index if not exists ticket_upgrades_one_pending
  on public.ticket_upgrades (ticket_id) where status = 'pending';

alter table public.ticket_upgrades enable row level security;
drop policy if exists "ticket_upgrades_select" on public.ticket_upgrades;
create policy "ticket_upgrades_select" on public.ticket_upgrades
  for select using (user_id = auth.uid() or public.has_event_access(event_id) or public.has_finance_access());

-- Cambio de nombre del acompañante
alter table public.purchased_tickets
  add column if not exists holder_name_changes int not null default 0,
  add column if not exists holder_name_changed_at timestamptz,
  add column if not exists holder_name_previous text,
  add column if not exists checked_in_at timestamptz;

-- Un comprobante también puede ser de una mejora: el admin lo puede ver.
drop policy if exists "transfer_receipts_select" on storage.objects;
create policy "transfer_receipts_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'transfer-receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.purchased_tickets t
         where t.receipt_path = storage.objects.name
           and (public.has_event_access(t.event_id) or public.has_finance_access())
      )
      or exists (
        select 1 from public.ticket_upgrades u
         where u.receipt_path = storage.objects.name
           and (public.has_event_access(u.event_id) or public.has_finance_access())
      )
    )
  );

-- -------------------------------------------------------------------------
-- 2) Cupos: vendidas + reservadas
-- -------------------------------------------------------------------------
-- Vendidas (misma regla que antes) + mejoras en curso HACIA esta localidad.
-- p_exclude_user: no cuenta los intentos de tarjeta en curso de esa persona
-- (para que un reintento no se bloquee a sí mismo).
create or replace function public.tier_sold_quantity_for(p_event_id uuid, p_tier text, p_exclude_user uuid)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select (
    select coalesce(sum(coalesce(t.quantity, 1)), 0)
      from public.purchased_tickets t
     where t.event_id = p_event_id
       and t.ticket_tier = p_tier
       and (
         t.status in ('valid', 'used')
         or (
           t.status = 'pending_verification'
           and t.bank_account_id is not null
           and (t.receipt_path is not null or t.purchase_date > now() - interval '48 hours')
         )
         or (
           t.status = 'pending_verification'
           and t.bank_account_id is null
           and t.purchase_date > now() - interval '30 minutes'
           and t.user_id is distinct from p_exclude_user
         )
       )
  )::int + (
    select count(*)
      from public.ticket_upgrades u
     where u.event_id = p_event_id
       and u.to_tier = p_tier
       and u.status = 'pending'
       and (
         (u.method = 'transfer' and (u.receipt_path is not null or u.created_at > now() - interval '48 hours'))
         or (u.method = 'card' and u.created_at > now() - interval '30 minutes' and u.user_id is distinct from p_exclude_user)
       )
  )::int;
$$;

revoke all on function public.tier_sold_quantity_for(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.tier_sold_quantity(p_event_id uuid, p_tier text)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select public.tier_sold_quantity_for(p_event_id, p_tier, null);
$$;

revoke all on function public.tier_sold_quantity(uuid, text) from public;
grant execute on function public.tier_sold_quantity(uuid, text) to anon, authenticated;

-- Cupos reservados por la lista de espera (ofertas vigentes), sin contar
-- la reserva de p_exclude_user (esa persona sí puede usar la suya).
create or replace function public.tier_held_seats(p_event_id uuid, p_tier text, p_exclude_user uuid)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(w.seats), 0)::int
    from public.tier_waitlist w
   where w.event_id = p_event_id
     and w.tier_id = p_tier
     and w.status = 'offered'
     and w.hold_until > now()
     and w.user_id is distinct from p_exclude_user;
$$;

revoke all on function public.tier_held_seats(uuid, text, uuid) from public, anon, authenticated;

-- Lo que ve la web: cupos disponibles PARA QUIEN PREGUNTA, y su estado en
-- la lista de espera de esa localidad.
create or replace function public.tier_availability(p_event_id uuid, p_tier text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cap int := public.tier_capacity(p_event_id, p_tier);
  v_sold int := public.tier_sold_quantity_for(p_event_id, p_tier, v_uid);
  v_held int := public.tier_held_seats(p_event_id, p_tier, v_uid);
  w public.tier_waitlist;
  v_pos int;
begin
  if v_uid is not null then
    select * into w from public.tier_waitlist
     where event_id = p_event_id and tier_id = p_tier and user_id = v_uid
       and status in ('waiting', 'offered')
     limit 1;
    if w.id is not null and w.status = 'waiting' then
      select count(*) + 1 into v_pos from public.tier_waitlist
       where event_id = p_event_id and tier_id = p_tier and status = 'waiting' and created_at < w.created_at;
    end if;
  end if;

  return jsonb_build_object(
    'capacity', v_cap,
    'sold', v_sold,
    'held', v_held,
    'available', case when v_cap > 0 then greatest(0, v_cap - v_sold - v_held) else null end,
    'waitlistStatus', case when w.status = 'offered' and w.hold_until <= now() then null else w.status end,
    'waitlistPosition', v_pos,
    'holdUntil', case when w.status = 'offered' then w.hold_until end,
    'waitlistSeats', w.seats
  );
end;
$$;

revoke all on function public.tier_availability(uuid, text) from public;
grant execute on function public.tier_availability(uuid, text) to anon, authenticated;

-- -------------------------------------------------------------------------
-- 3) Aforo protegido en el servidor (compras desde la web)
-- -------------------------------------------------------------------------
create or replace function public.enforce_tier_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cap int;
  v_used int;
begin
  -- King (admin / admin de ciudad) y procesos del servidor no se limitan:
  -- una cortesía puede pasarse del aforo si el admin lo decide.
  if auth.uid() is null or public.has_event_access(new.event_id) then
    return new;
  end if;
  if new.event_id is null or new.ticket_tier is null or new.status = 'rejected' then
    return new;
  end if;

  v_cap := public.tier_capacity(new.event_id, new.ticket_tier);
  if v_cap <= 0 then
    return new;
  end if;

  -- Las filas anteriores de esta misma compra (grupo) ya se ven aquí.
  v_used := public.tier_sold_quantity_for(new.event_id, new.ticket_tier, new.user_id)
          + public.tier_held_seats(new.event_id, new.ticket_tier, new.user_id);

  if v_used + coalesce(new.quantity, 1) > v_cap then
    raise exception 'TIER_SOLD_OUT' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_tier_capacity() from public, anon, authenticated;

drop trigger if exists trg_enforce_tier_capacity on public.purchased_tickets;
create trigger trg_enforce_tier_capacity
  before insert on public.purchased_tickets
  for each row
  execute function public.enforce_tier_capacity();

-- -------------------------------------------------------------------------
-- 4) Lista de espera
-- -------------------------------------------------------------------------
create or replace function public.join_waitlist(p_event_id uuid, p_tier text, p_seats int default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cap int;
  v_avail int;
  v_seats int := greatest(1, least(coalesce(p_seats, 1), 10));
begin
  if v_uid is null then
    raise exception 'Inicia sesión para unirte a la lista de espera.';
  end if;
  if public.tier_json(p_event_id, p_tier) is null then
    raise exception 'Esa localidad no existe.';
  end if;

  v_cap := public.tier_capacity(p_event_id, p_tier);
  if v_cap <= 0 then
    raise exception 'Esta localidad no tiene aforo limitado: puedes comprar directamente.';
  end if;

  v_avail := v_cap - public.tier_sold_quantity_for(p_event_id, p_tier, v_uid)
                   - public.tier_held_seats(p_event_id, p_tier, v_uid);
  if v_avail >= v_seats then
    raise exception 'Todavía hay cupos: puedes comprar directamente.';
  end if;

  insert into public.tier_waitlist (event_id, tier_id, user_id, seats)
  values (p_event_id, p_tier, v_uid, v_seats)
  on conflict (event_id, tier_id, user_id) where status in ('waiting', 'offered')
  do update set seats = excluded.seats;

  return public.tier_availability(p_event_id, p_tier);
end;
$$;

revoke all on function public.join_waitlist(uuid, text, int) from public, anon;
grant execute on function public.join_waitlist(uuid, text, int) to authenticated;

create or replace function public.leave_waitlist(p_event_id uuid, p_tier text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.tier_waitlist
     set status = 'cancelled'
   where event_id = p_event_id and tier_id = p_tier and user_id = auth.uid()
     and status in ('waiting', 'offered');
$$;

revoke all on function public.leave_waitlist(uuid, text) from public, anon;
grant execute on function public.leave_waitlist(uuid, text) to authenticated;

-- Lo corre el proceso automático (Edge Function process-waitlist, cada
-- 15 min). Cierra ofertas usadas o vencidas y ofrece los cupos libres al
-- siguiente de la lista (orden de llegada). Devuelve las ofertas NUEVAS
-- (sin avisar) para mandarles el WhatsApp.
create or replace function public.process_waitlist()
returns table (waitlist_id uuid, user_id uuid, event_id uuid, tier_id text, seats int, hold_until timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  g record;
  w record;
  v_free int;
begin
  -- a) Ya compró esa localidad → 'purchased'.
  update public.tier_waitlist tw
     set status = 'purchased'
   where tw.status in ('waiting', 'offered')
     and exists (
       select 1 from public.purchased_tickets t
        where t.user_id = tw.user_id
          and t.event_id = tw.event_id
          and t.ticket_tier = tw.tier_id
          and t.purchase_date >= tw.created_at
          and (t.status in ('valid', 'used') or (t.status = 'pending_verification' and t.bank_account_id is not null))
     );

  -- b) Ofertas vencidas → 'expired' (el cupo pasa al siguiente).
  update public.tier_waitlist
     set status = 'expired'
   where status = 'offered' and hold_until <= now();

  -- c) Ofrecer cupos libres, en orden de llegada.
  for g in
    select distinct tw.event_id as ev, tw.tier_id as tier
      from public.tier_waitlist tw
     where tw.status = 'waiting'
  loop
    v_free := public.tier_capacity(g.ev, g.tier);
    if v_free <= 0 then
      continue;
    end if;
    v_free := v_free - public.tier_sold_quantity_for(g.ev, g.tier, null)
                     - public.tier_held_seats(g.ev, g.tier, null);

    for w in
      select tw.id, tw.seats from public.tier_waitlist tw
       where tw.event_id = g.ev and tw.tier_id = g.tier and tw.status = 'waiting'
       order by tw.created_at
    loop
      exit when v_free < w.seats;
      update public.tier_waitlist
         set status = 'offered', offered_at = now(), hold_until = now() + interval '6 hours', notified_at = null
       where id = w.id;
      v_free := v_free - w.seats;
    end loop;
  end loop;

  return query
    select tw.id, tw.user_id, tw.event_id, tw.tier_id, tw.seats, tw.hold_until
      from public.tier_waitlist tw
     where tw.status = 'offered' and tw.hold_until > now() and tw.notified_at is null;
end;
$$;

revoke all on function public.process_waitlist() from public, anon, authenticated;
grant execute on function public.process_waitlist() to service_role;

create or replace function public.mark_waitlist_notified(p_ids uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  update public.tier_waitlist set notified_at = now() where id = any(p_ids);
$$;

revoke all on function public.mark_waitlist_notified(uuid[]) from public, anon, authenticated;
grant execute on function public.mark_waitlist_notified(uuid[]) to service_role;

-- -------------------------------------------------------------------------
-- 5) Mejorar la entrada
-- -------------------------------------------------------------------------
create or replace function public.request_ticket_upgrade(
  p_ticket_id uuid,
  p_to_tier text,
  p_method text,
  p_bank_account_id uuid default null,
  p_transfer_bank text default null
)
returns public.ticket_upgrades
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t public.purchased_tickets;
  v_from jsonb;
  v_to jsonb;
  v_diff numeric;
  v_fee_pct numeric;
  v_fee numeric := 0;
  v_cap int;
  v_row public.ticket_upgrades;
begin
  if v_uid is null then
    raise exception 'Inicia sesión.';
  end if;

  select * into t from public.purchased_tickets where id = p_ticket_id for update;
  if t.id is null or t.user_id <> v_uid then
    raise exception 'Entrada no encontrada.';
  end if;
  if t.status <> 'valid' or t.checked_in_at is not null then
    raise exception 'Solo se puede mejorar una entrada activa que aún no se ha usado.';
  end if;
  if p_method not in ('transfer', 'card') then
    raise exception 'Método de pago inválido.';
  end if;

  v_from := public.tier_json(t.event_id, t.ticket_tier);
  v_to := public.tier_json(t.event_id, p_to_tier);
  if v_to is null then
    raise exception 'Esa localidad no existe.';
  end if;
  if coalesce((v_from->>'isGroupTier')::boolean, false) or coalesce((v_to->>'isGroupTier')::boolean, false) then
    raise exception 'Las entradas de Palco no se pueden mejorar.';
  end if;

  v_diff := public.tier_price(t.event_id, p_to_tier) - public.tier_price(t.event_id, t.ticket_tier);
  if v_diff <= 0 then
    raise exception 'Solo puedes pasar a una localidad de mayor precio.';
  end if;

  if exists (select 1 from public.ticket_upgrades where ticket_id = t.id and status = 'pending') then
    -- Un intento de tarjeta anterior sin terminar se descarta solo; una
    -- transferencia en revisión no.
    update public.ticket_upgrades
       set status = 'cancelled'
     where ticket_id = t.id and status = 'pending' and method = 'card';
    if exists (select 1 from public.ticket_upgrades where ticket_id = t.id and status = 'pending') then
      raise exception 'Ya tienes una mejora en revisión para esta entrada.';
    end if;
  end if;

  v_cap := public.tier_capacity(t.event_id, p_to_tier);
  if v_cap > 0 and (
    public.tier_sold_quantity_for(t.event_id, p_to_tier, v_uid)
    + public.tier_held_seats(t.event_id, p_to_tier, v_uid) + 1
  ) > v_cap then
    raise exception 'TIER_SOLD_OUT';
  end if;

  if p_method = 'transfer' then
    if p_bank_account_id is null then
      raise exception 'Elige la cuenta a la que vas a transferir.';
    end if;
    if p_transfer_bank not in ('pichincha', 'otro') then
      raise exception 'Elige desde qué banco transfieres.';
    end if;
  else
    select coalesce(card_fee_percent, 0) into v_fee_pct from public.events where id = t.event_id;
    v_fee := round(v_diff * coalesce(v_fee_pct, 0) / 100, 2);
  end if;

  insert into public.ticket_upgrades (
    ticket_id, user_id, event_id, from_tier, from_tier_name, to_tier, to_tier_name,
    price_difference, card_fee, amount, currency, method, bank_account_id, transfer_bank, payment_reference
  ) values (
    t.id, v_uid, t.event_id, t.ticket_tier, t.tier_name, p_to_tier, v_to->>'name',
    v_diff, v_fee, v_diff + v_fee, coalesce(t.currency, 'USD'), p_method,
    case when p_method = 'transfer' then p_bank_account_id end,
    case when p_method = 'transfer' then p_transfer_bank end,
    public.ensure_payment_reference(v_uid)
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.request_ticket_upgrade(uuid, text, text, uuid, text) from public, anon;
grant execute on function public.request_ticket_upgrade(uuid, text, text, uuid, text) to authenticated;

create or replace function public.cancel_ticket_upgrade(p_upgrade_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ticket_upgrades
     set status = 'cancelled'
   where id = p_upgrade_id and user_id = auth.uid() and status = 'pending';
$$;

revoke all on function public.cancel_ticket_upgrade(uuid) from public, anon;
grant execute on function public.cancel_ticket_upgrade(uuid) to authenticated;

-- Aplica la mejora (cambia la localidad de la entrada). Solo la llaman
-- decide_ticket_upgrade (King) y las funciones de dLocal Go (servidor).
create or replace function public.apply_ticket_upgrade(p_upgrade_id uuid, p_payment_id text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  u public.ticket_upgrades;
begin
  select * into u from public.ticket_upgrades where id = p_upgrade_id for update;
  if u.id is null or u.status = 'valid' then
    return false;
  end if;

  update public.purchased_tickets
     set ticket_tier = u.to_tier,
         tier_name = coalesce(u.to_tier_name, tier_name)
   where id = u.ticket_id;

  update public.ticket_upgrades
     set status = 'valid',
         decided_at = now(),
         decided_by = auth.uid(),
         dlocalgo_payment_id = coalesce(p_payment_id, dlocalgo_payment_id)
   where id = u.id;

  return true;
end;
$$;

revoke all on function public.apply_ticket_upgrade(uuid, text) from public, anon, authenticated;
grant execute on function public.apply_ticket_upgrade(uuid, text) to service_role;

-- King: aprobar o rechazar una mejora por transferencia.
create or replace function public.decide_ticket_upgrade(p_upgrade_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  u public.ticket_upgrades;
begin
  select * into u from public.ticket_upgrades where id = p_upgrade_id;
  if u.id is null or not public.has_event_access(u.event_id) then
    raise exception 'No autorizado.';
  end if;
  if p_approve then
    if u.status not in ('pending', 'rejected') then
      raise exception 'Esta mejora ya no se puede aprobar.';
    end if;
    perform public.apply_ticket_upgrade(u.id, null);
  else
    update public.ticket_upgrades
       set status = 'rejected', decided_at = now(), decided_by = auth.uid()
     where id = u.id and status = 'pending';
  end if;
end;
$$;

revoke all on function public.decide_ticket_upgrade(uuid, boolean) from public, anon;
grant execute on function public.decide_ticket_upgrade(uuid, boolean) to authenticated;

-- Comprobante de una mejora por transferencia.
create or replace function public.attach_upgrade_receipt(p_upgrade_id uuid, p_path text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  u public.ticket_upgrades;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  select * into u from public.ticket_upgrades where id = p_upgrade_id for update;
  if u.id is null or u.user_id <> v_uid then
    raise exception 'Mejora no encontrada.';
  end if;
  if u.method <> 'transfer' or u.status <> 'pending' then
    raise exception 'Esta mejora ya no está esperando pago.';
  end if;
  if split_part(coalesce(p_path, ''), '/', 1) <> v_uid::text
     or not exists (select 1 from storage.objects where bucket_id = 'transfer-receipts' and name = p_path) then
    raise exception 'No encontramos el archivo subido. Intenta de nuevo.';
  end if;
  update public.ticket_upgrades set receipt_path = p_path, receipt_uploaded_at = v_now where id = u.id;
  return v_now;
end;
$$;

revoke all on function public.attach_upgrade_receipt(uuid, text) from public, anon;
grant execute on function public.attach_upgrade_receipt(uuid, text) to authenticated;

-- Vencer transferencias sin pago (48 h, sin comprobante): compras Y mejoras.
create or replace function public.expire_stale_transfers()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
  v_upg int;
begin
  with stale as (
    select t.id, t.group_batch_id
      from public.purchased_tickets t
     where t.status = 'pending_verification'
       and t.bank_account_id is not null
       and t.receipt_path is null
       and t.purchase_date < now() - interval '48 hours'
       and (auth.uid() is null or public.has_event_access(t.event_id))
  ),
  upd as (
    update public.purchased_tickets p
       set status = 'rejected',
           expired_at = now()
     where p.status = 'pending_verification'
       and (
         p.id in (select id from stale)
         or p.group_batch_id in (select group_batch_id from stale where group_batch_id is not null)
       )
    returning 1
  )
  select count(*) into v_count from upd;

  with u as (
    update public.ticket_upgrades
       set status = 'cancelled', expired_at = now()
     where status = 'pending'
       and method = 'transfer'
       and receipt_path is null
       and created_at < now() - interval '48 hours'
       and (auth.uid() is null or public.has_event_access(event_id))
    returning 1
  )
  select count(*) into v_upg from u;

  return v_count + v_upg;
end;
$$;

revoke all on function public.expire_stale_transfers() from public, anon;
grant execute on function public.expire_stale_transfers() to authenticated;

-- -------------------------------------------------------------------------
-- 6) Cambiar el nombre del acompañante (1 vez, hasta 48 h antes)
-- -------------------------------------------------------------------------
create or replace function public.rename_companion_ticket(p_ticket_id uuid, p_new_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t public.purchased_tickets;
  v_event_date timestamptz;
  v_name text := regexp_replace(trim(coalesce(p_new_name, '')), '\s+', ' ', 'g');
  v_old text;
begin
  if v_uid is null then
    raise exception 'Inicia sesión.';
  end if;

  select * into t from public.purchased_tickets where id = p_ticket_id for update;
  if t.id is null or t.user_id <> v_uid then
    raise exception 'Entrada no encontrada.';
  end if;
  if coalesce(t.is_group_primary, false) or t.group_holder_name is null then
    raise exception 'Solo se puede cambiar el nombre de la entrada de un acompañante.';
  end if;
  if t.status not in ('valid', 'pending_verification') or t.checked_in_at is not null then
    raise exception 'Esta entrada ya no se puede cambiar.';
  end if;
  if t.holder_name_changes >= 1 then
    raise exception 'Ya usaste tu cambio de nombre para esta entrada.';
  end if;

  select target_date into v_event_date from public.events where id = t.event_id;
  if v_event_date is not null and now() > v_event_date - interval '48 hours' then
    raise exception 'Los cambios de nombre cierran 48 horas antes del evento.';
  end if;

  if length(v_name) < 5 or length(v_name) > 80 or array_length(string_to_array(v_name, ' '), 1) < 2 then
    raise exception 'Escribe nombre y apellido completos.';
  end if;

  v_old := t.group_holder_name;
  if lower(v_old) = lower(v_name) then
    raise exception 'Es el mismo nombre.';
  end if;

  update public.purchased_tickets
     set group_holder_name = v_name,
         holder_name_previous = v_old,
         holder_name_changes = holder_name_changes + 1,
         holder_name_changed_at = now(),
         companion = case
           when companion is not null and lower(companion->>'fullName') = lower(v_old)
             then jsonb_set(companion, '{fullName}', to_jsonb(v_name))
           else companion end
   where id = t.id;

  -- En compras de varias personas, los datos del acompañante también
  -- viven en la fila del titular (para King).
  if t.group_batch_id is not null then
    update public.purchased_tickets
       set companion = case
             when companion is not null and lower(companion->>'fullName') = lower(v_old)
               then jsonb_set(companion, '{fullName}', to_jsonb(v_name)) else companion end,
           companion2 = case
             when companion2 is not null and lower(companion2->>'fullName') = lower(v_old)
               then jsonb_set(companion2, '{fullName}', to_jsonb(v_name)) else companion2 end
     where group_batch_id = t.group_batch_id and is_group_primary = true;
  end if;

  return v_name;
end;
$$;

revoke all on function public.rename_companion_ticket(uuid, text) from public, anon;
grant execute on function public.rename_companion_ticket(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- =========================================================================
-- PASO APARTE — aviso automático de la lista de espera cada 5 minutos.
-- Usa el MISMO secreto de Vault que ya creaste para los envíos
-- progresivos (broadcast_cron_secret). Correr en una consulta NUEVA,
-- después de publicar la función process-waitlist desde king-main:
--
--   select cron.unschedule(jobid) from cron.job where jobname = 'process-waitlist';
--   select cron.schedule(
--     'process-waitlist',
--     '*/5 * * * *',
--     $$
--     select net.http_post(
--       url := 'https://zhklyoykeiizsxuvrnzq.supabase.co/functions/v1/process-waitlist',
--       headers := jsonb_build_object(
--         'Content-Type', 'application/json',
--         'Authorization', 'Bearer ' || (
--           select decrypted_secret from vault.decrypted_secrets where name = 'broadcast_cron_secret'
--         )
--       ),
--       body := '{}'::jsonb
--     );
--     $$
--   );
-- =========================================================================

-- =========================================================================
-- ROLLBACK
--
-- drop trigger if exists trg_enforce_tier_capacity on public.purchased_tickets;
-- drop function if exists public.enforce_tier_capacity();
-- select cron.unschedule(jobid) from cron.job where jobname = 'process-waitlist';
-- (las tablas tier_waitlist y ticket_upgrades se pueden dejar; sin la web
--  nueva nadie las usa)
-- =========================================================================
