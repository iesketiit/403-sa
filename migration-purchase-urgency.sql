-- Plazo de compra propio del invitado (para la cuenta regresiva de su panel).
-- access_requests no es legible por invitados (RLS solo admin), así que esta
-- función devuelve ÚNICAMENTE el plazo de la persona que la llama, con el
-- mismo criterio que usa el trigger enforce_purchase_deadline para bloquear
-- la compra. Si tiene una excepción autorizada, devuelve null (sin plazo).
create or replace function public.get_my_purchase_deadline(p_event_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_request public.access_requests;
begin
  if auth.uid() is null then
    return null;
  end if;

  select ar.* into v_request
    from public.access_requests ar
    join public.profiles p on lower(p.email) = lower(ar.email)
    where p.id = auth.uid()
      and ar.event_id is not distinct from p_event_id
      and ar.status = 'approved'
    order by ar.approved_at desc nulls last
    limit 1;

  if v_request.id is null or v_request.deadline_override_by is not null then
    return null;
  end if;

  return v_request.purchase_deadline;
end;
$$;

revoke all on function public.get_my_purchase_deadline(uuid) from public, anon;
grant execute on function public.get_my_purchase_deadline(uuid) to authenticated;

-- ROLLBACK:
-- drop function if exists public.get_my_purchase_deadline(uuid);
