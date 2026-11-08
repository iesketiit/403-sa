-- =========================================================================
-- PROGRAMA DE REFERIDOS: ACTIVAR / DESACTIVAR POR EVENTO
--
-- King → Eventos → Entradas → "Programa de referidos".
-- Apagado en un evento:
--   - No se pueden generar códigos de Referido nuevos (cuentas de ese evento).
--   - Un código de Referido escrito al solicitar acceso o al comprar se
--     ignora: no da el 5% ni le suma Saldo 403 al dueño del código.
--   - La web lo avisa ("los códigos de referido no aplican en esta edición").
-- Los códigos de Arconte y el Saldo 403 ya ganado siguen igual.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

alter table public.events add column if not exists referrals_enabled boolean not null default true;

create or replace function public.event_referrals_enabled(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select referrals_enabled from public.events where id = p_event_id), true);
$$;
revoke all on function public.event_referrals_enabled(uuid) from public, anon, authenticated;

-- Validación del código sabiendo el evento (la usa la web).
create or replace function public.validate_access_code(p_code text, p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r jsonb := public.validate_access_code(p_code);
begin
  if r->>'type' = 'referral' and p_event_id is not null and not public.event_referrals_enabled(p_event_id) then
    return jsonb_build_object('valid', false, 'type', 'referral', 'reason', 'REFERRALS_DISABLED');
  end if;
  return r;
end;
$$;
revoke all on function public.validate_access_code(text, uuid) from public;
grant execute on function public.validate_access_code(text, uuid) to anon, authenticated;

-- Solicitudes y compras: el código de Referido se ignora si el evento lo
-- tiene apagado (corre antes que las demás reglas: nombre "trg_aa_…").
create or replace function public.drop_referral_if_disabled()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(trim(new.referral_code_used), '') <> ''
     and new.event_id is not null
     and not public.event_referrals_enabled(new.event_id) then
    new.referral_code_used := null;
  end if;
  return new;
end;
$$;
revoke all on function public.drop_referral_if_disabled() from public, anon, authenticated;

drop trigger if exists trg_aa_referral_off_request on public.access_requests;
create trigger trg_aa_referral_off_request
  before insert or update of referral_code_used on public.access_requests
  for each row execute function public.drop_referral_if_disabled();

drop trigger if exists trg_aa_referral_off_purchase on public.purchased_tickets;
create trigger trg_aa_referral_off_purchase
  before insert or update of referral_code_used on public.purchased_tickets
  for each row execute function public.drop_referral_if_disabled();

-- Generar código: no si el evento de la cuenta tiene los referidos apagados.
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
  v_event uuid;
  v_new_code text;
  v_charset text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$*-';
  v_tries int := 0;
begin
  select role, referral_code, event_id into v_role, v_existing, v_event
    from public.profiles where id = v_user_id;

  if v_role is null then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  if v_role <> 'guest' then
    raise exception 'ONLY_GUESTS_CAN_REFER' using errcode = 'P0001';
  end if;

  if v_event is not null and not public.event_referrals_enabled(v_event) then
    raise exception 'REFERRALS_DISABLED' using errcode = 'P0001';
  end if;

  if v_existing is not null then
    return v_existing;
  end if;

  loop
    v_tries := v_tries + 1;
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

notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK:
--   drop trigger if exists trg_aa_referral_off_request on public.access_requests;
--   drop trigger if exists trg_aa_referral_off_purchase on public.purchased_tickets;
--   drop function if exists public.drop_referral_if_disabled();
--   drop function if exists public.validate_access_code(text, uuid);
--   (generate_referral_code: volver a la versión de migration-referral-program.sql)
-- =========================================================================
