-- =========================================================================
-- Programa de Referidos — separado del programa de Arcontes/Promotores.
--
-- Cualquier invitado APROBADO que NO sea Arconte puede generar un código
-- de Referido propio. Con ese código:
--   - La persona referida obtiene 5% de descuento al comprar (no garantiza
--     aprobación).
--   - El referidor gana 5% del valor de esa compra como "Saldo 403" — un
--     crédito interno, NO retirable como dinero, que puede usar para pagar
--     entradas, merch, futuras experiencias, coctelería, etc.
--   - Cada código de Referido admite máximo 5 COMPRAS exitosas hechas con
--     él — al llegar a 5, deja de dar descuento/saldo (pero sigue
--     existiendo, por historial).
--
-- El campo de código (en registro y en compra) acepta AMBOS tipos —
-- Arconte o Referido — y el sistema detecta cuál es.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

-- -------------------------------------------------------------------------
-- 1) Columnas nuevas
-- -------------------------------------------------------------------------

-- El código propio de cada invitado (null si nunca lo generó) y su
-- "billetera" — saldo acumulado y cuántas compras ya se hicieron con él.
alter table public.profiles
  add column if not exists referral_code text unique,
  add column if not exists referral_data jsonb not null default '{}'::jsonb,
  add column if not exists referred_by_referral_code text;

comment on column public.profiles.referral_code is
  'Código de Referido propio de este invitado (solo para role=guest, nunca para promoter). Se genera una sola vez, bajo pedido, desde su panel.';
comment on column public.profiles.referral_data is
  'jsonb: { "saldo_403": number, "uses_count": number }. saldo_403 es crédito interno no retirable; uses_count cuenta las compras exitosas hechas con su código (tope 5).';
comment on column public.profiles.referred_by_referral_code is
  'Código de Referido que esta persona usó al registrarse (copiado de access_requests.referral_code_used al aprobar) — permite aplicar su 5% de descuento automáticamente en su primera compra.';

-- El código usado al solicitar acceso (paralelo a promoter_code_used).
alter table public.access_requests
  add column if not exists referral_code_used text;

-- Lo usado/aplicado en una compra puntual.
alter table public.purchased_tickets
  add column if not exists referral_code_used text,
  add column if not exists saldo_403_applied numeric not null default 0,
  add column if not exists referral_credited boolean not null default false,
  add column if not exists saldo_403_refunded boolean not null default false;

comment on column public.purchased_tickets.saldo_403_applied is
  'Cuánto Saldo 403 se usó para pagar esta compra puntual (ya descontado del profiles.referral_data->saldo_403 del comprador al momento de crear la fila).';

-- -------------------------------------------------------------------------
-- 2) Generar un código de Referido — solo invitados aprobados (role
--    'guest'), nunca promotores/admins, y solo una vez (si ya tiene, se
--    devuelve el mismo en vez de generar otro).
-- -------------------------------------------------------------------------
create or replace function public.generate_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_existing text;
  v_new_code text;
  v_charset text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$*-';
  v_tries int := 0;
begin
  select role, referral_code into v_role, v_existing
    from public.profiles where id = v_user_id;

  if v_role is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_role <> 'guest' then
    raise exception 'ONLY_GUESTS_CAN_REFER' using errcode = 'P0001';
  end if;

  if v_existing is not null then
    return v_existing;
  end if;

  loop
    v_tries := v_tries + 1;
    -- 10 caracteres al azar (letras mayúsculas sin las que se confunden
    -- con números, dígitos 2-9, y unos pocos símbolos seguros de copiar y
    -- pegar) — con el prefijo "R-" se distingue a simple vista de un
    -- código de Arconte.
    select 'R-' || string_agg(substr(v_charset, (floor(random() * length(v_charset)) + 1)::int, 1), '')
      into v_new_code
      from generate_series(1, 10);

    exit when not exists (select 1 from public.profiles where referral_code = v_new_code);
    if v_tries > 20 then
      raise exception 'CODE_GENERATION_FAILED' using errcode = 'P0001';
    end if;
  end loop;

  update public.profiles
    set referral_code = v_new_code,
        referral_data = coalesce(referral_data, '{}'::jsonb) || jsonb_build_object(
          'saldo_403', coalesce((referral_data->>'saldo_403')::numeric, 0),
          'uses_count', coalesce((referral_data->>'uses_count')::int, 0)
        )
    where id = v_user_id;

  return v_new_code;
end;
$$;

revoke all on function public.generate_referral_code() from public;
grant execute on function public.generate_referral_code() to authenticated;

-- -------------------------------------------------------------------------
-- 3) Validar un código de Arconte O de Referido — usado tanto al
--    registrarse como al comprar, para que un solo campo de texto sirva
--    para los dos tipos. Público (anon) porque el registro ocurre antes
--    de iniciar sesión.
-- -------------------------------------------------------------------------
create or replace function public.validate_access_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_promoter_id uuid;
  v_referral_id uuid;
  v_uses_count int;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'type', null);
  end if;

  select id into v_promoter_id
    from public.profiles
    where role = 'promoter' and promoter_data->>'code' = v_code
    limit 1;

  if v_promoter_id is not null then
    return jsonb_build_object('valid', true, 'type', 'promoter');
  end if;

  select id, coalesce((referral_data->>'uses_count')::int, 0)
    into v_referral_id, v_uses_count
    from public.profiles
    where referral_code = v_code
    limit 1;

  if v_referral_id is not null and v_uses_count < 5 then
    return jsonb_build_object('valid', true, 'type', 'referral');
  end if;

  return jsonb_build_object('valid', false, 'type', null);
end;
$$;

revoke all on function public.validate_access_code(text) from public;
grant execute on function public.validate_access_code(text) to anon, authenticated;

-- -------------------------------------------------------------------------
-- 4) submit_access_request — MISMA función de
--    migration-server-side-request-confirmation.sql, agregando el
--    parámetro y la validación del código de Referido (al final, para no
--    romper llamadas viejas que no lo mandan).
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
  p_terms_version text default null,
  p_promoter_code_used text default null,
  p_referral_code_used text default null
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
  v_referral_code text;
  v_referral_uses int;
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

  -- Código de Arconte opcional — si viene uno, debe ser real.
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

  -- Código de Referido opcional — si viene uno, debe ser real y no haber
  -- llegado ya a su tope de 5 compras.
  if p_referral_code_used is not null and trim(p_referral_code_used) <> '' then
    v_referral_code := upper(trim(p_referral_code_used));
    select coalesce((referral_data->>'uses_count')::int, 0) into v_referral_uses
      from public.profiles where referral_code = v_referral_code;
    if v_referral_uses is null then
      raise exception 'INVALID_REFERRAL_CODE' using errcode = 'P0001';
    end if;
    if v_referral_uses >= 5 then
      raise exception 'REFERRAL_CODE_EXHAUSTED' using errcode = 'P0001';
    end if;
  else
    v_referral_code := null;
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
    applicant_is_adult, retention_expires_at, promoter_code_used, referral_code_used
  )
  values (
    p_full_name, p_city, p_email, p_phone, p_instagram, p_tiktok, 'pending', p_event_id,
    p_birthdate, true, true, coalesce(p_marketing_consent, false),
    now(), p_privacy_policy_version, p_terms_version,
    true, now() + interval '30 days', v_promoter_code, v_referral_code
  )
  returning * into new_row;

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

-- -------------------------------------------------------------------------
-- 5) Al confirmar un pago con un código de Referido: acredita 5% del
--    total como Saldo 403 al dueño del código, y cuenta el uso. Se
--    engancha al MISMO trigger de disparo que ya existe para Arcontes
--    (before update en purchased_tickets), así que se agrega como una
--    función aparte enganchada al mismo evento.
-- -------------------------------------------------------------------------
create or replace function public.credit_referral_on_payment_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_saldo numeric;
  v_uses int;
begin
  if new.status = 'valid'
     and (old.status is distinct from 'valid')
     and new.referral_code_used is not null
     and coalesce(new.referral_credited, false) = false then

    select id, coalesce((referral_data->>'saldo_403')::numeric, 0),
           coalesce((referral_data->>'uses_count')::int, 0)
      into v_owner_id, v_saldo, v_uses
      from public.profiles
      where referral_code = new.referral_code_used
      limit 1;

    -- Si para cuando se confirma el pago el código ya llegó a su tope
    -- (carrera con otra compra), no se acredita más, pero la compra del
    -- comprador sigue siendo válida igual (el descuento ya se lo llevó).
    if v_owner_id is not null and v_uses < 5 then
      update public.profiles
        set referral_data = referral_data || jsonb_build_object(
              'saldo_403', v_saldo + (new.total_price * 0.05),
              'uses_count', v_uses + 1
            )
        where id = v_owner_id;

      new.referral_credited := true;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_credit_referral_on_payment on public.purchased_tickets;
create trigger trg_credit_referral_on_payment
  before update on public.purchased_tickets
  for each row
  execute function public.credit_referral_on_payment_confirmation();

-- -------------------------------------------------------------------------
-- 6) Descontar el Saldo 403 usado, al crear la compra (antes de saber si
--    el pago se va a aprobar) — y devolverlo si esa compra termina
--    rechazada. Se descuenta de inmediato (no solo al aprobar) porque el
--    saldo es un método de pago en sí mismo: si alguien paga TODA su
--    entrada con saldo, no hay transferencia ni tarjeta que confirmar
--    después.
-- -------------------------------------------------------------------------
create or replace function public.apply_saldo_403_on_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current numeric;
begin
  if coalesce(new.saldo_403_applied, 0) > 0 then
    select coalesce((referral_data->>'saldo_403')::numeric, 0) into v_current
      from public.profiles where id = new.user_id;

    if v_current is null or v_current < new.saldo_403_applied then
      raise exception 'INSUFFICIENT_SALDO_403' using errcode = 'P0001';
    end if;

    update public.profiles
      set referral_data = referral_data || jsonb_build_object('saldo_403', v_current - new.saldo_403_applied)
      where id = new.user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_apply_saldo_403_on_purchase on public.purchased_tickets;
create trigger trg_apply_saldo_403_on_purchase
  before insert on public.purchased_tickets
  for each row
  execute function public.apply_saldo_403_on_purchase();

create or replace function public.refund_saldo_403_on_rejection()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current numeric;
begin
  if new.status = 'rejected'
     and (old.status is distinct from 'rejected')
     and coalesce(new.saldo_403_applied, 0) > 0
     and coalesce(new.saldo_403_refunded, false) = false then

    select coalesce((referral_data->>'saldo_403')::numeric, 0) into v_current
      from public.profiles where id = new.user_id;

    update public.profiles
      set referral_data = referral_data || jsonb_build_object('saldo_403', coalesce(v_current, 0) + new.saldo_403_applied)
      where id = new.user_id;

    new.saldo_403_refunded := true;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_refund_saldo_403_on_rejection on public.purchased_tickets;
create trigger trg_refund_saldo_403_on_rejection
  before update on public.purchased_tickets
  for each row
  execute function public.refund_saldo_403_on_rejection();

-- =========================================================================
-- ROLLBACK
--
-- drop trigger if exists trg_refund_saldo_403_on_rejection on public.purchased_tickets;
-- drop trigger if exists trg_apply_saldo_403_on_purchase on public.purchased_tickets;
-- drop trigger if exists trg_credit_referral_on_payment on public.purchased_tickets;
-- drop function if exists public.refund_saldo_403_on_rejection();
-- drop function if exists public.apply_saldo_403_on_purchase();
-- drop function if exists public.credit_referral_on_payment_confirmation();
-- drop function if exists public.validate_access_code(text);
-- drop function if exists public.generate_referral_code();
-- Para volver submit_access_request a la versión sin código de Referido,
-- vuelve a correr el "create or replace function" de
-- migration-server-side-request-confirmation.sql.
-- alter table public.purchased_tickets drop column if exists referral_code_used, drop column if exists saldo_403_applied, drop column if exists referral_credited, drop column if exists saldo_403_refunded;
-- alter table public.access_requests drop column if exists referral_code_used;
-- alter table public.profiles drop column if exists referral_code, drop column if exists referral_data, drop column if exists referred_by_referral_code;
-- =========================================================================
