-- =========================================================================
-- SEGURIDAD DE PRECIOS
--
-- Antes: la web mandaba el precio, el estado y el tipo de cada compra, y la
-- base de datos solo revisaba que la compra fuera del mismo usuario. Alguien
-- con conocimientos técnicos podía registrar una entrada VIP de $1 (y pagarla
-- con tarjeta a ese precio), o una entrada ya "aprobada" o como "cortesía".
--
-- Ahora, para compras hechas desde la web (no desde King):
--   1) Nunca pueden nacer como cortesía, ni como aprobadas — salvo cuando el
--      Saldo 403 cubre el total (lo mismo que hace la web).
--   2) No se pueden "colgar" filas a un grupo (Palco / tú + acompañantes)
--      creado antes: solo en la misma compra.
--   3) El servidor recalcula el precio mínimo con el precio de la
--      localidad configurado en King, la cantidad de personas, y el
--      descuento REAL del código (10% Arconte, 5% Referido, verificado).
--      Si lo pagado (total + Saldo 403) no alcanza, la compra se rechaza.
--      (Pagar de más nunca se bloquea: incluye el recargo de tarjeta.)
--   4) Máximo 3 personas en compras normales; un Palco no puede tener más
--      personas que las de su paquete.
--
-- King (admin / admin de ciudad) y los procesos del servidor NO se limitan.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo. Requiere migration-ventas-v3.sql
-- (usa tier_json / tier_price).
-- =========================================================================

-- 1) + 2) Por cada fila, antes de guardarse
create or replace function public.guard_ticket_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.has_event_access(new.event_id) then
    return new;
  end if;

  if new.user_id is distinct from auth.uid() then
    raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
  end if;

  -- La fecha la pone el servidor (sirve también para saber qué filas son
  -- de esta misma compra).
  new.purchase_date := now();
  new.is_admin_courtesy := false;
  new.courtesy_note := null;

  if new.status not in ('pending_verification', 'valid') then
    raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
  end if;

  -- Grupo: solo se puede armar en esta misma compra.
  if new.group_batch_id is not null and exists (
    select 1 from public.purchased_tickets p
     where p.group_batch_id = new.group_batch_id
       and (p.purchase_date <> now() or p.user_id <> new.user_id)
  ) then
    raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
  end if;

  -- Aprobada al nacer: solo si el Saldo 403 cubre el total…
  if new.status = 'valid' then
    if coalesce(new.is_group_primary, true) = false and new.group_batch_id is not null then
      -- …o si es un acompañante de un titular que nació aprobado en esta
      -- misma compra.
      if not exists (
        select 1 from public.purchased_tickets p
         where p.group_batch_id = new.group_batch_id
           and p.is_group_primary = true
           and p.status = 'valid'
           and p.purchase_date = now()
           and p.user_id = new.user_id
      ) then
        raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
      end if;
    elsif not (
      coalesce(new.total_price, 0) > 0
      and coalesce(new.saldo_403_applied, 0) + 0.01 >= new.total_price
    ) then
      raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_ticket_insert() from public, anon, authenticated;

drop trigger if exists trg_guard_ticket_insert on public.purchased_tickets;
create trigger trg_guard_ticket_insert
  before insert on public.purchased_tickets
  for each row
  execute function public.guard_ticket_insert();

-- 3) + 4) Al terminar la compra completa (todas sus filas juntas)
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
  v_disc numeric;
  v_code jsonb;
begin
  for g in
    select
      coalesce(n.group_batch_id, n.id) as gkey,
      (array_agg(n.event_id order by n.is_group_primary desc nulls last))[1] as event_id,
      (array_agg(n.ticket_tier order by n.is_group_primary desc nulls last))[1] as tier,
      (array_agg(n.user_id order by n.is_group_primary desc nulls last))[1] as user_id,
      (array_agg(n.promoter_code_used order by n.is_group_primary desc nulls last))[1] as promoter_code,
      (array_agg(n.referral_code_used order by n.is_group_primary desc nulls last))[1] as referral_code,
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

    if v_is_group_tier then
      if v_group_size > 0 and g.rows_n > v_group_size then
        raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
      end if;
      v_gross := v_price;                      -- precio del paquete
    else
      if g.rows_n > 3 or g.qty > 3 then
        raise exception 'INVALID_PURCHASE' using errcode = 'P0001';
      end if;
      v_gross := v_price * greatest(g.rows_n, g.qty);
    end if;

    -- Descuento solo si el código es real (misma validación que la web).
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

-- =========================================================================
-- ROLLBACK
--
-- drop trigger if exists trg_validate_ticket_prices on public.purchased_tickets;
-- drop trigger if exists trg_guard_ticket_insert on public.purchased_tickets;
-- drop function if exists public.validate_ticket_prices();
-- drop function if exists public.guard_ticket_insert();
-- =========================================================================
