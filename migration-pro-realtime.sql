-- =========================================================================
-- APROVECHAR SUPABASE PRO — cambios en vivo
--
--   1) King en tiempo real: compras, comprobantes, mejoras y lista de
--      espera se avisan solas a King (Compras y Ventas se actualizan sin
--      tocar "Actualizar"). Cada admin solo recibe lo que su RLS le deja ver.
--   2) Puerta sincronizada: canal PRIVADO "puerta403-sync" por el que cada
--      celular de la puerta avisa a los demás de cada ingreso. Solo pueden
--      usarlo cuentas de staff de puerta o admin.
--   3) Lista de espera: se revisa cada 5 minutos (antes 15).
--
-- Requisitos: migration-transferencias-v2.sql, migration-ventas-v3.sql y
-- migration-puerta-v2.sql ya corridos.
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 1) Tablas que avisan cambios en vivo
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['purchased_tickets', 'ticket_upgrades', 'tier_waitlist'] loop
    if to_regclass('public.' || t) is not null
       and not exists (
         select 1 from pg_publication_tables
          where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
       ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- 2) Canal privado de la puerta
drop policy if exists "puerta403_sync_read" on realtime.messages;
create policy "puerta403_sync_read" on realtime.messages
  for select to authenticated
  using (realtime.topic() = 'puerta403-sync' and public.is_door_staff_or_admin());

drop policy if exists "puerta403_sync_write" on realtime.messages;
create policy "puerta403_sync_write" on realtime.messages
  for insert to authenticated
  with check (realtime.topic() = 'puerta403-sync' and public.is_door_staff_or_admin());

-- 3) Lista de espera cada 5 minutos (si ya programaste el aviso automático)
do $$
declare
  j record;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid, command into j from cron.job where jobname = 'process-waitlist' limit 1;
    if j.jobid is not null then
      perform cron.unschedule(j.jobid);
      perform cron.schedule('process-waitlist', '*/5 * * * *', j.command);
    end if;
  end if;
end;
$$;

-- =========================================================================
-- ROLLBACK
--
-- alter publication supabase_realtime drop table public.purchased_tickets, public.ticket_upgrades, public.tier_waitlist;
-- drop policy if exists "puerta403_sync_read" on realtime.messages;
-- drop policy if exists "puerta403_sync_write" on realtime.messages;
-- =========================================================================
