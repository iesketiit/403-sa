-- =========================================================================
-- NOMBRES DE PALCO / GRUPO Y CAMBIO DE NOMBRE: abiertos HASTA EL EVENTO
--
-- Antes: los nombres del Palco / grupo cerraban 3 días antes y el cambio
-- de nombre de cualquier entrada 48 h antes. Ahora los dos quedan abiertos
-- hasta la hora de inicio del evento (y nunca en una entrada ya usada).
-- Sigue igual:
--   · Llenar una persona "sin llenar" del grupo es libre.
--   · Cambiar un nombre ya puesto: 1 vez por entrada.
--   · Personas bloqueadas (nombre o Instagram): el trigger
--     trg_purchased_tickets_block_check rechaza el cambio.
-- Mismas funciones de migration-cambiar-nombre-todas.sql y
-- migration-palco-titular-nombre.sql, solo cambia el plazo.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo. No borra datos.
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
begin
  if v_uid is null then
    raise exception 'Inicia sesión.';
  end if;

  select * into t from public.purchased_tickets where id = p_ticket_id for update;
  if t.id is null or t.user_id <> v_uid then
    raise exception 'Entrada no encontrada.';
  end if;

  if t.status not in ('valid', 'pending_verification') or t.checked_in_at is not null then
    raise exception 'Esta entrada ya no se puede cambiar.';
  end if;
  if t.holder_name_changes >= 1 then
    raise exception 'Ya usaste tu cambio de nombre para esta entrada.';
  end if;

  select target_date into v_event_date from public.events where id = t.event_id;
  if v_event_date is not null and now() > v_event_date then
    raise exception 'Los cambios de nombre cerraron: el evento ya empezó.';
  end if;

  if length(v_name) < 5 or length(v_name) > 80 or array_length(string_to_array(v_name, ' '), 1) < 2 then
    raise exception 'Escribe nombre y apellido completos.';
  end if;

  -- Si nunca se cambió, el nombre actual es el del comprador.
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

create or replace function public.update_group_guest(
  p_ticket_id uuid,
  p_full_name text,
  p_instagram text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t public.purchased_tickets;
  v_event_date timestamptz;
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_ig text := lower(trim(coalesce(p_instagram, '')));
  v_old text;
  v_placeholder boolean;
  v_name_changed boolean;
  v_is_primary boolean;
begin
  if v_uid is null then
    raise exception 'Inicia sesión.';
  end if;

  select * into t from public.purchased_tickets where id = p_ticket_id for update;
  if t.id is null or t.user_id <> v_uid then
    raise exception 'Entrada no encontrada.';
  end if;
  if t.group_batch_id is null then
    raise exception 'Solo se pueden llenar los datos de las entradas de tu grupo.';
  end if;
  v_is_primary := coalesce(t.is_group_primary, false);
  if t.status not in ('valid', 'pending_verification') or t.checked_in_at is not null then
    raise exception 'Esta entrada ya no se puede cambiar.';
  end if;

  select target_date into v_event_date from public.events where id = t.event_id;
  if v_event_date is not null and now() > v_event_date then
    raise exception 'Los nombres se pueden llenar hasta que empiece el evento.';
  end if;

  if length(v_name) < 5 or length(v_name) > 80 or array_length(string_to_array(v_name, ' '), 1) < 2 then
    raise exception 'Escribe nombre y apellido completos.';
  end if;

  -- Instagram: acepta "@usuario", "usuario" o el enlace del perfil.
  v_ig := regexp_replace(v_ig, '^(https?://)?(www\.)?instagram\.com/', '');
  v_ig := regexp_replace(v_ig, '[/?#].*$', '');
  v_ig := ltrim(v_ig, '@');
  if v_ig = '' then
    v_ig := null;
  elsif v_ig !~ '^[a-z0-9._]{1,30}$' then
    raise exception 'Ese Instagram no es válido. Escríbelo como @usuario.';
  end if;

  if v_is_primary then
    -- Titular: hoy sale el nombre del comprador; cambiarlo gasta su 1 cambio.
    v_old := coalesce(nullif(t.group_holder_name, ''), t.buyer_name, '');
    v_placeholder := false;
  else
    v_old := coalesce(t.group_holder_name, '');
    v_placeholder := t.holder_name_previous is null
      and coalesce(t.holder_name_changes, 0) = 0
      and (v_old = '' or v_old ~ '^Acompañante [0-9]+ de ');
  end if;
  v_name_changed := lower(v_old) <> lower(v_name);

  if v_name_changed and not v_placeholder and coalesce(t.holder_name_changes, 0) >= 1 then
    raise exception 'Ya usaste tu cambio de nombre para esta entrada.';
  end if;

  if v_is_primary then
    -- Solo el nombre del QR. companion / companion2 de esta fila guardan a
    -- los acompañantes, así que no se tocan.
    if v_name_changed then
      update public.purchased_tickets
         set group_holder_name = v_name,
             holder_name_previous = v_old,
             holder_name_changes = coalesce(holder_name_changes, 0) + 1,
             holder_name_changed_at = now()
       where id = t.id;
    end if;
    select * into t from public.purchased_tickets where id = p_ticket_id;
    return jsonb_build_object(
      'name', coalesce(nullif(t.group_holder_name, ''), t.buyer_name),
      'instagram', '',
      'holderNameChanges', coalesce(t.holder_name_changes, 0)
    );
  end if;

  update public.purchased_tickets
     set group_holder_name = v_name,
         holder_name_previous = case when v_name_changed and not v_placeholder then v_old else holder_name_previous end,
         holder_name_changes = case when v_name_changed and not v_placeholder then holder_name_changes + 1 else holder_name_changes end,
         holder_name_changed_at = case when v_name_changed then now() else holder_name_changed_at end,
         companion = jsonb_build_object('fullName', v_name, 'instagram', coalesce('@' || v_ig, ''))
   where id = t.id;

  -- Compras "tú + acompañantes": los datos también viven en la fila del
  -- titular (King los muestra ahí).
  update public.purchased_tickets
     set companion = case
           when companion is not null and lower(companion->>'fullName') = lower(v_old)
             then jsonb_build_object('fullName', v_name, 'instagram', coalesce('@' || v_ig, companion->>'instagram', ''))
           else companion end,
         companion2 = case
           when companion2 is not null and lower(companion2->>'fullName') = lower(v_old)
             then jsonb_build_object('fullName', v_name, 'instagram', coalesce('@' || v_ig, companion2->>'instagram', ''))
           else companion2 end
   where group_batch_id = t.group_batch_id and is_group_primary = true;

  select * into t from public.purchased_tickets where id = p_ticket_id;
  return jsonb_build_object(
    'name', t.group_holder_name,
    'instagram', coalesce(t.companion->>'instagram', ''),
    'holderNameChanges', t.holder_name_changes
  );
end;
$$;

revoke all on function public.update_group_guest(uuid, text, text) from public, anon;
grant execute on function public.update_group_guest(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
