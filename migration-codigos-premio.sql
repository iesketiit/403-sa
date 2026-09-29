-- =========================================================================
-- CÓDIGOS DE PREMIO (se crean en King -> "Códigos")
--
--   two_for_one : 2×1. Paga 1 y recibe 2 de la MISMA localidad (solo
--                 localidades por persona, nunca Palco). Con 3 entradas,
--                 paga 2.
--   fixed       : descuento fijo en dinero (ej. $2) sobre el total.
--   percent     : descuento en % sobre el total.
--   saldo       : suma Saldo 403 a la cuenta al canjearlo (ej. $5).
--
-- Límites por código: usos totales, usos por persona, desde / hasta,
-- ciudad y localidades. Un código de premio NO se combina con el código
-- de Arconte o de Referido en la misma compra. Ningún descuento deja la
-- compra en menos del 10% de su precio (el 2×1 sigue su propia regla).
--
-- Todo se valida en el servidor: el precio mínimo lo recalcula la base de
-- datos (reemplaza validate_ticket_prices de migration-seguridad-precios).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Requiere migration-seguridad-precios.sql. Es seguro volver a ejecutarlo.
-- =========================================================================

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and char_length(code) between 3 and 30),
  kind text not null check (kind in ('two_for_one', 'fixed', 'percent', 'saldo')),
  value numeric not null default 0 check (value >= 0),
  event_id uuid references public.events(id) on delete cascade,   -- null = todas las ciudades
  tier_ids text[] not null default '{}',                            -- vacío = todas las localidades
  max_uses int check (max_uses is null or max_uses > 0),            -- null = sin límite
  per_user_limit int not null default 1 check (per_user_limit > 0),
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean not null default true,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 90),
  check (kind = 'two_for_one' or value > 0)
);

create table if not exists public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.promo_codes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null,
  ticket_id uuid references public.purchased_tickets(id) on delete cascade, -- null = canje de Saldo 403
  kind text not null,
  amount numeric not null default 0,   -- descuento dado o saldo entregado
  created_at timestamptz not null default now()
);

create index if not exists promo_redemptions_code_idx on public.promo_redemptions (code_id);
create index if not exists promo_redemptions_user_idx on public.promo_redemptions (user_id, code_id);

alter table public.purchased_tickets
  add column if not exists promo_code_used text,
  add column if not exists promo_discount numeric not null default 0;

alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;

-- Admin: todo. Admin de ciudad: solo códigos de su ciudad.
drop policy if exists "promo_codes_team" on public.promo_codes;
create policy "promo_codes_team" on public.promo_codes
  for all using (public.is_admin() or (event_id is not null and public.has_event_access(event_id)))
  with check (public.is_admin() or (event_id is not null and public.has_event_access(event_id)));

drop policy if exists "promo_redemptions_select" on public.promo_redemptions;
create policy "promo_redemptions_select" on public.promo_redemptions
  for select using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.promo_codes c
                where c.id = code_id and c.event_id is not null and public.has_event_access(c.event_id))
  );
-- Sin escritura directa: los usos los registra el servidor.

-- -------------------------------------------------------------------------
-- Usos que cuentan: canjes de saldo + compras aprobadas/usadas o
-- transferencias en revisión. Rechazadas, vencidas e intentos de tarjeta
-- sin pagar NO gastan el código.
-- -------------------------------------------------------------------------
create or replace function public.promo_uses(p_code_id uuid, p_user uuid default null)
returns int
language sql
security definer
set search_path = public
stable
as $$
  select count(*)::int
    from public.promo_redemptions r
    left join public.purchased_tickets t on t.id = r.ticket_id
   where r.code_id = p_code_id
     and (p_user is null or r.user_id = p_user)
     and (
       r.ticket_id is null
       or t.status in ('valid', 'used')
       or (t.status = 'pending_verification' and t.bank_account_id is not null)
     );
$$;

revoke all on function public.promo_uses(uuid, uuid) from public, anon;
grant execute on function public.promo_uses(uuid, uuid) to authenticated;

-- Motivo por el que un código no sirve (null = sirve).
create or replace function public.promo_block_reason(
  c public.promo_codes, p_user uuid, p_event uuid, p_tier text
)
returns text
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_tier jsonb;
begin
  if not c.active then return 'PROMO_INACTIVE'; end if;
  if c.starts_at is not null and now() < c.starts_at then return 'PROMO_NOT_STARTED'; end if;
  if c.expires_at is not null and now() > c.expires_at then return 'PROMO_EXPIRED'; end if;

  if c.kind <> 'saldo' then
    if c.event_id is not null and c.event_id is distinct from p_event then return 'PROMO_WRONG_CITY'; end if;
    if cardinality(c.tier_ids) > 0 and not (p_tier = any (c.tier_ids)) then return 'PROMO_WRONG_TIER'; end if;
    if c.kind = 'two_for_one' then
      v_tier := public.tier_json(p_event, p_tier);
      if coalesce((v_tier->>'isGroupTier')::boolean, false) then return 'PROMO_WRONG_TIER'; end if;
    end if;
  end if;

  if c.max_uses is not null and public.promo_uses(c.id) >= c.max_uses then return 'PROMO_SOLD_OUT'; end if;
  if p_user is not null and public.promo_uses(c.id, p_user) >= c.per_user_limit then return 'PROMO_ALREADY_USED'; end if;
  return null;
end;
$$;

revoke all on function public.promo_block_reason(public.promo_codes, uuid, uuid, text) from public, anon, authenticated;

-- Para la web: ¿sirve este código aquí? (no descuenta nada todavía)
create or replace function public.check_promo_code(p_code text, p_event_id uuid default null, p_tier text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  c public.promo_codes;
  v_reason text;
begin
  if auth.uid() is null then
    return jsonb_build_object('valid', false, 'reason', 'NOT_AUTHENTICATED');
  end if;

  select * into c from public.promo_codes where code = upper(trim(coalesce(p_code, '')));
  if c.id is null then
    return jsonb_build_object('valid', false, 'reason', 'PROMO_NOT_FOUND');
  end if;

  v_reason := public.promo_block_reason(c, auth.uid(), p_event_id, p_tier);

  return jsonb_build_object(
    'valid', v_reason is null,
    'reason', v_reason,
    'code', c.code,
    'kind', c.kind,
    'value', c.value,
    'tierIds', to_jsonb(c.tier_ids),
    'expiresAt', c.expires_at
  );
end;
$$;

revoke all on function public.check_promo_code(text, uuid, text) from public, anon;
grant execute on function public.check_promo_code(text, uuid, text) to authenticated;

-- Canjear un código de Saldo 403: suma el saldo a la cuenta.
create or replace function public.redeem_promo_saldo(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.promo_codes;
  v_reason text;
  v_saldo numeric;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;

  -- Bloquea el código mientras se canjea (evita pasarse del tope de usos).
  select * into c from public.promo_codes where code = upper(trim(coalesce(p_code, ''))) for update;
  if c.id is null then raise exception 'PROMO_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.kind <> 'saldo' then raise exception 'PROMO_NOT_SALDO' using errcode = 'P0001'; end if;

  v_reason := public.promo_block_reason(c, auth.uid(), null, null);
  if v_reason is not null then raise exception '%', v_reason using errcode = 'P0001'; end if;

  select coalesce((referral_data->>'saldo_403')::numeric, 0) into v_saldo
    from public.profiles where id = auth.uid() for update;

  update public.profiles
     set referral_data = coalesce(referral_data, '{}'::jsonb)
                         || jsonb_build_object('saldo_403', coalesce(v_saldo, 0) + c.value)
   where id = auth.uid();

  insert into public.promo_redemptions (code_id, user_id, kind, amount)
  values (c.id, auth.uid(), 'saldo', c.value);

  return jsonb_build_object('added', c.value, 'saldo', coalesce(v_saldo, 0) + c.value);
end;
$$;

revoke all on function public.redeem_promo_saldo(text) from public, anon;
grant execute on function public.redeem_promo_saldo(text) to authenticated;

-- -------------------------------------------------------------------------
-- Precio mínimo por compra — misma lógica de migration-seguridad-precios
-- más los códigos de premio.
-- -------------------------------------------------------------------------
create or replace function public.validate_ticket_prices()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  g record;
  v_tier jsonb;
  v_is_group_tier boolean;
  v_group_size int;
  v_price numeric;
  v_gross numeric;
  v_min numeric;
  v_disc numeric;
  v_code jsonb;
  v_persons int;
  c public.promo_codes;
  v_reason text;
begin
  for g in
    select
      coalesce(n.group_batch_id, n.id) as gkey,
      (array_agg(n.id order by n.is_group_primary desc nulls last))[1] as primary_id,
      (array_agg(n.event_id order by n.is_group_primary desc nulls last))[1] as event_id,
      (array_agg(n.ticket_tier order by n.is_group_primary desc nulls last))[1] as tier,
      (array_agg(n.user_id order by n.is_group_primary desc nulls last))[1] as user_id,
      (array_agg(n.promoter_code_used order by n.is_group_primary desc nulls last))[1] as promoter_code,
      (array_agg(n.referral_code_used order by n.is_group_primary desc nulls last))[1] as referral_code,
      (array_agg(n.promo_code_used order by n.is_group_primary desc nulls last))[1] as promo_code,
      bool_or(n.group_batch_id is not null) as is_group,
      count(*) as rows_n,
      max(coalesce(n.quantity, 1)) as qty,
      sum(coalesce(n.total_price, 0) + coalesce(n.saldo_403_applied, 0)) as paid
    from new_rows n
    group by coalesce(n.group_batch_id, n.id)
  loop
    -- King / procesos del servidor: sin límite.
    if auth.uid() is null or public.has_event_access(g.event_id) then
      continue;
    end if;

    v_tier := public.tier_json(g.event_id, g.tier);
    if v_tier is null then
      raise exception 'INVALID_TIER' using errcode = 'P0001';
    end if;

    v_is_group_tier := coalesce((v_tier->>'isGroupTier')::boolean, false);
    v_group_size := coalesce(nullif(v_tier->>'groupSize', '')::int, 0);
    v_price := public.tier_price(g.event_id, g.tier);
    v_persons := greatest(g.rows_n, g.qty);

    if v_is_group_tier then
      if v_group_size > 0 and g.rows_n > v_group_size then
        raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
      end if;
      v_gross := v_price;                      -- precio del paquete
    else
      if g.rows_n > 3 or g.qty > 3 then
        raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
      end if;
      v_gross := v_price * v_persons;
    end if;

    if coalesce(g.promo_code, '') <> '' then
      -- Código de premio: no se combina con Arconte / Referido.
      if coalesce(g.promoter_code, '') <> '' or coalesce(g.referral_code, '') <> '' then
        raise exception 'PROMO_NOT_COMBINABLE' using errcode = 'P0001';
      end if;

      select * into c from public.promo_codes where code = upper(trim(g.promo_code)) for update;
      if c.id is null or c.kind = 'saldo' then
        raise exception 'PROMO_NOT_FOUND' using errcode = 'P0001';
      end if;

      v_reason := public.promo_block_reason(c, g.user_id, g.event_id, g.tier);
      if v_reason is not null then
        raise exception '%', v_reason using errcode = 'P0001';
      end if;

      if c.kind = 'two_for_one' then
        if v_persons < 2 then
          raise exception 'PROMO_NEEDS_TWO' using errcode = 'P0001';
        end if;
        v_min := v_price * (v_persons - 1);
      elsif c.kind = 'fixed' then
        v_min := v_gross - least(c.value, v_gross * 0.9);
      else -- percent
        v_min := v_gross * (1 - least(c.value, 90) / 100.0);
      end if;

      if g.paid + 0.02 < round(v_min, 2) then
        raise exception 'PRICE_MISMATCH' using errcode = 'P0001';
      end if;

      insert into public.promo_redemptions (code_id, user_id, event_id, ticket_id, kind, amount)
      values (c.id, g.user_id, g.event_id, g.primary_id, c.kind, round(v_gross - v_min, 2));

      update public.purchased_tickets
         set promo_discount = round(v_gross - v_min, 2)
       where id = g.primary_id;
      continue;
    end if;

    -- Descuento de Arconte / Referido solo si el código es real.
    v_disc := 0;
    if coalesce(g.promoter_code, '') <> '' then
      v_code := public.validate_access_code(g.promoter_code);
      if (v_code->>'valid')::boolean and v_code->>'type' = 'promoter' then
        v_disc := 0.10;
      end if;
    elsif coalesce(g.referral_code, '') <> '' then
      v_code := public.validate_access_code(g.referral_code);
      if (v_code->>'valid')::boolean and v_code->>'type' = 'referral' then
        v_disc := 0.05;
      end if;
    end if;

    if g.paid + 0.02 < round(v_gross * (1 - v_disc), 2) then
      raise exception 'PRICE_MISMATCH' using errcode = 'P0001';
    end if;
  end loop;

  return null;
end;
$$;

revoke all on function public.validate_ticket_prices() from public, anon, authenticated;

drop trigger if exists trg_validate_ticket_prices on public.purchased_tickets;
create trigger trg_validate_ticket_prices
  after insert on public.purchased_tickets
  referencing new table as new_rows
  for each statement
  execute function public.validate_ticket_prices();

-- Para que la web y King vean las tablas nuevas de inmediato.
notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK
--
-- (vuelve a ejecutar migration-seguridad-precios.sql para restaurar
--  validate_ticket_prices sin códigos de premio)
-- drop function if exists public.redeem_promo_saldo(text);
-- drop function if exists public.check_promo_code(text, uuid, text);
-- drop function if exists public.promo_block_reason(public.promo_codes, uuid, uuid, text);
-- drop function if exists public.promo_uses(uuid, uuid);
-- drop table if exists public.promo_redemptions;
-- drop table if exists public.promo_codes;
-- alter table public.purchased_tickets drop column if exists promo_code_used, drop column if exists promo_discount;
-- =========================================================================
