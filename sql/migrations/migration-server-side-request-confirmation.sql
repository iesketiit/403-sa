-- =========================================================================
-- El correo de "solicitud recibida" dejaba de mandarse cuando el
-- navegador de quien solicitaba no llegaba a completar la segunda
-- llamada (a send-request-confirmation) que se hacía DESPUÉS de guardar
-- la solicitud — por ejemplo si cerraban la pestaña de inmediato, se les
-- cortaba la conexión, o un bloqueador de anuncios frenaba la llamada a
-- supabase.co/functions. La solicitud sí quedaba guardada (por eso en
-- King se veía con Decisión "Aprobada"/"Rechazada"), pero el correo de
-- confirmación y su registro en email_log simplemente nunca existían
-- ("No aplica" en la pestaña Correos).
--
-- Esta migración hace que el aviso salga DESDE la base de datos, en el
-- mismo instante en que se guarda la solicitud — ya no depende de que el
-- navegador de la persona siga con vida después. Usa pg_net (extensión
-- oficial de Supabase para hacer peticiones HTTP async desde Postgres).
--
-- La llamada del navegador en src/utils/api.ts se deja tal cual, como
-- respaldo — send-request-confirmation ya evita mandar el correo dos
-- veces (revisa email_log antes de enviar), así que no hay riesgo de
-- duplicados aunque ambas lleguen a dispararse.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

-- Extensión oficial de Supabase para llamadas HTTP async desde Postgres
-- (ya viene disponible en todo proyecto Supabase, solo hay que activarla).
-- pg_net instala sus funciones en su propio esquema fijo "net" — no
-- admite "with schema", por eso se activa sin especificar uno.
create extension if not exists pg_net;

-- Reemplaza la función de envío de solicitud — MISMA firma que ya
-- existía (la de migration-request-promoter-code.sql). Único cambio
-- real: al final, antes de devolver la fila nueva, dispara el correo de
-- confirmación ella misma en vez de dejárselo al navegador.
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

  -- Dispara el correo de "solicitud recibida" DESDE el servidor — ya no
  -- depende de que el navegador de la persona siga conectado. Si esta
  -- llamada fallara por lo que sea, NO debe tumbar el guardado de la
  -- solicitud (lo importante ya pasó), así que cualquier error aquí se
  -- ignora en silencio; el respaldo del navegador sigue existiendo.
  begin
    perform net.http_post(
      url := 'https://zhklyoykeiizsxuvrnzq.supabase.co/functions/v1/send-request-confirmation',
      body := jsonb_build_object('requestId', new_row.id),
      headers := jsonb_build_object('Content-Type', 'application/json')
    );
  exception when others then
    null;
  end;

  return new_row;
end;
$$;

-- =========================================================================
-- ROLLBACK
--
-- Para revertir, vuelve a correr el "create or replace function" de
-- migration-request-promoter-code.sql (misma función, sin el bloque de
-- pg_net al final). No hace falta quitar la extensión pg_net.
-- =========================================================================
