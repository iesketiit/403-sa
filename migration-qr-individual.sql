-- =========================================================================
-- QR INDIVIDUAL: cada persona con su propia entrada y su propio QR.
--
-- Antes, una compra para 2–3 personas (tú + acompañantes) o una cortesía de
-- varias entradas era UNA sola fila con quantity > 1 y UN solo QR: al
-- escanearlo en la puerta se "quemaba" para todos. Ahora esas compras se
-- guardan igual que el Palco: una fila por persona (mismo group_batch_id),
-- cada una con su QR y su nombre (group_holder_name). El cobro completo
-- sigue en la fila del titular (is_group_primary); las demás van en $0.
--
-- Este archivo:
--   1) Crea split_group_ticket(): parte una compra de varias personas en
--      entradas individuales (sin tocar el dinero ni la fila original).
--   2) La aplica sola a cualquier compra de varias personas que pase a
--      'valid' (cortesías de varias entradas, o compras hechas con la
--      versión anterior del sitio que se aprueben después).
--   3) Parte YA las compras de varias personas que ya existen.
--   4) Asegura que el plazo de compra no bloquee estas filas nuevas.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 4) (primero) Plazo de compra "en pausa" para quien ya compró y para las
--    filas de un mismo grupo — mismo contenido que
--    migration-deadline-pause-after-purchase.sql, repetido aquí por si
--    ese archivo todavía no se corrió.
create or replace function public.enforce_purchase_deadline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.access_requests;
begin
  if exists (
    select 1
      from public.purchased_tickets t
     where t.user_id = new.user_id
       and t.event_id is not distinct from new.event_id
       and (
         t.status in ('valid', 'used')
         or (t.status = 'pending_verification' and t.bank_account_id is not null)
       )
  ) then
    return new;
  end if;

  if new.group_batch_id is not null and exists (
    select 1 from public.purchased_tickets t where t.group_batch_id = new.group_batch_id
  ) then
    return new;
  end if;

  select ar.* into v_request
    from public.access_requests ar
    join public.profiles p on lower(p.email) = lower(ar.email)
    where p.id = new.user_id
      and ar.event_id is not distinct from new.event_id
      and ar.status = 'approved'
    order by ar.approved_at desc nulls last
    limit 1;

  if v_request.id is not null
     and v_request.purchase_deadline is not null
     and now() > v_request.purchase_deadline
     and v_request.deadline_override_by is null then
    raise exception 'PURCHASE_DEADLINE_PASSED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_purchase_deadline() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 1) Partir una compra de varias personas en entradas individuales.
-- -------------------------------------------------------------------------
create or replace function public.split_group_ticket(p_ticket_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.purchased_tickets;
  v_batch uuid;
  v_names text[];
  v_name text;
  v_new_id uuid;
  i int;
begin
  select * into t from public.purchased_tickets where id = p_ticket_id for update;

  -- Nada que partir: no existe, es de 1 persona, ya es parte de un grupo,
  -- o fue rechazada.
  if t.id is null or coalesce(t.quantity, 1) <= 1 or t.group_batch_id is not null
     or t.status = 'rejected' then
    return;
  end if;

  v_batch := gen_random_uuid();
  v_names := array[
    nullif(trim(coalesce(t.companion ->> 'fullName', '')), ''),
    nullif(trim(coalesce(t.companion2 ->> 'fullName', '')), '')
  ];

  -- La fila original pasa a ser la del titular (conserva su QR, su precio
  -- total, sus códigos de descuento y todo lo demás).
  update public.purchased_tickets
     set group_batch_id = v_batch,
         is_group_primary = true,
         group_holder_name = coalesce(group_holder_name, buyer_name),
         quantity = 1
   where id = t.id;

  for i in 1 .. (t.quantity - 1) loop
    v_name := coalesce(v_names[i], 'Acompañante ' || i || ' de ' || t.buyer_name);

    insert into public.purchased_tickets (
      user_id, buyer_name, buyer_email, ticket_tier, tier_name,
      quantity, unit_price, discount_applied, total_price, currency,
      qr_payload, status, event_id,
      group_batch_id, group_holder_name, is_group_primary,
      is_admin_courtesy, courtesy_note,
      transfer_bank, bank_account_id, saldo_403_applied
    ) values (
      t.user_id, t.buyer_name, t.buyer_email, t.ticket_tier, t.tier_name,
      1, 0, 0, 0, t.currency,
      'PENDING_SERVER_QR', 'pending_verification', t.event_id,
      v_batch, v_name, false,
      coalesce(t.is_admin_courtesy, false), t.courtesy_note,
      t.transfer_bank, t.bank_account_id, 0
    )
    returning id into v_new_id;

    -- Si la compra original ya estaba pagada, la entrada del acompañante
    -- queda válida también — y al pasar a 'valid' el trigger de siempre
    -- le genera su QR propio.
    if t.status in ('valid', 'used') then
      update public.purchased_tickets set status = 'valid' where id = v_new_id;
    end if;
  end loop;
end;
$$;

revoke all on function public.split_group_ticket(uuid) from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 2) Automático: cualquier compra de varias personas que pase a 'valid'
--    (ej. cortesía de 3 entradas, o una transferencia hecha con la
--    versión anterior del sitio) se parte sola en entradas individuales.
-- -------------------------------------------------------------------------
create or replace function public.split_group_ticket_on_valid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.split_group_ticket(new.id);
  return null;
end;
$$;

revoke all on function public.split_group_ticket_on_valid() from public, anon, authenticated;

drop trigger if exists trg_split_group_ticket_on_valid on public.purchased_tickets;
create trigger trg_split_group_ticket_on_valid
  after update of status on public.purchased_tickets
  for each row
  when (new.status = 'valid' and coalesce(new.quantity, 1) > 1 and new.group_batch_id is null)
  execute function public.split_group_ticket_on_valid();

-- -------------------------------------------------------------------------
-- 3) Partir YA las compras de varias personas que ya existen (válidas,
--    usadas o en revisión). Las rechazadas no se tocan.
-- -------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select id from public.purchased_tickets
     where coalesce(quantity, 1) > 1
       and group_batch_id is null
       and status in ('valid', 'used', 'pending_verification')
  loop
    perform public.split_group_ticket(r.id);
  end loop;
end;
$$;

-- Para revisar el resultado:
-- select buyer_name, group_holder_name, is_group_primary, status, total_price
--   from public.purchased_tickets where group_batch_id is not null order by group_batch_id, is_group_primary desc;

-- ROLLBACK (solo detiene el partido automático; las filas ya creadas quedan):
-- drop trigger if exists trg_split_group_ticket_on_valid on public.purchased_tickets;
-- drop function if exists public.split_group_ticket_on_valid();
-- drop function if exists public.split_group_ticket(uuid);
