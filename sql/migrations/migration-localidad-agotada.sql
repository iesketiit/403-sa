-- =========================================================================
-- LOCALIDAD AGOTADA (SOLD OUT) A MANO DESDE KING
--
-- En King -> Eventos -> Localidades, cada localidad tiene la casilla
-- "Agotada". Se guarda en events.ticket_tiers (soldOut: true).
-- Con la casilla marcada:
--   - La web la muestra como AGOTADO y no deja comprarla.
--   - La base de datos rechaza cualquier compra de esa localidad desde la
--     web (aunque alguien tenga la página vieja abierta).
--   - King sí puede seguir dando cortesías en esa localidad.
-- Al desmarcarla, se vuelve a vender normal (respetando el aforo).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

create or replace function public.tier_sold_out(p_event_id uuid, p_tier text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((public.tier_json(p_event_id, p_tier) ->> 'soldOut')::boolean, false);
$$;

revoke all on function public.tier_sold_out(uuid, text) from public;
grant execute on function public.tier_sold_out(uuid, text) to anon, authenticated;

create or replace function public.tier_availability(p_event_id uuid, p_tier text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cap int := public.tier_capacity(p_event_id, p_tier);
  v_sold int := public.tier_sold_quantity_for(p_event_id, p_tier, v_uid);
  v_held int := public.tier_held_seats(p_event_id, p_tier, v_uid);
  w public.tier_waitlist;
  v_manual boolean := public.tier_sold_out(p_event_id, p_tier);
  v_pos int;
begin
  if v_uid is not null then
    select * into w from public.tier_waitlist
     where event_id = p_event_id and tier_id = p_tier and user_id = v_uid
       and status in ('waiting', 'offered')
     limit 1;
    if w.id is not null and w.status = 'waiting' then
      select count(*) + 1 into v_pos from public.tier_waitlist
       where event_id = p_event_id and tier_id = p_tier and status = 'waiting' and created_at < w.created_at;
    end if;
  end if;

  return jsonb_build_object(
    'capacity', v_cap,
    'sold', v_sold,
    'held', v_held,
    'available', case
                   when v_manual then 0
                   when v_cap > 0 then greatest(0, v_cap - v_sold - v_held)
                   else null
                 end,
    'soldOut', v_manual,
    'waitlistStatus', case when w.status = 'offered' and w.hold_until <= now() then null else w.status end,
    'waitlistPosition', v_pos,
    'holdUntil', case when w.status = 'offered' then w.hold_until end,
    'waitlistSeats', w.seats
  );
end;
$$;

revoke all on function public.tier_availability(uuid, text) from public;
grant execute on function public.tier_availability(uuid, text) to anon, authenticated;

create or replace function public.enforce_tier_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cap int;
  v_used int;
begin
  -- King (admin / admin de ciudad) y procesos del servidor no se limitan:
  -- una cortesía puede pasarse del aforo si el admin lo decide.
  if auth.uid() is null or public.has_event_access(new.event_id) then
    return new;
  end if;
  if new.event_id is null or new.ticket_tier is null or new.status = 'rejected' then
    return new;
  end if;

  -- Marcada como AGOTADA a mano desde King.
  if public.tier_sold_out(new.event_id, new.ticket_tier) then
    raise exception 'TIER_SOLD_OUT' using errcode = 'P0001';
  end if;

  v_cap := public.tier_capacity(new.event_id, new.ticket_tier);
  if v_cap <= 0 then
    return new;
  end if;

  -- Las filas anteriores de esta misma compra (grupo) ya se ven aquí.
  v_used := public.tier_sold_quantity_for(new.event_id, new.ticket_tier, new.user_id)
          + public.tier_held_seats(new.event_id, new.ticket_tier, new.user_id);

  if v_used + coalesce(new.quantity, 1) > v_cap then
    raise exception 'TIER_SOLD_OUT' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_tier_capacity() from public, anon, authenticated;

notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK: volver a ejecutar las secciones tier_availability y
-- enforce_tier_capacity de migration-ventas-v3.sql, y
-- drop function if exists public.tier_sold_out(uuid, text);
-- =========================================================================
