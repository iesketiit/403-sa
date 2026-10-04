-- =========================================================================
-- Guarda el ID de transacción que da Payphone en cada compra pagada con
-- tarjeta — sirve para rastrear/reconciliar pagos si algún día hay que
-- revisar una transacción específica con soporte de Payphone.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

alter table public.purchased_tickets
  add column if not exists payphone_transaction_id text;

-- =========================================================================
-- ROLLBACK
--
-- alter table public.purchased_tickets drop column if exists payphone_transaction_id;
-- =========================================================================
