-- =========================================================================
-- AJUSTES DE SEGURIDAD Y ESTABILIDAD (revisión del 11 de octubre)
--
-- 1) lookup_access_request: cualquiera (sin iniciar sesión) podía escribir
--    un correo, Instagram o teléfono y ver nombre, correo, Instagram, estado
--    y código de otra persona. La web ya no la usa (ahora "Consultar estado"
--    manda el resultado al correo), así que se cierra.
-- 2) force_pending_qr_on_insert: se le fija el search_path (aviso de
--    seguridad de Supabase).
-- 3) Cron de envíos y de notify-tick: a veces tardan más de 5 s y la base
--    los daba por "timeout". Se les da hasta 60 s.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 1)
revoke all on function public.lookup_access_request(text) from public, anon, authenticated;

-- 2)
alter function public.force_pending_qr_on_insert() set search_path = public;

-- 3)
do $$
declare
  j record;
begin
  for j in
    select jobid, command from cron.job
     where jobname in ('notify-tick', 'process-broadcast-queue-hourly')
       and command not like '%timeout_milliseconds%'
  loop
    perform cron.alter_job(
      j.jobid,
      command := regexp_replace(j.command, 'body := ''\{\}''::jsonb', 'body := ''{}''::jsonb,
      timeout_milliseconds := 60000')
    );
  end loop;
exception when others then
  raise notice 'No se pudo ajustar el cron: %', sqlerrm;
end;
$$;

-- =========================================================================
-- ROLLBACK
-- grant execute on function public.lookup_access_request(text) to anon, authenticated;
-- =========================================================================
