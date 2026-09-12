-- =========================================================================
-- Migración: pago por transferencia (Banco Pichincha) + aprobación admin
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- Es seguro volver a ejecutarlo.
-- =========================================================================

-- 1) Nueva columna: banco desde el que el comprador dice transferir
alter table public.purchased_tickets
  add column if not exists transfer_bank text check (transfer_bank in ('pichincha','otro'));

-- 2) El estado ahora nace en verificación, no en válido
alter table public.purchased_tickets
  alter column status set default 'pending_verification';

alter table public.purchased_tickets
  drop constraint if exists purchased_tickets_status_check;

alter table public.purchased_tickets
  add constraint purchased_tickets_status_check
  check (status in ('pending_verification','valid','used','rejected'));

-- 3) Permite que el admin (king403) actualice el estado del ticket
--    (antes no existía policy de UPDATE para purchased_tickets)
drop policy if exists "tickets_update_admin" on public.purchased_tickets;
create policy "tickets_update_admin" on public.purchased_tickets for update
  using (public.is_admin())
  with check (public.is_admin());

-- 4) La comisión del promotor solo se acredita cuando el admin aprueba
--    la compra (status pasa a 'valid'), no en el momento del insert,
--    porque antes de aprobar la transferencia la compra no es real todavía.
drop trigger if exists trg_apply_commission on public.purchased_tickets;

create trigger trg_apply_commission
  after update of status on public.purchased_tickets
  for each row
  when (new.status = 'valid' and old.status is distinct from 'valid')
  execute function public.apply_promoter_commission();

-- =========================================================================
-- Fin de la migración.
-- =========================================================================
