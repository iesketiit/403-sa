-- =========================================================================
-- Cumplimiento legal — 403 Events LLC (versión corregida)
-- Todo lo de aquí es aditivo: no borra columnas, no reemplaza schema.sql,
-- no ejecuta ninguna limpieza destructiva.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Es seguro volver a ejecutarlo (usa "if not exists" / "or replace").
--
-- ROLLBACK (si algo sale mal): ver el bloque comentado al final del
-- archivo con los comandos exactos para deshacer cada cambio.
-- =========================================================================

-- -------------------------------------------------------------------------
-- 0) Zona horaria por evento — necesaria para calcular correctamente
--    "23:59 del día anterior, en la zona horaria de la ciudad". Ecuador,
--    Colombia y Brasil tienen zonas distintas, así que no se puede asumir
--    una sola. Ajusta el valor de cada evento desde King según su ciudad
--    real (America/Guayaquil, America/Bogota, America/Sao_Paulo, etc.).
-- -------------------------------------------------------------------------
alter table public.events
  add column if not exists timezone text not null default 'America/Guayaquil';

-- -------------------------------------------------------------------------
-- 1) Columnas de cumplimiento en access_requests.
--    NOTA: se guarda birthdate (fecha de nacimiento) porque es el dato que
--    de verdad hace falta para validar el ingreso en la puerta — no se
--    guarda ninguna columna separada de "edad" que pudiera desactualizarse.
--    applicant_is_adult es el RESULTADO de validar birthdate, no la fuente.
-- -------------------------------------------------------------------------
alter table public.access_requests
  add column if not exists birthdate date,
  add column if not exists privacy_consent boolean not null default false,
  add column if not exists social_review_consent boolean not null default false,
  add column if not exists marketing_consent boolean not null default false,
  add column if not exists consented_at timestamptz,
  add column if not exists privacy_policy_version text,
  add column if not exists terms_version text,
  add column if not exists retention_expires_at timestamptz,
  add column if not exists applicant_is_adult boolean,
  add column if not exists approved_at timestamptz,
  add column if not exists purchase_deadline timestamptz,
  add column if not exists automated_score numeric,
  add column if not exists score_reasons jsonb,
  add column if not exists manual_review_status text,
  add column if not exists reviewed_by uuid references public.profiles(id);

-- -------------------------------------------------------------------------
-- 2) Columnas de auditoría de QR en purchased_tickets.
-- -------------------------------------------------------------------------
alter table public.purchased_tickets
  add column if not exists qr_issued_at timestamptz,
  add column if not exists qr_issued_by uuid references public.profiles(id);

-- -------------------------------------------------------------------------
-- 3) Tabla de auditoría — quién aprobó, rechazó, confirmó pago o emitió un
--    QR, y cuándo. Sin política de INSERT para anon/authenticated: solo
--    se escribe desde triggers/funciones SECURITY DEFINER, nunca directo
--    desde el navegador.
-- -------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id),
  action text not null,
  target_table text not null,
  target_id uuid not null,
  created_at timestamptz not null default now(),
  meta jsonb
);

alter table public.admin_audit_log enable row level security;

drop policy if exists "admin_audit_log_select_admin" on public.admin_audit_log;
create policy "admin_audit_log_select_admin" on public.admin_audit_log
  for select using (public.is_admin());

-- -------------------------------------------------------------------------
-- 4) Calcula el plazo de compra: 23:59 del día anterior al evento, en la
--    zona horaria configurada para ESE evento (no la del navegador de
--    quien aprueba, ni la del servidor).
-- -------------------------------------------------------------------------
create or replace function public.compute_purchase_deadline(p_event_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_target_date timestamptz;
  v_tz text;
  v_local_date date;
begin
  select target_date, timezone into v_target_date, v_tz
    from public.events where id = p_event_id;

  if v_target_date is null then
    return null;
  end if;

  -- Fecha "de calendario" del evento, tal como se ve en su propia zona
  -- horaria (no en UTC ni en la del servidor).
  v_local_date := (v_target_date at time zone v_tz)::date;

  -- 23:59:59 del día anterior, convertido de vuelta a un instante real
  -- (timestamptz), interpretando esa hora en la zona del evento.
  return ((v_local_date - 1) + time '23:59:59') at time zone v_tz;
end;
$$;

revoke all on function public.compute_purchase_deadline(uuid) from public;
grant execute on function public.compute_purchase_deadline(uuid) to authenticated;

-- -------------------------------------------------------------------------
-- 5) submit_access_request — corregido:
--    - La edad se calcula contra la FECHA DEL EVENTO (leída de la propia
--      base de datos), no contra "hoy" ni contra nada que mande el
--      navegador.
--    - Rechaza fechas de nacimiento futuras o irreales (más de 100 años).
--    - Guarda birthdate (no una edad numérica suelta).
-- -------------------------------------------------------------------------
create or replace function public.submit_access_request(
  p_full_name text,
  p_city text,
  p_email text,
  p_phone text,
  p_instagram text,
  p_tiktok text,
  p_event_id uuid default null,
  p_birthdate date default null,
  p_privacy_consent boolean default false,
  p_social_review_consent boolean default false,
  p_marketing_consent boolean default false,
  p_privacy_policy_version text default null,
  p_terms_version text default null
)
returns public.access_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  new_row public.access_requests;
  existing_id uuid;
  v_reference_date date;
  v_age int;
begin
  -- Consentimientos obligatorios (privacidad + revisión de redes). El de
  -- marketing es opcional y nunca bloquea el envío.
  if p_privacy_consent is not true or p_social_review_consent is not true then
    raise exception 'CONSENT_REQUIRED' using errcode = 'P0001';
  end if;

  if p_birthdate is null then
    raise exception 'BIRTHDATE_REQUIRED' using errcode = 'P0001';
  end if;

  if p_birthdate > current_date then
    raise exception 'FUTURE_BIRTHDATE' using errcode = 'P0001';
  end if;

  if p_birthdate < current_date - interval '100 years' then
    raise exception 'INVALID_BIRTHDATE' using errcode = 'P0001';
  end if;

  -- La edad se valida contra la fecha del EVENTO solicitado, no contra
  -- hoy — así alguien no puede solicitar meses antes de cumplir 18 y
  -- terminar entrando siendo menor el día del evento, ni al revés.
  if p_event_id is not null then
    select target_date::date into v_reference_date
      from public.events where id = p_event_id;
  end if;

  if v_reference_date is null then
    v_reference_date := current_date;
  end if;

  v_age := extract(year from age(v_reference_date, p_birthdate));
  if v_age < 18 then
    raise exception 'UNDER_AGE' using errcode = 'P0001';
  end if;

  -- Solicitud duplicada para el mismo evento (ya existente).
  select id into existing_id
    from public.access_requests
    where lower(email) = lower(p_email)
      and event_id is not distinct from p_event_id
    limit 1;

  if existing_id is not null then
    raise exception 'DUPLICATE_REQUEST' using errcode = 'P0001';
  end if;

  insert into public.access_requests (
    full_name, city, email, phone, instagram, tiktok, status, event_id,
    birthdate, privacy_consent, social_review_consent, marketing_consent,
    consented_at, privacy_policy_version, terms_version,
    applicant_is_adult, retention_expires_at
  )
  values (
    p_full_name, p_city, p_email, p_phone, p_instagram, p_tiktok, 'pending', p_event_id,
    p_birthdate, true, true, coalesce(p_marketing_consent, false),
    now(), p_privacy_policy_version, p_terms_version,
    true, now() + interval '30 days'
  )
  returning * into new_row;

  return new_row;
end;
$$;

-- Elimina la firma anterior (sin fecha de nacimiento ni consentimientos)
-- para que no queden dos versiones activas y alguien llame por error a
-- la vieja, que no validaba nada de esto.
drop function if exists public.submit_access_request(text, text, text, text, text, text, uuid);

grant execute on function public.submit_access_request(
  text, text, text, text, text, text, uuid, date, boolean, boolean, boolean, text, text
) to anon, authenticated;

-- -------------------------------------------------------------------------
-- 6) QR seguro — se genera SOLO cuando 403 Global confirma el pago (el
--    estado pasa a 'valid'), nunca al momento de la compra. Es
--    idempotente: si ya tiene un QR real asignado, no lo vuelve a generar
--    (evita invalidar un QR que ya se le mostró/escaneó al invitado).
-- -------------------------------------------------------------------------

-- 6a) Al insertar una compra nueva, se ignora cualquier valor de QR que
--     mande el navegador — siempre queda en un estado "pendiente",
--     precisamente para que nadie pueda mandar un QR propio por esa vía.
create or replace function public.force_pending_qr_on_insert()
returns trigger
language plpgsql
as $$
begin
  new.qr_payload := 'PENDING_SERVER_QR';
  return new;
end;
$$;

drop trigger if exists trg_secure_qr_payload on public.purchased_tickets; -- versión anterior (generaba en el insert)
drop trigger if exists trg_force_pending_qr on public.purchased_tickets;
create trigger trg_force_pending_qr
  before insert on public.purchased_tickets
  for each row
  execute function public.force_pending_qr_on_insert();

-- 6b) Al confirmar el pago (status -> 'valid'), y SOLO la primera vez,
--     genera el token aleatorio real y registra quién lo emitió y cuándo.
create or replace function public.issue_qr_on_payment_confirmation()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'valid'
     and (old.status is distinct from 'valid')
     and (new.qr_payload is null or new.qr_payload = 'PENDING_SERVER_QR') then
    new.qr_payload := encode(gen_random_bytes(32), 'hex');
    new.qr_issued_at := now();
    new.qr_issued_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_issue_qr_on_payment on public.purchased_tickets;
create trigger trg_issue_qr_on_payment
  before update on public.purchased_tickets
  for each row
  execute function public.issue_qr_on_payment_confirmation();

-- Ninguna de estas dos funciones se expone como RPC pública — solo
-- existen como triggers, así que "anon" no tiene (ni necesita) permiso
-- de ejecutarlas directamente.
revoke all on function public.force_pending_qr_on_insert() from public, anon, authenticated;
revoke all on function public.issue_qr_on_payment_confirmation() from public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 7) Auditoría automática: cualquier cambio de status en access_requests
--    o purchased_tickets queda registrado solo. Esto cubre aprobar,
--    rechazar y confirmar pago sin depender de que cada pantalla de King
--    se acuerde de loguearlo a mano.
--    (La aprobación real ocurre en la Edge Function approve-access-request
--    usando la service role key, donde auth.uid() no está disponible — por
--    eso esa función además inserta su propio registro con el admin real;
--    ver el archivo de esa función.)
-- -------------------------------------------------------------------------
create or replace function public.log_access_request_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.admin_audit_log (admin_id, action, target_table, target_id, meta)
    values (
      auth.uid(),
      case new.status
        when 'approved' then 'approve_access_request'
        when 'rejected' then 'reject_access_request'
        else 'access_request_status_change'
      end,
      'access_requests', new.id,
      jsonb_build_object('from_status', old.status, 'to_status', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_access_request_status on public.access_requests;
create trigger trg_audit_access_request_status
  after update on public.access_requests
  for each row execute function public.log_access_request_status_change();

create or replace function public.log_purchase_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.admin_audit_log (admin_id, action, target_table, target_id, meta)
    values (
      auth.uid(),
      case new.status
        when 'valid' then 'confirm_payment'
        when 'rejected' then 'reject_purchase'
        else 'purchase_status_change'
      end,
      'purchased_tickets', new.id,
      jsonb_build_object('from_status', old.status, 'to_status', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_purchase_status on public.purchased_tickets;
create trigger trg_audit_purchase_status
  after update on public.purchased_tickets
  for each row execute function public.log_purchase_status_change();

-- =========================================================================
-- ROLLBACK — si necesitas deshacer esta migración completa, corre esto:
--
-- drop trigger if exists trg_audit_purchase_status on public.purchased_tickets;
-- drop trigger if exists trg_audit_access_request_status on public.access_requests;
-- drop function if exists public.log_purchase_status_change();
-- drop function if exists public.log_access_request_status_change();
-- drop trigger if exists trg_issue_qr_on_payment on public.purchased_tickets;
-- drop trigger if exists trg_force_pending_qr on public.purchased_tickets;
-- drop function if exists public.issue_qr_on_payment_confirmation();
-- drop function if exists public.force_pending_qr_on_insert();
-- drop function if exists public.compute_purchase_deadline(uuid);
-- drop table if exists public.admin_audit_log;
-- -- Nota: no incluimos "drop function submit_access_request(...)" porque
-- -- eso dejaría rota la solicitud de acceso del sitio en vivo. Si necesitas
-- -- revertir esa función específicamente, pide la versión anterior exacta
-- -- antes de correr un rollback sobre ella.
-- alter table public.purchased_tickets drop column if exists qr_issued_by;
-- alter table public.purchased_tickets drop column if exists qr_issued_at;
-- alter table public.access_requests drop column if exists reviewed_by;
-- alter table public.access_requests drop column if exists manual_review_status;
-- alter table public.access_requests drop column if exists score_reasons;
-- alter table public.access_requests drop column if exists automated_score;
-- alter table public.access_requests drop column if exists purchase_deadline;
-- alter table public.access_requests drop column if exists approved_at;
-- alter table public.access_requests drop column if exists applicant_is_adult;
-- alter table public.access_requests drop column if exists retention_expires_at;
-- alter table public.access_requests drop column if exists terms_version;
-- alter table public.access_requests drop column if exists privacy_policy_version;
-- alter table public.access_requests drop column if exists consented_at;
-- alter table public.access_requests drop column if exists marketing_consent;
-- alter table public.access_requests drop column if exists social_review_consent;
-- alter table public.access_requests drop column if exists privacy_consent;
-- alter table public.access_requests drop column if exists birthdate;
-- alter table public.events drop column if exists timezone;
-- =========================================================================
