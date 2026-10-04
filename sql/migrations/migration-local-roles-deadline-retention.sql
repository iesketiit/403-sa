-- =========================================================================
-- Segunda tanda de cumplimiento — 403 Events
-- 1) Roles local vs. global (el riesgo de privacidad más importante).
-- 2) Bloqueo REAL de compras después del plazo (no solo una advertencia).
-- 3) Vista previa segura de limpieza de 30 días (sin borrar nada todavía).
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Es aditivo y seguro de re-ejecutar. Las cuentas admin existentes NO se
-- ven afectadas: siguen siendo admin global exactamente como hoy.
--
-- ROLLBACK: ver bloque comentado al final.
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1a) Función central de acceso por evento.
--     - role = 'admin'        -> ve TODAS las ciudades (sin cambios).
--     - role = 'local_admin'  -> ve SOLO la ciudad de su profiles.event_id.
--     Ninguna cuenta existente cambia de comportamiento: todas siguen
--     siendo 'admin' hasta que tú decidas crear una 'local_admin' nueva.
-- -------------------------------------------------------------------------
create or replace function public.has_event_access(p_event_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and (
        role = 'admin'
        or (role = 'local_admin' and event_id is not distinct from p_event_id)
      )
  );
$$;

revoke all on function public.has_event_access(uuid) from public;
grant execute on function public.has_event_access(uuid) to authenticated;

-- -------------------------------------------------------------------------
-- 1b) Reemplaza las políticas de acceso admin en access_requests y
--     purchased_tickets para que respeten la ciudad del admin local.
--     Un admin global (role='admin') sigue viendo todo, sin cambios.
-- -------------------------------------------------------------------------
drop policy if exists "access_requests_select_admin" on public.access_requests;
create policy "access_requests_select_admin" on public.access_requests
  for select using (public.has_event_access(event_id));

drop policy if exists "access_requests_update_admin" on public.access_requests;
create policy "access_requests_update_admin" on public.access_requests
  for update using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));

drop policy if exists "tickets_update_admin" on public.purchased_tickets;
create policy "tickets_update_admin" on public.purchased_tickets
  for update using (public.has_event_access(event_id))
  with check (public.has_event_access(event_id));

-- La lectura de purchased_tickets ya distinguía "el propio usuario o admin"
-- (tickets_select) — la ampliamos igual para admin local por ciudad.
drop policy if exists "tickets_select" on public.purchased_tickets;
create policy "tickets_select" on public.purchased_tickets
  for select using (user_id = auth.uid() or public.has_event_access(event_id));

-- email_log también se filtra por ciudad para un admin local. De paso,
-- nos aseguramos de que RLS esté realmente activado en esta tabla — no
-- encontramos ningún "enable row level security" para email_log en el
-- historial de migraciones, lo cual habría dejado esta tabla legible por
-- cualquier cuenta autenticada. Este comando es seguro de repetir aunque
-- ya estuviera activado.
alter table public.email_log enable row level security;

drop policy if exists "email_log_select_admin" on public.email_log;
create policy "email_log_select_admin" on public.email_log
  for select using (public.has_event_access(event_id));

-- -------------------------------------------------------------------------
-- 1c) is_admin() se queda EXACTAMENTE igual (solo admin global) — no se
--     toca, porque otras partes del sistema (King, cuentas bancarias,
--     usuarios) siguen dependiendo de que solo el admin global las
--     administre. Un admin local no gestiona eventos, cuentas bancarias,
--     ni usuarios — solo solicitudes/compras/correos de su propia ciudad.
-- -------------------------------------------------------------------------

-- =========================================================================
-- 2) Bloqueo real de compras después del plazo — con excepción auditada.
-- =========================================================================

alter table public.access_requests
  add column if not exists deadline_override_by uuid references public.profiles(id),
  add column if not exists deadline_override_at timestamptz;

-- Solo un admin GLOBAL (no local) puede autorizar la excepción — queda
-- registrada en admin_audit_log con su identidad y la hora exacta.
create or replace function public.override_purchase_deadline(p_request_id uuid)
returns public.access_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_row public.access_requests;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'GLOBAL_ADMIN_REQUIRED' using errcode = 'P0001';
  end if;

  update public.access_requests
    set deadline_override_by = auth.uid(),
        deadline_override_at = now()
    where id = p_request_id
    returning * into updated_row;

  if updated_row.id is null then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0001';
  end if;

  insert into public.admin_audit_log (admin_id, action, target_table, target_id, meta)
  values (
    auth.uid(), 'override_purchase_deadline', 'access_requests', p_request_id,
    jsonb_build_object('purchase_deadline', updated_row.purchase_deadline)
  );

  return updated_row;
end;
$$;

revoke all on function public.override_purchase_deadline(uuid) from public;
grant execute on function public.override_purchase_deadline(uuid) to authenticated;

-- Bloquea la compra en sí (no solo la aprobación) si ya venció el plazo y
-- nadie autorizó una excepción — se aplica al momento real de comprar,
-- donde de verdad importa, no solo como una advertencia en King.
create or replace function public.enforce_purchase_deadline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.access_requests;
begin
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

drop trigger if exists trg_enforce_purchase_deadline on public.purchased_tickets;
create trigger trg_enforce_purchase_deadline
  before insert on public.purchased_tickets
  for each row
  execute function public.enforce_purchase_deadline();

revoke all on function public.enforce_purchase_deadline() from public, anon, authenticated;

-- =========================================================================
-- 3) Vista previa de limpieza de 30 días — SOLO LECTURA. No borra ni
--    anonimiza nada. Excluye automáticamente cualquier solicitud que ya
--    tenga una compra asociada (retención por obligación financiera) y
--    cualquiera con marketing_consent = true (esa se conserva aparte,
--    hasta que la persona retire su consentimiento).
-- =========================================================================
create or replace function public.preview_retention_cleanup()
returns table(
  id uuid,
  full_name text,
  email text,
  city text,
  status text,
  created_at timestamptz,
  reason text
)
language sql
security definer
set search_path = public
stable
as $$
  select
    ar.id, ar.full_name, ar.email, ar.city, ar.status, ar.created_at,
    case
      when ar.status = 'rejected' then 'rechazada'
      when ar.status = 'pending' and ar.created_at < now() - interval '30 days' then 'pendiente sin resolver >30 dias'
      else 'sin motivo de limpieza'
    end as reason
  from public.access_requests ar
  where public.is_admin()  -- solo admin global puede ver esta vista previa
    and (
      ar.status = 'rejected'
      or (ar.status = 'pending' and ar.created_at < now() - interval '30 days')
    )
    and coalesce(ar.marketing_consent, false) = false
    and not exists (
      -- Excluida si ya existe una compra asociada (retención financiera).
      select 1 from public.purchased_tickets pt
        join public.profiles p on p.id = pt.user_id
        where lower(p.email) = lower(ar.email)
    )
  order by ar.created_at asc;
$$;

revoke all on function public.preview_retention_cleanup() from public, anon;
grant execute on function public.preview_retention_cleanup() to authenticated;

-- NOTA IMPORTANTE: a propósito, esta migración NO crea ninguna función de
-- borrado ni ninguna tarea programada (cron). Eso es un paso aparte,
-- deliberadamente pospuesto hasta que revisen juntos los resultados de
-- esta vista previa al menos una vez.

-- =========================================================================
-- ROLLBACK
--
-- drop function if exists public.preview_retention_cleanup();
-- drop trigger if exists trg_enforce_purchase_deadline on public.purchased_tickets;
-- drop function if exists public.enforce_purchase_deadline();
-- drop function if exists public.override_purchase_deadline(uuid);
-- alter table public.access_requests drop column if exists deadline_override_at;
-- alter table public.access_requests drop column if exists deadline_override_by;
--
-- drop policy if exists "email_log_select_admin" on public.email_log;
-- create policy "email_log_select_admin" on public.email_log for select using (public.is_admin());
-- drop policy if exists "tickets_select" on public.purchased_tickets;
-- create policy "tickets_select" on public.purchased_tickets for select using (user_id = auth.uid() or public.is_admin());
-- drop policy if exists "tickets_update_admin" on public.purchased_tickets;
-- create policy "tickets_update_admin" on public.purchased_tickets for update using (public.is_admin()) with check (public.is_admin());
-- drop policy if exists "access_requests_update_admin" on public.access_requests;
-- create policy "access_requests_update_admin" on public.access_requests for update using (public.is_admin()) with check (public.is_admin());
-- drop policy if exists "access_requests_select_admin" on public.access_requests;
-- create policy "access_requests_select_admin" on public.access_requests for select using (public.is_admin());
-- drop function if exists public.has_event_access(uuid);
-- =========================================================================
