-- =========================================================================
-- CORTESÍAS DE ARCONTE SEGÚN SUS VENTAS
--
--   0 entradas vendidas  -> 0 cortesías
--   1 entrada vendida    -> 1 cortesía
--   2 entradas vendidas  -> 2 cortesías
--   3 o 4 vendidas       -> 3 cortesías
--   5 o más vendidas     -> 4 cortesías
--   + las cortesías extra que el admin regale desde King (bonus).
--
-- Se cuentan ENTRADAS (personas): una compra de 3 personas o un Palco de
-- 8 con su código suman 3 u 8, no 1.
--
-- Antes: cada Arconte arrancaba con 4 cortesías sin vender nada (o 1 +
-- 1 por venta). Este archivo:
--   1) Crea la regla (promoter_courtesy_cap).
--   2) La usa al aprobarse una compra con su código y al borrarla.
--   3) Arcontes nuevos arrancan en 0 (lo que se ponga al crearlos queda
--      como cortesías extra).
--   4) Recalcula YA a los Arcontes existentes.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 1) La regla
create or replace function public.promoter_courtesy_cap(p_sales int)
returns int
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce(p_sales, 0) >= 5 then 4
    when coalesce(p_sales, 0) >= 3 then 3
    else greatest(0, coalesce(p_sales, 0))
  end;
$$;

-- Entradas (personas) de una compra: en grupos, una fila por persona.
create or replace function public.purchase_units(p_ticket public.purchased_tickets)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_ticket.group_batch_id is not null then greatest(1, (
      select count(*)::int from public.purchased_tickets x
       where x.group_batch_id = p_ticket.group_batch_id
         and x.status <> 'rejected'
    ))
    else greatest(1, coalesce(p_ticket.quantity, 1))
  end;
$$;

revoke all on function public.purchase_units(public.purchased_tickets) from public, anon, authenticated;

-- 2a) Al aprobarse una compra con código de Arconte
create or replace function public.credit_promoter_on_payment_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_promoter_id uuid;
  v_sales_count int;
  v_earned numeric;
  v_new_sales_count int;
  v_rate numeric;
  v_raffle_tickets int;
  v_raffle_bonus int;
  v_courtesy_bonus int;
  v_commission numeric;
  v_max_courtesies int;
begin
  if new.status = 'valid'
     and (old.status is distinct from 'valid')
     and new.promoter_code_used is not null
     and coalesce(new.promoter_credited, false) = false then

    select id,
           coalesce((promoter_data->>'total_sales_count')::int, 0),
           coalesce((promoter_data->>'total_earned')::numeric, 0),
           coalesce((promoter_data->>'raffle_tickets_bonus')::int, 0),
           coalesce((promoter_data->>'max_courtesies_bonus')::int, 0)
      into v_promoter_id, v_sales_count, v_earned, v_raffle_bonus, v_courtesy_bonus
      from public.profiles
      where role = 'promoter'
        and promoter_data->>'code' = new.promoter_code_used
      limit 1;

    if v_promoter_id is not null then
      v_new_sales_count := v_sales_count + public.purchase_units(new);

      v_rate := case
        when v_new_sales_count >= 12 then 0.15
        when v_new_sales_count >= 8  then 0.12
        else 0.10
      end;

      v_raffle_tickets := (case
        when v_new_sales_count >= 15 then 20
        when v_new_sales_count >= 12 then 12
        when v_new_sales_count >= 8  then 7
        when v_new_sales_count >= 5  then 3
        else 1
      end) + v_raffle_bonus;

      v_max_courtesies := public.promoter_courtesy_cap(v_new_sales_count) + v_courtesy_bonus;

      v_commission := new.total_price * v_rate;

      update public.profiles
        set promoter_data = promoter_data
          || jsonb_build_object(
               'total_sales_count', v_new_sales_count,
               'total_earned', v_earned + v_commission,
               'commission_rate', v_rate,
               'raffle_tickets', v_raffle_tickets,
               'max_courtesies', v_max_courtesies
             )
        where id = v_promoter_id;

      new.promoter_credited := true;
      new.promoter_commission_credited := v_commission;
    end if;
  end if;

  return new;
end;
$$;

-- 2b) Al borrar una compra que ya se le había sumado
create or replace function public.reverse_promoter_credit_on_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_promoter_id uuid;
  v_sales_count int;
  v_earned numeric;
  v_new_sales_count int;
  v_new_rate numeric;
  v_new_raffle_tickets int;
  v_raffle_bonus int;
  v_courtesy_bonus int;
  v_max_courtesies int;
begin
  if coalesce(old.promoter_credited, false) = true and old.promoter_code_used is not null then
    select id,
           coalesce((promoter_data->>'total_sales_count')::int, 0),
           coalesce((promoter_data->>'total_earned')::numeric, 0),
           coalesce((promoter_data->>'raffle_tickets_bonus')::int, 0),
           coalesce((promoter_data->>'max_courtesies_bonus')::int, 0)
      into v_promoter_id, v_sales_count, v_earned, v_raffle_bonus, v_courtesy_bonus
      from public.profiles
      where role = 'promoter'
        and promoter_data->>'code' = old.promoter_code_used
      limit 1;

    if v_promoter_id is not null then
      v_new_sales_count := greatest(0, v_sales_count - public.purchase_units(old));

      v_new_rate := case
        when v_new_sales_count >= 12 then 0.15
        when v_new_sales_count >= 8  then 0.12
        else 0.10
      end;

      v_new_raffle_tickets := (case
        when v_new_sales_count >= 15 then 20
        when v_new_sales_count >= 12 then 12
        when v_new_sales_count >= 8  then 7
        when v_new_sales_count >= 5  then 3
        else 1
      end) + v_raffle_bonus;

      v_max_courtesies := public.promoter_courtesy_cap(v_new_sales_count) + v_courtesy_bonus;

      update public.profiles
        set promoter_data = promoter_data
          || jsonb_build_object(
               'total_sales_count', v_new_sales_count,
               'total_earned', greatest(0, v_earned - coalesce(old.promoter_commission_credited, 0)),
               'commission_rate', v_new_rate,
               'raffle_tickets', v_new_raffle_tickets,
               'max_courtesies', v_max_courtesies
             )
        where id = v_promoter_id;
    end if;
  end if;

  return old;
end;
$$;

-- 3) Arconte nuevo (creado en King o convertido desde invitado): lo que
--    se haya puesto como "cortesías" queda como EXTRA; las demás se ganan
--    vendiendo.
create or replace function public.normalize_new_promoter_courtesies()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bonus int;
  v_sales int;
begin
  if new.role = 'promoter'
     and new.promoter_data is not null
     and (tg_op = 'INSERT' or old.role is distinct from 'promoter')
     and not (new.promoter_data ? 'max_courtesies_bonus') then
    v_bonus := greatest(0, coalesce((new.promoter_data->>'max_courtesies')::int, 0));
    v_sales := coalesce((new.promoter_data->>'total_sales_count')::int, 0);
    new.promoter_data := new.promoter_data || jsonb_build_object(
      'max_courtesies_bonus', v_bonus,
      'max_courtesies', public.promoter_courtesy_cap(v_sales) + v_bonus
    );
  end if;
  return new;
end;
$$;

revoke all on function public.normalize_new_promoter_courtesies() from public, anon, authenticated;

drop trigger if exists trg_normalize_new_promoter_courtesies on public.profiles;
create trigger trg_normalize_new_promoter_courtesies
  before insert or update of role on public.profiles
  for each row
  execute function public.normalize_new_promoter_courtesies();

-- 4) Recalcular YA a los Arcontes existentes (ventas reales + extra).
update public.profiles
   set promoter_data = promoter_data || jsonb_build_object(
         'max_courtesies_bonus', coalesce((promoter_data->>'max_courtesies_bonus')::int, 0),
         'max_courtesies',
           public.promoter_courtesy_cap(coalesce((promoter_data->>'total_sales_count')::int, 0))
           + coalesce((promoter_data->>'max_courtesies_bonus')::int, 0)
       )
 where role = 'promoter' and promoter_data is not null;

-- Para revisar:
-- select full_name, promoter_data->>'total_sales_count' ventas,
--        promoter_data->>'max_courtesies' cortesias, promoter_data->>'max_courtesies_bonus' extra
--   from public.profiles where role = 'promoter' order by full_name;
