-- Lista de espera por ciudad ("Sala de espera").
-- King la activa/desactiva y escribe el título, el mensaje, el puesto
-- inicial, el total y cuántos segundos dura (máx. 60). En la web es solo
-- una animación: la fila avanza sola y al terminar se abre el formulario
-- de "Solicitar acceso". No bloquea solicitudes en el servidor.
--
-- waiting_room = {
--   "enabled": true,
--   "title": "NO CIERRES ESTA PÁGINA",
--   "message": "Próximamente podrás solicitar acceso.",
--   "position": 37,
--   "total": 100,
--   "seconds": 45
-- }
--
-- Se puede correr aunque ya hayas corrido la versión anterior: quita el
-- bloqueo de solicitudes que tenía esa versión.

alter table public.events add column if not exists waiting_room jsonb;

drop trigger if exists trg_enforce_waiting_room on public.access_requests;
drop function if exists public.enforce_waiting_room();
