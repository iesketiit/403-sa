-- =========================================================================
-- PALCOS: una persona puede comprar más de uno
--
-- La regla "máximo 3 entradas por persona" contaba las 8 entradas de un
-- Palco, así que quien ya tenía un Palco (o 3 entradas normales) no podía
-- comprar otro. Ahora:
--   * Comprar un Palco no tiene ese límite (lo limita solo el aforo).
--   * Las entradas de Palco no cuentan para el límite de 3 de las
--     entradas normales.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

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

  -- Palco: sin límite por persona (solo el aforo).
  if coalesce((public.tier_json(new.event_id, new.ticket_tier)->>'isGroupTier')::boolean, false) then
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
