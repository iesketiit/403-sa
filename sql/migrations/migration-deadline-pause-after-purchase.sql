-- "Pausar el contador" al comprar: el plazo personal de compra (5 días) solo
-- aplica a la PRIMERA entrada. Si la persona ya tiene una entrada válida,
-- usada, o una transferencia en revisión (con cuenta bancaria elegida) para
-- ese evento, puede seguir agregando la de sus acompañantes aunque su plazo
-- ya haya vencido. Las filas de un mismo Palco (mismo group_batch_id) nunca
-- se bloquean entre sí.
--
-- Mismo trigger de siempre (trg_enforce_purchase_deadline); solo se
-- reemplaza la función. El resto de la lógica queda idéntica.
create or replace function public.enforce_purchase_deadline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.access_requests;
begin
  -- Ya compró antes para este evento → el contador queda "pausado".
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

  -- Resto de personas de un Palco que se está registrando en este momento.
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

-- ROLLBACK: volver a correr la sección 2 de migration-local-roles-deadline-retention.sql
