-- =========================================================================
-- ARREGLO: compras de 2–3 personas y cortesías de varias entradas.
--
-- Había 3 reglas viejas en la base (de la primera versión del sitio) que
-- chocan con cómo funciona hoy (una fila POR PERSONA, cada una con su QR):
--
--   1) prevent_duplicate_ticket_purchase: al guardar la fila del
--      acompañante creía que "ya tenías una entrada" y pedía correo y
--      teléfono del acompañante (la web ya no los pide).
--      -> "Ya tienes una entrada. Para agregar una segunda..."
--   2) prevent_duplicate_purchase (anti doble clic): confundía las filas de
--      los acompañantes ($0) entre sí con una compra repetida.
--   3) purchased_tickets_companion_required: exigía correo y teléfono del
--      acompañante en filas de 2+ entradas -> bloqueaba las cortesías de
--      King de 2 o más entradas.
--
-- Ahora:
--   - King / el servidor (cortesías, aprobar, partir en QR individuales)
--     no pasa por estas reglas.
--   - Las filas de una misma compra (mismo group_batch_id) no se cuentan
--     entre sí.
--   - Límite: 3 entradas por persona por evento (igual que la web).
--   - Anti doble clic igual que antes para la compra en sí.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 1) Límite por persona
create or replace function public.prevent_duplicate_ticket_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_total integer;
begin
  -- King / procesos del servidor: sin esta regla.
  if auth.uid() is null or coalesce(public.has_event_access(new.event_id), false) then
    return new;
  end if;

  -- Fila de un acompañante dentro de la MISMA compra (ya se revisó la 1ª).
  if new.group_batch_id is not null and exists (
    select 1 from public.purchased_tickets p where p.group_batch_id = new.group_batch_id
  ) then
    return new;
  end if;

  select coalesce(sum(coalesce(quantity, 1)), 0) into existing_total
    from public.purchased_tickets
   where (user_id = new.user_id or lower(buyer_email) = lower(new.buyer_email))
     and event_id is not distinct from new.event_id
     and (
       status in ('valid', 'used')
       or (status = 'pending_verification' and bank_account_id is not null)
     );

  if existing_total >= 3 then
    raise exception 'Ya tienes el máximo de 3 entradas para este evento.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- 2) Anti doble clic
create or replace function public.prevent_duplicate_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or coalesce(public.has_event_access(new.event_id), false) then
    return new;
  end if;

  if new.group_batch_id is not null and exists (
    select 1 from public.purchased_tickets p where p.group_batch_id = new.group_batch_id
  ) then
    return new;
  end if;

  if exists (
    select 1 from public.purchased_tickets
    where buyer_email = new.buyer_email
      and ticket_tier = new.ticket_tier
      and quantity = new.quantity
      and total_price = new.total_price
      and purchase_date > now() - interval '2 minutes'
      and (
        status = 'valid'
        or (status = 'pending_verification' and bank_account_id is not null)
      )
  ) then
    raise exception 'DUPLICATE_PURCHASE_DETECTED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- 3) Datos del acompañante: basta su nombre; las cortesías de King no lo piden.
alter table public.purchased_tickets drop constraint if exists purchased_tickets_companion_required;
alter table public.purchased_tickets
  add constraint purchased_tickets_companion_required
  check (
    coalesce(quantity, 1) < 2
    or coalesce(is_admin_courtesy, false)
    or coalesce(trim(companion ->> 'fullName'), '') <> ''
  ) not valid;

notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK (vuelve a las reglas viejas — vuelve a bloquear compras de grupo)
-- alter table public.purchased_tickets drop constraint if exists purchased_tickets_companion_required;
-- alter table public.purchased_tickets add constraint purchased_tickets_companion_required check ((quantity < 2) OR ((companion IS NOT NULL) AND (COALESCE((companion ->> 'fullName'), '') <> '') AND (COALESCE((companion ->> 'email'), '') <> '') AND (COALESCE((companion ->> 'phone'), '') <> '') AND (COALESCE((companion ->> 'instagram'), '') <> '')));
-- (y re-crear las dos funciones anteriores con su código original)
-- =========================================================================
