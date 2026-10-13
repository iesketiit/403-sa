-- =========================================================================
-- PASE DE COMPRA: habilitar a UNA persona para comprar aunque esté agotado
--
-- Desde King (Usuarios → "Habilitar compra") el admin le da a una persona
-- un pase para una localidad: X entradas (o X palcos) durante N horas.
-- Con el pase, ESA persona puede comprar aunque la localidad esté agotada
-- (por aforo o marcada a mano) y sin el límite de 3 entradas por persona.
-- Para todos los demás sigue agotado. Paga normal (transferencia/tarjeta)
-- y la compra se aprueba como siempre.
--
-- El pase se va gastando con lo que compra (entradas no rechazadas hechas
-- desde que se creó el pase) y vence solo.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

create table if not exists public.purchase_passes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  tier_id text not null,
  seats int not null check (seats between 1 and 200),
  note text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists purchase_passes_lookup
  on public.purchase_passes (user_id, event_id, tier_id);

alter table public.purchase_passes enable row level security;

drop policy if exists purchase_passes_select on public.purchase_passes;
create policy purchase_passes_select on public.purchase_passes
  for select to authenticated
  using (user_id = auth.uid() or public.has_event_access(event_id));
-- Sin políticas de insert/update/delete: solo por las funciones de abajo.

-- Entradas que le quedan a esta persona por sus pases activos.
create or replace function public.pass_seats_left(p_event_id uuid, p_tier text, p_user uuid)
returns int
language sql
stable
security definer
set search_path = public
as $$
  with active as (
    select seats, created_at
      from public.purchase_passes
     where user_id = p_user
       and event_id = p_event_id
       and tier_id = p_tier
       and revoked_at is null
       and expires_at > now()
  )
  select case
    when not exists (select 1 from active) then 0
    else greatest(0,
      (select sum(seats) from active)::int
      - (select coalesce(sum(coalesce(t.quantity, 1)), 0)::int
           from public.purchased_tickets t
          where t.user_id = p_user
            and t.event_id = p_event_id
            and t.ticket_tier = p_tier
            and t.status <> 'rejected'
            and t.purchase_date >= (select min(created_at) from active))
    )
  end;
$$;

revoke all on function public.pass_seats_left(uuid, text, uuid) from public, anon, authenticated;

-- King: dar un pase (admin global o admin de esa ciudad).
create or replace function public.grant_purchase_pass(
  p_user_id uuid,
  p_event_id uuid,
  p_tier_id text,
  p_seats int,
  p_hours int default 48,
  p_note text default null
)
returns public.purchase_passes
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.purchase_passes;
begin
  if not public.has_event_access(p_event_id) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if public.tier_json(p_event_id, p_tier_id) is null then
    raise exception 'INVALID_TIER' using errcode = 'P0001';
  end if;
  if p_seats is null or p_seats < 1 or p_seats > 200 then
    raise exception 'INVALID_SEATS' using errcode = 'P0001';
  end if;
  if p_hours is null or p_hours < 1 or p_hours > 24 * 30 then
    raise exception 'INVALID_HOURS' using errcode = 'P0001';
  end if;

  insert into public.purchase_passes (user_id, event_id, tier_id, seats, note, expires_at, created_by)
  values (p_user_id, p_event_id, p_tier_id, p_seats, nullif(trim(coalesce(p_note, '')), ''),
          now() + make_interval(hours => p_hours), auth.uid())
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.grant_purchase_pass(uuid, uuid, text, int, int, text) from public, anon;
grant execute on function public.grant_purchase_pass(uuid, uuid, text, int, int, text) to authenticated;

-- King: quitar los pases activos de una persona en una localidad.
create or replace function public.revoke_purchase_passes(p_user_id uuid, p_event_id uuid, p_tier_id text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if not public.has_event_access(p_event_id) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;
  update public.purchase_passes
     set revoked_at = now()
   where user_id = p_user_id and event_id = p_event_id and tier_id = p_tier_id
     and revoked_at is null and expires_at > now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.revoke_purchase_passes(uuid, uuid, text) from public, anon;
grant execute on function public.revoke_purchase_passes(uuid, uuid, text) to authenticated;

-- Aforo: con pase, esa persona no se frena por agotado ni por aforo.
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

  -- Pase de compra de King para esta persona (las filas anteriores de esta
  -- misma compra ya cuentan como usadas).
  if public.pass_seats_left(new.event_id, new.ticket_tier, new.user_id) >= coalesce(new.quantity, 1) then
    return new;
  end if;

  -- Marcada como AGOTADA a mano desde King.
  if public.tier_sold_out(new.event_id, new.ticket_tier) then
    raise exception 'TIER_SOLD_OUT' using errcode = 'P0001';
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

-- Límite de 3 por persona: sin límite para Palcos ni para quien tiene pase.
create or replace function public.prevent_duplicate_ticket_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_total integer;
begin
  if auth.uid() is null or coalesce(public.has_event_access(new.event_id), false) then
    return new;
  end if;

  if new.group_batch_id is not null and exists (
    select 1 from public.purchased_tickets p where p.group_batch_id = new.group_batch_id
  ) then
    return new;
  end if;

  if coalesce((public.tier_json(new.event_id, new.ticket_tier)->>'isGroupTier')::boolean, false) then
    return new;
  end if;

  if public.pass_seats_left(new.event_id, new.ticket_tier, new.user_id) > 0 then
    return new;
  end if;

  select coalesce(sum(coalesce(t.quantity, 1)), 0) into existing_total
    from public.purchased_tickets t
   where (t.user_id = new.user_id or lower(t.buyer_email) = lower(new.buyer_email))
     and t.event_id is not distinct from new.event_id
     and not coalesce((public.tier_json(t.event_id, t.ticket_tier)->>'isGroupTier')::boolean, false)
     and (
       t.status in ('valid', 'used')
       or (t.status = 'pending_verification' and t.bank_account_id is not null)
     );

  if existing_total >= 3 then
    raise exception 'Ya tienes el máximo de 3 entradas para este evento.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- Disponibilidad que ve la web: con pase, esa persona ve sus cupos.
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
  v_manual boolean := public.tier_sold_out(p_event_id, p_tier);
  v_pos int;
  v_pass int := 0;
  v_available int;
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
    v_pass := public.pass_seats_left(p_event_id, p_tier, v_uid);
  end if;

  v_available := case
    when v_manual then 0
    when v_cap > 0 then greatest(0, v_cap - v_sold - v_held)
    else null
  end;
  if v_pass > 0 and v_available is not null then
    v_available := greatest(v_available, v_pass);
  end if;

  return jsonb_build_object(
    'capacity', v_cap,
    'sold', v_sold,
    'held', v_held,
    'available', v_available,
    'soldOut', v_manual and v_pass = 0,
    'pass', v_pass,
    'waitlistStatus', case when w.status = 'offered' and w.hold_until <= now() then null else w.status end,
    'waitlistPosition', v_pos,
    'holdUntil', case when w.status = 'offered' then w.hold_until end,
    'waitlistSeats', w.seats
  );
end;
$$;
