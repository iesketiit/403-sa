-- =========================================================================
-- PROMOCIONES AUTOMÁTICAS (sin código)
--
-- Un código de premio marcado como "automático" en King se aplica solo en
-- la web: el invitado no escribe nada. Ej. 2×1 en Nobleza en Ibarra hasta
-- el viernes. Se activa / pausa desde King -> Códigos.
--
-- Mismas reglas y la misma validación del servidor que los códigos de
-- premio (migration-codigos-premio.sql): ciudad, localidad, fechas, usos
-- totales y por persona, y no se combina con Arconte / Referido.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Requiere migration-codigos-premio.sql. Es seguro volver a ejecutarlo.
-- =========================================================================

alter table public.promo_codes
  add column if not exists auto_apply boolean not null default false;

-- Un Saldo 403 no puede ser automático (se canjea a mano).
alter table public.promo_codes drop constraint if exists promo_codes_auto_not_saldo;
alter table public.promo_codes
  add constraint promo_codes_auto_not_saldo check (not (auto_apply and kind = 'saldo'));

-- Promociones automáticas vigentes en una ciudad, para mostrarlas y
-- aplicarlas solas. availableForMe = false si esta persona ya la usó.
create or replace function public.get_auto_promos(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_out jsonb := '[]'::jsonb;
  c public.promo_codes;
  v_reason text;
begin
  for c in
    select * from public.promo_codes
     where auto_apply
       and active
       and kind <> 'saldo'
       and (event_id is null or event_id = p_event_id)
       and (starts_at is null or starts_at <= now())
       and (expires_at is null or expires_at > now())
     order by created_at
  loop
    -- Sin usuario (visitante) solo se revisan los topes generales.
    v_reason := public.promo_block_reason(c, auth.uid(), p_event_id, null);
    if v_reason is not null and v_reason <> 'PROMO_ALREADY_USED' then
      continue;   -- agotada, fuera de fecha, etc.
    end if;
    v_out := v_out || jsonb_build_object(
      'code', c.code,
      'kind', c.kind,
      'value', c.value,
      'tierIds', to_jsonb(c.tier_ids),
      'expiresAt', c.expires_at,
      'availableForMe', v_reason is null
    );
  end loop;
  return v_out;
end;
$$;

revoke all on function public.get_auto_promos(uuid) from public;
grant execute on function public.get_auto_promos(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

-- =========================================================================
-- ROLLBACK
-- drop function if exists public.get_auto_promos(uuid);
-- alter table public.promo_codes drop constraint if exists promo_codes_auto_not_saldo;
-- alter table public.promo_codes drop column if exists auto_apply;
-- =========================================================================
