-- =========================================================================
-- Cortesías enviadas por un ADMIN (no por un Arconte/promotor) — para
-- sorteos/giveaways: el admin le regala una entrada (General, VIP, la
-- localidad que sea) a cualquier persona que YA tiene una cuenta aprobada,
-- sin que pase por Payphone ni por transferencia.
--
-- Agrega:
--   1) Dos columnas nuevas en purchased_tickets para distinguir estas
--      entradas de una compra real: is_admin_courtesy y courtesy_note.
--   2) La función public.send_courtesy_ticket(...) — hace TODO el trabajo
--      (verifica permisos, arma la fila, la deja "valid" para que el
--      trigger existente le genere su QR real) en una sola llamada desde
--      King, sin necesitar una Edge Function nueva ni tocar las políticas
--      de RLS de purchased_tickets (esta función es SECURITY DEFINER,
--      igual que las demás funciones angostas ya usadas en el proyecto).
--
-- 100% aditivo — no toca nada de lo que ya funciona. La entrada creada
-- queda con total_price = 0 (no se acredita comisión de Arconte porque no
-- lleva promoter_code_used, y no afecta Finanzas 403 más que en el conteo
-- de entradas).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

alter table public.purchased_tickets
  add column if not exists is_admin_courtesy boolean not null default false;

alter table public.purchased_tickets
  add column if not exists courtesy_note text;

create or replace function public.send_courtesy_ticket(
  p_user_id uuid,
  p_event_id uuid,
  p_ticket_tier text,
  p_tier_name text,
  p_note text default null
)
returns public.purchased_tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_event public.events;
  v_request public.access_requests;
  v_ticket public.purchased_tickets;
begin
  if not public.has_event_access(p_event_id) then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0001';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null then
    raise exception 'EVENT_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p_ticket_tier is null or trim(p_ticket_tier) = '' or p_tier_name is null or trim(p_tier_name) = '' then
    raise exception 'INVALID_TIER' using errcode = 'P0001';
  end if;

  -- Si esta persona tiene una solicitud aprobada con fecha límite de
  -- compra ya vencida y sin override, el trigger de siempre bloquearía el
  -- insert (piensa que "se le pasó el plazo para comprar"). Como este es
  -- un regalo decidido por el admin a propósito (ej. premio de sorteo),
  -- se salta esa restricción marcando el override automáticamente.
  select ar.* into v_request
    from public.access_requests ar
    where lower(ar.email) = lower(v_profile.email)
      and ar.event_id is not distinct from p_event_id
      and ar.status = 'approved'
    order by ar.approved_at desc nulls last
    limit 1;

  if v_request.id is not null
     and v_request.purchase_deadline is not null
     and now() > v_request.purchase_deadline
     and v_request.deadline_override_by is null then
    update public.access_requests
      set deadline_override_by = auth.uid()
      where id = v_request.id;
  end if;

  insert into public.purchased_tickets (
    user_id, buyer_name, buyer_email, ticket_tier, tier_name,
    quantity, unit_price, discount_applied, total_price, currency,
    qr_payload, status, event_id, is_admin_courtesy, courtesy_note
  ) values (
    p_user_id, v_profile.full_name, v_profile.email, p_ticket_tier, p_tier_name,
    1, 0, 0, 0, coalesce(v_event.currency, 'USD'),
    'PENDING_SERVER_QR', 'pending_verification', p_event_id, true, nullif(trim(coalesce(p_note, '')), '')
  )
  returning * into v_ticket;

  -- Pasa a 'valid' de inmediato en un UPDATE aparte — el trigger que
  -- genera el QR real (trg_issue_qr_on_payment) solo actúa en UPDATE, no
  -- en INSERT, igual que en el flujo normal de aprobar una transferencia.
  update public.purchased_tickets
    set status = 'valid'
    where id = v_ticket.id
    returning * into v_ticket;

  return v_ticket;
end;
$$;

revoke all on function public.send_courtesy_ticket(uuid, uuid, text, text, text) from public;
grant execute on function public.send_courtesy_ticket(uuid, uuid, text, text, text) to authenticated;

-- =========================================================================
-- ROLLBACK
--
-- drop function if exists public.send_courtesy_ticket(uuid, uuid, text, text, text);
-- alter table public.purchased_tickets drop column if exists courtesy_note;
-- alter table public.purchased_tickets drop column if exists is_admin_courtesy;
-- =========================================================================
