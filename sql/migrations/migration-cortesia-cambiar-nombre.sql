-- =========================================================================
-- Cortesías: el invitado puede poner SU nombre o el de un acompañante.
--
-- Antes, el pase de una cortesía salía siempre con el nombre del perfil
-- del invitado y rename_companion_ticket() solo dejaba cambiar entradas de
-- acompañantes de una compra de varias personas. Ahora también deja
-- cambiar el nombre de una entrada de cortesía (is_admin_courtesy = true,
-- o gratis: total_price = 0), con las mismas reglas de siempre:
--   * UNA sola vez por entrada.
--   * Hasta 48 horas antes del evento.
--   * Solo si la entrada no se ha usado en la puerta.
--
-- El nombre nuevo queda en group_holder_name, que es el que ya muestra el
-- pase (holderName = groupHolderName || buyerName). El QR no cambia.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- (proyecto de 403-sa; es el mismo backend que usa King)
-- =========================================================================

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
  v_is_courtesy boolean;
begin
  if v_uid is null then
    raise exception 'Inicia sesión.';
  end if;

  select * into t from public.purchased_tickets where id = p_ticket_id for update;
  if t.id is null or t.user_id <> v_uid then
    raise exception 'Entrada no encontrada.';
  end if;

  v_is_courtesy := coalesce(t.is_admin_courtesy, false) or coalesce(t.total_price, 0) = 0;

  -- Acompañante de un grupo (como siempre) o entrada de cortesía.
  if not v_is_courtesy
     and (coalesce(t.is_group_primary, false) or t.group_holder_name is null) then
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

  -- En una cortesía sin grupo, el nombre actual es el del perfil.
  v_old := coalesce(t.group_holder_name, t.buyer_name);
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
-- ROLLBACK: volver a correr el bloque rename_companion_ticket de
-- migration-ventas-v3.sql (líneas "create or replace function
-- public.rename_companion_ticket" hasta su grant).
-- =========================================================================
