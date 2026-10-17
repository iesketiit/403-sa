-- Lista de espera por ciudad ("Sala de espera").
-- King la activa/desactiva y escribe el texto y el puesto a mano.
-- Mientras está activa, la web muestra la sala de espera en vez del
-- formulario de "Solicitar acceso", y el servidor tampoco acepta
-- solicitudes nuevas de esa ciudad (salvo con código de Arconte/Referido
-- si "allowCodes" está activo, o si la crea un admin desde King).
--
-- waiting_room = {
--   "enabled": true,
--   "title": "NO CIERRES ESTA PÁGINA",
--   "message": "Próximamente podrás solicitar acceso.",
--   "position": 37,
--   "total": 100,
--   "allowCodes": true
-- }

alter table public.events add column if not exists waiting_room jsonb;

create or replace function public.enforce_waiting_room()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room jsonb;
begin
  if new.event_id is null or public.is_admin() then
    return new;
  end if;

  select waiting_room into v_room from public.events where id = new.event_id;

  if coalesce((v_room->>'enabled')::boolean, false) then
    if coalesce((v_room->>'allowCodes')::boolean, true)
       and (coalesce(trim(new.promoter_code_used), '') <> '' or coalesce(trim(new.referral_code_used), '') <> '') then
      return new;
    end if;
    raise exception 'WAITING_ROOM' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_waiting_room on public.access_requests;
create trigger trg_enforce_waiting_room
  before insert on public.access_requests
  for each row execute function public.enforce_waiting_room();
