-- =========================================================================
-- MEJORA DE ENTRADA: NO PARA ENTRADAS CON PROMOCIÓN (2×1, % o monto fijo)
--
-- Hueco: con un 2×1 de Vasallo ($7 por 2), mejorar UNA entrada a Nobleza
-- costaba solo la diferencia ($3) → Nobleza + Vasallo por $10 (sin promo
-- serían $17). Desde ahora, las entradas compradas con una promoción no
-- se pueden mejorar (ni la del titular ni la del acompañante).
-- Las mejoras ya aprobadas no se tocan.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- ¿La compra de esta entrada usó una promoción? En compras de varias
-- personas el código queda en la fila del titular.
create or replace function public.ticket_bought_with_promo(p_ticket_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.purchased_tickets t
      left join public.purchased_tickets p
        on t.group_batch_id is not null
       and p.group_batch_id = t.group_batch_id
       and p.is_group_primary = true
     where t.id = p_ticket_id
       and (
         (coalesce(t.promo_code_used, '') <> '' and coalesce(t.promo_discount, 0) > 0)
         or (coalesce(p.promo_code_used, '') <> '' and coalesce(p.promo_discount, 0) > 0)
       )
  );
$$;

revoke all on function public.ticket_bought_with_promo(uuid) from public, anon, authenticated;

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

  -- NUEVO: entradas compradas con promoción (2×1, descuento) no se mejoran.
  if public.ticket_bought_with_promo(t.id) then
    raise exception 'Las entradas compradas con promoción (2×1 o descuento) no se pueden mejorar.';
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

-- Mejoras PENDIENTES de entradas con promoción: se cancelan (las ya
-- aprobadas se quedan como están).
update public.ticket_upgrades u
   set status = 'cancelled'
 where u.status = 'pending'
   and public.ticket_bought_with_promo(u.ticket_id);
