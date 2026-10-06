-- =========================================================================
-- PLAZO DE COMPRA: 5 DÍAS PARA TODOS LOS APROBADOS
--
-- Las aprobaciones nuevas ya guardan 5 días (approve-access-request). Pero
-- las solicitudes aprobadas ANTES de esa regla quedaron con el plazo
-- general del evento (23:59 del 30 de octubre), y eso es lo que se ve en la
-- cuenta regresiva de la web, en King y en los correos.
--
-- Este archivo deja a todos con 5 días (hora del evento, hasta las 23:59):
--   - Aprobados hace MENOS de 5 días: vence a los 5 días de su aprobación.
--   - Aprobados hace MÁS de 5 días: 5 días contados desde HOY (para no
--     cortarle de golpe el acceso a nadie).
--   - Nunca después del plazo general del evento.
--   - No toca a quien tenga una excepción de plazo dada desde King.
-- Solo ACORTA plazos; nunca alarga uno que ya era menor.
--
-- Ejecutar en: Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Al terminar muestra cuántas solicitudes se ajustaron.
-- =========================================================================

with nuevos as (
  select
    ar.id,
    least(
      coalesce(public.compute_purchase_deadline(ar.event_id), 'infinity'::timestamptz),
      (
        (
          (
            case
              when coalesce(ar.approved_at, now()) + interval '5 days' > now()
                then coalesce(ar.approved_at, now()) + interval '5 days'
              else now() + interval '5 days'
            end
          ) at time zone coalesce(e.timezone, 'America/Guayaquil')
        )::date + time '23:59:59'
      ) at time zone coalesce(e.timezone, 'America/Guayaquil')
    ) as plazo
  from public.access_requests ar
  left join public.events e on e.id = ar.event_id
  where ar.status = 'approved'
    and ar.deadline_override_by is null
),
cambiados as (
  update public.access_requests ar
     set purchase_deadline = n.plazo,
         -- Para que el recordatorio de "vence mañana" salga con la fecha nueva.
         deadline_reminder_sent_at = null
    from nuevos n
   where ar.id = n.id
     and (ar.purchase_deadline is null or ar.purchase_deadline > n.plazo)
  returning ar.id
)
select count(*) as solicitudes_ajustadas_a_5_dias from cambiados;
