-- Agrega columna companion2: datos del SEGUNDO acompañante, solo aplica
-- cuando una compra es de 3 entradas (quantity = 3). El primer acompañante
-- sigue usando la columna "companion" que ya existía.
alter table public.purchased_tickets
  add column if not exists companion2 jsonb;

-- ROLLBACK (si hace falta deshacer este cambio):
-- alter table public.purchased_tickets drop column if exists companion2;
