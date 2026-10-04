# Migraciones SQL

Scripts que se corren a mano en el **SQL Editor de Supabase** (proyecto
compartido `zhklyoykeiizsxuvrnzq`). Ordenados por la fecha en que se agregaron
al repositorio. Varias llegaron el mismo día en un solo commit, así que dentro
de una misma fecha el orden es alfabético y no garantiza dependencias: revisa
el encabezado de cada archivo ("Requiere: ...") antes de correrlo en una base
nueva.

> Antes vivían en la raíz del repo; se movieron aquí sin cambiar su nombre,
> así que los comentarios del código que los mencionan siguen siendo válidos.

| Fecha | Archivo | Qué hace |
|---|---|---|
| 2026-09-12 | [`migration-compliance-corrections.sql`](migration-compliance-corrections.sql) | Cumplimiento legal — 403 Events LLC (versión corregida) |
| 2026-09-12 | [`migration-duplicate-check-card-fix.sql`](migration-duplicate-check-card-fix.sql) | La protección contra doble-click (bloquea una compra "igual" dentro de |
| 2026-09-12 | [`migration-event-icon-and-delete.sql`](migration-event-icon-and-delete.sql) | Migración: ícono por ciudad + permitir eliminar un evento |
| 2026-09-12 | [`migration-local-roles-deadline-retention.sql`](migration-local-roles-deadline-retention.sql) | Segunda tanda de cumplimiento — 403 Events |
| 2026-09-12 | [`migration-multi-event.sql`](migration-multi-event.sql) | Migración: soporte multi-evento (varias ciudades al mismo tiempo) |
| 2026-09-12 | [`migration-pago-transferencia.sql`](migration-pago-transferencia.sql) | Migración: pago por transferencia (Banco Pichincha) + aprobación admin |
| 2026-09-12 | [`migration-payphone-transaction-id.sql`](migration-payphone-transaction-id.sql) | Guarda el ID de transacción que da Payphone en cada compra pagada con |
| 2026-09-12 | [`migration-prevent-duplicate-requests.sql`](migration-prevent-duplicate-requests.sql) | Evita que el mismo correo mande solicitudes duplicadas para el mismo |
| 2026-09-12 | [`migration-profile-event-lock.sql`](migration-profile-event-lock.sql) | Vincula cada cuenta de invitado a la ciudad para la que fue aprobado, |
| 2026-09-12 | [`migration-request-promoter-code.sql`](migration-request-promoter-code.sql) | Código de Arconte opcional en la SOLICITUD de acceso (antes solo |
| 2026-09-12 | [`migration-uncensored-event.sql`](migration-uncensored-event.sql) | Dos cosas nuevas, ninguna toca lo que ya existe: |
| 2026-09-13 | [`migration-referred-by-promoter-code.sql`](migration-referred-by-promoter-code.sql) | Aplicar automáticamente el 10% de descuento de Arconte en la COMPRA |
| 2026-09-13 | [`migration-server-side-request-confirmation.sql`](migration-server-side-request-confirmation.sql) | El correo de "solicitud recibida" dejaba de mandarse cuando el |
| 2026-09-15 | [`migration-admin-courtesy.sql`](migration-admin-courtesy.sql) | Cortesías enviadas por un ADMIN (no por un Arconte/promotor) — para |
| 2026-09-15 | [`migration-finanzas-403.sql`](migration-finanzas-403.sql) | FINANZAS 403 — esquema completo |
| 2026-09-18 | [`migration-courtesy-quantity.sql`](migration-courtesy-quantity.sql) | Agrega la cantidad de entradas (1 a 4) a las cortesías de admin. |
| 2026-09-18 | [`migration-dlocalgo.sql`](migration-dlocalgo.sql) | Reemplazo de Payphone por dLocal Go — columnas nuevas en |
| 2026-09-19 | [`migration-referral-program.sql`](migration-referral-program.sql) | Programa de Referidos — separado del programa de Arcontes/Promotores. |
| 2026-09-24 | [`migration-city-blog-uncensored-style.sql`](migration-city-blog-uncensored-style.sql) | Estilo "Uncensored" para el blog de ciudad: dos campos nuevos por post. |
| 2026-09-24 | [`migration-city-landing-templates.sql`](migration-city-landing-templates.sql) | Plantillas de la página pública de cada ciudad (Main Event / Secret Session). |
| 2026-09-24 | [`migration-companion2.sql`](migration-companion2.sql) | Agrega columna companion2: datos del SEGUNDO acompañante, solo aplica |
| 2026-09-24 | [`migration-maps-lineup-blog.sql`](migration-maps-lineup-blog.sql) | 1) Coordenadas reales (lat/lng) para los botones de Google Maps / Apple |
| 2026-09-24 | [`migration-purchase-urgency.sql`](migration-purchase-urgency.sql) | Plazo de compra propio del invitado (para la cuenta regresiva de su panel). |
| 2026-09-26 | [`migration-deadline-pause-after-purchase.sql`](migration-deadline-pause-after-purchase.sql) | "Pausar el contador" al comprar: el plazo personal de compra (5 días) solo |
| 2026-09-26 | [`migration-qr-individual.sql`](migration-qr-individual.sql) | QR INDIVIDUAL: cada persona con su propia entrada y su propio QR. |
| 2026-09-26 | [`migration-transferencias-v2.sql`](migration-transferencias-v2.sql) | TRANSFERENCIAS v2 |
| 2026-09-27 | [`migration-pro-realtime.sql`](migration-pro-realtime.sql) | APROVECHAR SUPABASE PRO — cambios en vivo |
| 2026-09-27 | [`migration-ventas-v3.sql`](migration-ventas-v3.sql) | VENTAS v3 |
| 2026-09-28 | [`migration-experiencia-403.sql`](migration-experiencia-403.sql) | EXPERIENCIA 403 |
| 2026-09-28 | [`migration-seguridad-precios.sql`](migration-seguridad-precios.sql) | SEGURIDAD DE PRECIOS |
| 2026-09-29 | [`migration-codigos-premio.sql`](migration-codigos-premio.sql) | CÓDIGOS DE PREMIO (se crean en King -> "Códigos") |
| 2026-09-30 | [`migration-promo-automatica.sql`](migration-promo-automatica.sql) | PROMOCIONES AUTOMÁTICAS (sin código) |
| 2026-10-04 | [`migration-ubicacion-protegida.sql`](migration-ubicacion-protegida.sql) | UBICACIÓN SECRETA PROTEGIDA |
