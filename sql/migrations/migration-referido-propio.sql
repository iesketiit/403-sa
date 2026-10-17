-- Nadie puede usar SU PROPIO código de Referido (ni al comprar ni al
-- pedir acceso a otra ciudad), y si por algo pasara, no se le acredita
-- el 5% a sí mismo. Las compras que ya existen no se tocan.

-- 1) Validar código: el propio deja de ser válido (y avisa por qué).
create or replace function public.validate_access_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_promoter_id uuid;
  v_referral_id uuid;
  v_uses_count int;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'type', null);
  end if;

  select id into v_promoter_id
    from public.profiles
    where role = 'promoter' and promoter_data->>'code' = v_code
    limit 1;

  if v_promoter_id is not null then
    return jsonb_build_object('valid', true, 'type', 'promoter');
  end if;

  select id, coalesce((referral_data->>'uses_count')::int, 0)
    into v_referral_id, v_uses_count
    from public.profiles
    where referral_code = v_code
    limit 1;

  if v_referral_id is not null and v_referral_id = auth.uid() then
    return jsonb_build_object('valid', false, 'type', 'referral', 'reason', 'OWN_CODE');
  end if;

  if v_referral_id is not null and v_uses_count < 5 then
    return jsonb_build_object('valid', true, 'type', 'referral');
  end if;

  return jsonb_build_object('valid', false, 'type', null);
end;
$$;

-- 2) Al comprar: si el código de Referido es del mismo comprador, se rechaza.
create or replace function public.block_own_referral_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(trim(new.referral_code_used), '') <> '' and exists (
    select 1 from public.profiles
     where id = new.user_id and referral_code = upper(trim(new.referral_code_used))
  ) then
    raise exception 'OWN_REFERRAL_CODE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_block_own_referral_purchase on public.purchased_tickets;
create trigger trg_block_own_referral_purchase
  before insert on public.purchased_tickets
  for each row execute function public.block_own_referral_purchase();

-- 3) Al pedir acceso: el código de Referido no puede ser del mismo correo.
create or replace function public.block_own_referral_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(trim(new.referral_code_used), '') <> '' and exists (
    select 1 from public.profiles
     where lower(email) = lower(trim(new.email)) and referral_code = upper(trim(new.referral_code_used))
  ) then
    raise exception 'OWN_REFERRAL_CODE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_block_own_referral_request on public.access_requests;
create trigger trg_block_own_referral_request
  before insert on public.access_requests
  for each row execute function public.block_own_referral_request();

-- 4) Respaldo: nunca se acredita el 5% a uno mismo.
create or replace function public.credit_referral_on_payment_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_saldo numeric;
  v_uses int;
begin
  if new.status = 'valid'
     and (old.status is distinct from 'valid')
     and new.referral_code_used is not null
     and coalesce(new.referral_credited, false) = false then

    select id, coalesce((referral_data->>'saldo_403')::numeric, 0),
           coalesce((referral_data->>'uses_count')::int, 0)
      into v_owner_id, v_saldo, v_uses
      from public.profiles
      where referral_code = new.referral_code_used
      limit 1;

    -- Si para cuando se confirma el pago el código ya llegó a su tope
    -- (carrera con otra compra), no se acredita más, pero la compra del
    -- comprador sigue siendo válida igual (el descuento ya se lo llevó).
    -- Tampoco se acredita si el dueño del código es el mismo comprador.
    if v_owner_id is not null and v_uses < 5 and v_owner_id is distinct from new.user_id then
      update public.profiles
        set referral_data = referral_data || jsonb_build_object(
              'saldo_403', v_saldo + (new.total_price * 0.05),
              'uses_count', v_uses + 1
            )
        where id = v_owner_id;

      new.referral_credited := true;
    end if;
  end if;

  return new;
end;
$$;
