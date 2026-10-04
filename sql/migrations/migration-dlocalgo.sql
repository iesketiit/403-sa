-- =========================================================================
-- Reemplazo de Payphone por dLocal Go — columnas nuevas en
-- purchased_tickets para guardar la referencia del pago con tarjeta.
--
-- No se toca ni se borra `payphone_transaction_id` — esa columna se queda
-- para no perder el historial de compras viejas hechas con Payphone.
--
-- dlocalgo_order_id:       el order_id que NOSOTROS generamos y le
--                          mandamos a dLocal Go al crear el pago (distinto
--                          en cada intento). Es lo único que usamos para
--                          volver a preguntarle a dLocal Go el estado real
--                          de un pago — nunca confiamos en lo que mande
--                          el navegador de vuelta.
-- dlocalgo_checkout_token: el merchant_checkout_token que dLocal Go
--                          devuelve al crear el pago; lo necesita el
--                          SmartFields SDK en el navegador para mostrar
--                          el formulario de tarjeta.
-- dlocalgo_payment_id:     el ID del pago ("DP-xxxx") que dLocal Go
--                          asigna, una vez que existe.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run
-- =========================================================================

alter table public.purchased_tickets
  add column if not exists dlocalgo_order_id text,
  add column if not exists dlocalgo_checkout_token text,
  add column if not exists dlocalgo_payment_id text;

-- =========================================================================
-- ROLLBACK
--
-- alter table public.purchased_tickets
--   drop column if exists dlocalgo_order_id,
--   drop column if exists dlocalgo_checkout_token,
--   drop column if exists dlocalgo_payment_id;
-- =========================================================================
