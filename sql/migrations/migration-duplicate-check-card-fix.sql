-- =========================================================================
-- La protección contra doble-click (bloquea una compra "igual" dentro de
-- 2 minutos) trataba cualquier intento de pago con tarjeta abandonado
-- como si fuera una compra real pendiente — bloqueando reintentos
-- legítimos después de un pago con tarjeta que nunca se completó.
--
-- Ahora, un intento de tarjeta sin cuenta bancaria asociada (o sea, que
-- nunca fue una transferencia) no cuenta para esta protección. Una
-- transferencia pendiente real (con cuenta bancaria elegida) sigue
-- protegida igual que antes.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

create or replace function public.prevent_duplicate_purchase()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.purchased_tickets
    where buyer_email = new.buyer_email
      and ticket_tier = new.ticket_tier
      and quantity = new.quantity
      and total_price = new.total_price
      and purchase_date > now() - interval '2 minutes'
      and (
        status = 'valid'
        or (status = 'pending_verification' and bank_account_id is not null)
      )
  ) then
    raise exception 'DUPLICATE_PURCHASE_DETECTED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- =========================================================================
-- ROLLBACK
--
-- (pide la versión anterior exacta de la función para revertir)
-- =========================================================================
