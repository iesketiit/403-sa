-- =========================================================================
-- Evita que el mismo correo mande solicitudes duplicadas para el mismo
-- evento (protección básica anti-bot / anti-spam del formulario público).
--
-- Importante: si tú ELIMINAS esa solicitud desde King (borrar, no solo
-- rechazar), la fila desaparece por completo — y esta misma persona puede
-- volver a solicitar sin ningún problema, exactamente como pediste.
-- Si solo la RECHAZAS (sin borrarla), la fila se queda, y por eso no podrá
-- volver a solicitar hasta que la elimines.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

create or replace function public.submit_access_request(
  p_full_name text,
  p_city text,
  p_email text,
  p_phone text,
  p_instagram text,
  p_tiktok text,
  p_event_id uuid default null
)
returns public.access_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  new_row public.access_requests;
  existing_id uuid;
begin
  -- ¿Ya existe una solicitud (pendiente, aprobada o rechazada) con este
  -- mismo correo para este mismo evento? Si la respuesta es sí, no se
  -- crea una nueva — se corta ahí. Solo desaparece si un admin la borra.
  select id into existing_id
    from public.access_requests
    where lower(email) = lower(p_email)
      and event_id is not distinct from p_event_id
    limit 1;

  if existing_id is not null then
    raise exception 'DUPLICATE_REQUEST' using errcode = 'P0001';
  end if;

  insert into public.access_requests (full_name, city, email, phone, instagram, tiktok, status, event_id)
  values (p_full_name, p_city, p_email, p_phone, p_instagram, p_tiktok, 'pending', p_event_id)
  returning * into new_row;

  return new_row;
end;
$$;

grant execute on function public.submit_access_request(text, text, text, text, text, text, uuid) to anon, authenticated;

-- =========================================================================
-- Fin de la migración.
-- =========================================================================
