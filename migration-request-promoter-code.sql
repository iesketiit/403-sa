-- =========================================================================
-- Código de Arconte opcional en la SOLICITUD de acceso (antes solo
-- existía en la compra) — ayuda a saber quién mandó a cada persona,
-- incluso antes de que compre. Se valida de verdad contra los Arcontes
-- reales que existen, no solo se guarda como texto libre.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

alter table public.access_requests
  add column if not exists promoter_code_used text;

-- Reemplaza la función de envío de solicitud — MISMA firma que ya
-- existía, + 1 parámetro nuevo al final (con default null, así que
-- llamadas viejas sin este dato siguen funcionando igual). Único
-- cambio real: valida el código de Arconte si viene uno, y lo guarda.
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
  p_terms_version text default null,
  p_promoter_code_used text default null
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
  v_promoter_code text;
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

  -- Código de Arconte opcional — si viene uno, debe ser real. No se
  -- rechaza toda la solicitud en silencio: se avisa con un error
  -- específico para que la persona lo corrija o lo borre.
  if p_promoter_code_used is not null and trim(p_promoter_code_used) <> '' then
    v_promoter_code := upper(trim(p_promoter_code_used));
    if not exists (
      select 1 from public.profiles
      where role = 'promoter' and promoter_data->>'code' = v_promoter_code
    ) then
      raise exception 'INVALID_PROMOTER_CODE' using errcode = 'P0001';
    end if;
  else
    v_promoter_code := null;
  end if;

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
    applicant_is_adult, retention_expires_at, promoter_code_used
  )
  values (
    p_full_name, p_city, p_email, p_phone, p_instagram, p_tiktok, 'pending', p_event_id,
    p_birthdate, true, true, coalesce(p_marketing_consent, false),
    now(), p_privacy_policy_version, p_terms_version,
    true, now() + interval '30 days', v_promoter_code
  )
  returning * into new_row;

  return new_row;
end;
$$;

-- =========================================================================
-- ROLLBACK
--
-- alter table public.access_requests drop column if exists promoter_code_used;
-- (para revertir la función, pide la versión anterior exacta)
-- =========================================================================
