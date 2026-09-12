-- =========================================================================
-- Dos cosas nuevas, ninguna toca lo que ya existe:
--
-- 1. `min_age` — edad mínima configurable por evento (antes estaba fija
--    en 18 en el código, tanto en frontend como en esta misma función).
--    Por defecto queda en 18 para TODOS los eventos existentes, así que
--    nada cambia para ellos — solo UNCENSORED (Quito, DVOID) se
--    configura en 21.
--
-- 2. `unlisted` — permite que un evento exista y funcione normalmente
--    (solicitud, aprobación, compra) pero NO aparezca en el selector
--    público de ciudades. Pensado para páginas de acceso directo por
--    URL, como esta.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

alter table public.events
  add column if not exists min_age integer not null default 18,
  add column if not exists unlisted boolean not null default false;

-- Reemplaza la función de envío de solicitud — MISMA firma que ya existía
-- (mismos parámetros, en el mismo orden), así que ningún llamador
-- existente se rompe. Único cambio real: en vez de comparar contra 18
-- fijo, consulta la edad mínima real del evento solicitado (con 18 de
-- respaldo si por algo no la tuviera). El resto del cuerpo es idéntico
-- al que ya estaba corriendo en producción.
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
  v_min_age int;
  v_age int;
begin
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
  -- hoy — y ahora también contra la edad mínima REAL de ese evento
  -- (18 por defecto, configurable — ej. 21 para UNCENSORED).
  if p_event_id is not null then
    select target_date::date, min_age into v_reference_date, v_min_age
      from public.events where id = p_event_id;
  end if;

  if v_reference_date is null then
    v_reference_date := current_date;
  end if;
  if v_min_age is null then
    v_min_age := 18;
  end if;

  v_age := extract(year from age(v_reference_date, p_birthdate));
  if v_age < v_min_age then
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

-- =========================================================================
-- ROLLBACK
--
-- alter table public.events drop column if exists min_age;
-- alter table public.events drop column if exists unlisted;
-- (para revertir la función, pide la versión anterior exacta antes de
-- correr un rollback de la lógica — este create or replace no guarda la
-- versión previa por sí solo)
-- =========================================================================
