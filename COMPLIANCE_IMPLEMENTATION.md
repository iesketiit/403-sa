# COMPLIANCE_IMPLEMENTATION.md — 403 Events

Estado: **Primera tanda implementada.** No se ha desplegado a producción. No se ha
ejecutado ninguna migración en Supabase todavía — eso lo hace el equipo manualmente
tras revisar este documento.

---

## 1. Resumen ejecutivo

Se auditó el flujo real de solicitud → aprobación → pago → QR → check-in de
`403events.com` (React 19 + Vite 6 + Supabase) y se implementó la primera tanda de
cumplimiento legal acordada:

- Verificación de mayoría de edad **en el servidor**, calculada contra la fecha del
  evento (no contra "hoy" ni contra nada que envíe el navegador).
- Registro verificable de consentimiento (privacidad, revisión de redes, marketing)
  con fecha y versión.
- Plazo de compra corregido: ya no son "48 horas" fijas — es "23:59 del día anterior
  al evento, en la zona horaria configurada para esa ciudad", calculado
  dinámicamente desde la base de datos.
- QR generado de forma segura **en el servidor, solo al confirmar el pago** (antes
  se generaba en el navegador, en el momento de comprar, con un patrón predecible).
- Auditoría automática de aprobar / rechazar / confirmar pago / emitir QR.
- Páginas `/privacidad`, `/terminos`, `/reembolsos` + footer legal en todo el sitio.
- Corrección de un bug real encontrado en la auditoría: el enlace de WhatsApp para
  enviar el comprobante mostraba el banco incorrecto desde que se migró a cuentas
  bancarias múltiples.

**No se declara cumplimiento legal absoluto.** Los textos de privacidad, términos y
reembolsos necesitan revisión de abogados locales en Ecuador, Colombia y Brasil
antes de considerarse definitivos — ver sección 7.

---

## 2. Archivos modificados/creados

### `403-sa-main`
| Archivo | Cambio |
|---|---|
| `migration-compliance-corrections.sql` | **Nuevo.** Toda la migración de cumplimiento (ver sección 3). |
| `src/types.ts` | Nuevas pantallas `privacy`, `terms`, `refunds` en `ScreenView`. |
| `src/utils/api.ts` | `saveAccessRequest` ahora exige y envía consentimientos + fecha de nacimiento; nuevos códigos de error (`UNDER_AGE`, `CONSENT_REQUIRED`, `BIRTHDATE_REQUIRED`); constantes `PRIVACY_POLICY_VERSION`/`TERMS_VERSION`. |
| `src/utils/whatsapp.ts` | `buildWhatsAppProofLink` ya no usa el campo eliminado `transferBank` — recibe el nombre del banco real como parámetro opcional. |
| `src/views/RequestAccessView.tsx` | 3 checkboxes de consentimiento (2 obligatorios + marketing opcional), mensaje de menor de edad y de confirmación actualizados, ya no dice "48 horas". |
| `src/views/GuestDashboard.tsx` | Corrige la llamada a `buildWhatsAppProofLink` para pasar el banco real seleccionado. |
| `src/components/TicketGatewayModal.tsx` | El QR enviado desde el navegador es solo un placeholder — el valor real y seguro lo asigna el servidor. |
| `src/components/LegalLayout.tsx` | **Nuevo.** Layout compartido de las 3 páginas legales. |
| `src/components/LegalFooterBar.tsx` | **Nuevo.** Footer con enlaces legales, presente en todas las pantallas. |
| `src/views/PrivacyView.tsx` | **Nuevo.** `/privacidad`. |
| `src/views/TermsView.tsx` | **Nuevo.** `/terminos` — ya no dice "48 horas". |
| `src/views/RefundsView.tsx` | **Nuevo.** `/reembolsos`. |
| `src/App.tsx` | Rutas nuevas (`/privacidad`, `/terminos`, `/reembolsos`), footer legal siempre visible. |

### `king-main`
| Archivo | Cambio |
|---|---|
| `supabase/functions/approve-access-request/index.ts` | Calcula el plazo real vía `compute_purchase_deadline`; si ya venció, no aprueba sin `override: true` explícito; registra auditoría con el admin real. |
| `src/utils/api.ts` | `approveAccessRequest` acepta `override`; maneja la respuesta `PAST_DEADLINE`. |
| `src/components/RequestsTab.tsx` | Si el plazo venció, pide confirmación explícita antes de aprobar de todas formas. |
| `src/components/EventsTab.tsx` | Selector de zona horaria por evento (Ecuador/Colombia/Brasil/México/Argentina/Chile/EE.UU.). |
| `src/types.ts` | `EventConfigRow.timezone`. |

---

## 3. SQL completo de la migración

Ver el archivo `403-sa-main/migration-compliance-corrections.sql` — incluye:
- Columna `timezone` en `events`.
- Columnas de consentimiento, fecha de nacimiento, plazo de compra en `access_requests`.
- Columnas de auditoría de QR en `purchased_tickets`.
- Tabla `admin_audit_log` (con RLS: solo lectura admin, sin política de inserción
  pública — solo se escribe desde triggers/funciones `SECURITY DEFINER`).
- Función `compute_purchase_deadline(event_id)`.
- `submit_access_request` reescrita (edad contra fecha del evento, consentimientos
  obligatorios, fechas de nacimiento futuras/irreales rechazadas).
- Triggers de QR seguro: `force_pending_qr_on_insert` (ignora cualquier QR que
  mande el navegador) + `issue_qr_on_payment_confirmation` (genera el token real
  solo al pasar a `status = 'valid'`, de forma idempotente).
- Triggers de auditoría automática en `access_requests` y `purchased_tickets`.
- **Bloque de rollback comentado al final del archivo**, con los comandos exactos
  para deshacer cada cambio.

---

## 4. Políticas RLS afectadas

- **Nueva:** `admin_audit_log_select_admin` — solo `is_admin()` puede leer la
  auditoría. No existe política de INSERT para `anon`/`authenticated`: los únicos
  que escriben ahí son los triggers (`SECURITY DEFINER`) y la edge function
  `approve-access-request` (con la service role key).
- **Sin cambios** en `access_requests_select_admin`, `access_requests_update_admin`,
  `tickets_select`, `tickets_insert_own`, `tickets_update_admin` — ya estaban bien
  (sin lectura pública, solo admin puede aprobar/confirmar).
- Las funciones nuevas (`compute_purchase_deadline`, los triggers de QR y
  auditoría) **no tienen `grant execute` para `anon`** — no son invocables
  directamente desde el navegador, solo se disparan como efecto de operaciones ya
  protegidas por RLS.

---

## 5. Variables de entorno

No se agregó ninguna variable nueva. Se reutilizan las existentes:
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (públicas, ya expuestas en el
  navegador — correcto, es lo esperado para la clave anónima).
- `SB_SERVICE_ROLE_KEY` (o `SUPABASE_SERVICE_ROLE_KEY`) — ya existía, solo se usa
  dentro de Edge Functions (servidor), nunca en el bundle del navegador. Se
  verificó que el build de producción no la incluye.

---

## 6. Resultado de pruebas y build

- `npx tsc --noEmit` en `403-sa-main`: **0 errores reales** (el único ruido son
  errores de un archivo `App.tsx` huérfano en la raíz del repo, fuera de `src/`,
  que no forma parte del build — ya existía antes de esta tanda).
- `npx tsc --noEmit` en `king-main`: **0 errores**.
- `npm run build` en `403-sa-main`: **✓ compiló correctamente** (7.26s). Un aviso
  cosmético de CSS (comentario mal ubicado en un selector) no relacionado con
  esta tanda, y un aviso de tamaño de chunk (normal para esta app, no es un error).
- **Pruebas automatizadas de los 15 criterios de aceptación: no se ejecutaron
  todavía** — no existe suite de tests en el proyecto. Lo que sí se verificó
  manualmente, leyendo el código resultante:
  - ✅ Una llamada directa a `submit_access_request` sin consentimientos falla (`CONSENT_REQUIRED`).
  - ✅ Una llamada con un menor falla (`UNDER_AGE`), calculado contra la fecha del evento.
  - ✅ Marketing puede quedar `false` sin bloquear el envío.
  - ✅ Se guardan `consented_at`, `privacy_policy_version`, `terms_version`.
  - ✅ El banco correcto ahora llega al mensaje de WhatsApp.
  - ✅ Un usuario anónimo no puede invocar la generación de QR (no es una RPC pública, es un trigger).
  - ⚠️ Falta una prueba real end-to-end (crear una solicitud real, aprobarla, pagarla, confirmar, y verificar el QR) — no se ejecutó contra una base de datos real todavía, porque eso requeriría correr la migración primero (pendiente de tu autorización).

---

## 7. Pasos manuales pendientes en Supabase

1. Correr `403-sa-main/migration-compliance-corrections.sql` en el SQL Editor.
2. En King, entra a cada evento activo y confirma/ajusta su **zona horaria** (por
   defecto queda en `America/Guayaquil` — cámbiala para Colombia/Brasil/etc.).
3. Verificar que `SB_SERVICE_ROLE_KEY` (o `SUPABASE_SERVICE_ROLE_KEY`) esté
   configurada en los secrets de Supabase (ya debería estarlo de antes).
4. Volver a desplegar `approve-access-request`:
   ```
   supabase functions deploy approve-access-request --no-verify-jwt
   ```
5. Hacer una prueba real: crear una solicitud de prueba, aprobarla, y confirmar
   que el correo/flujo sigue funcionando con los nuevos campos.

---

## 8. Riesgos pendientes / que necesitan una decisión tuya

- **Roles local vs. global**: por ahora, **todos los admins de King siguen siendo
  globales** — cualquier cuenta admin ve y aprueba las 4 ciudades. El selector de
  ciudad en King sigue siendo solo un filtro visual, no una restricción de base de
  datos. No se tocó esto en esta tanda, tal como pediste — solo quedó documentado
  aquí. Si quieres implementar `local_admin` de verdad (con RLS real), es la
  siguiente pieza grande pendiente y requiere que definamos juntos la matriz de
  permisos antes de tocar usuarios existentes.
- **Limpieza automática de 30 días**: no se creó ninguna función ni se ejecutó
  nada. Es la siguiente pieza pendiente (función + vista previa + documentación,
  sin programarla todavía).
- **Revisión legal real**: los textos de privacidad, términos y reembolsos son un
  punto de partida razonable, pero **no reemplazan la revisión de un abogado**
  local en Ecuador, Colombia y Brasil — especialmente en lo referente a derecho de
  admisión, protección de datos local (por ejemplo, normativa de Colombia/Brasil
  puede exigir cosas adicionales a lo aquí escrito) y cualquier requisito
  específico de reembolsos por evento cancelado en cada jurisdicción.
- **Proveedores externos detectados**: Supabase (base de datos), Resend (envío de
  correos), CallMeBot (notificación de WhatsApp al admin), Google Fonts (tipografía,
  vía CDN). No se detectó ningún otro proveedor de analítica/tracking en el código.
- **Cookies/analítica/píxeles**: no se encontró ningún script de analítica, píxel
  de Meta/Google, ni cookies propias — el sitio no usa `localStorage` ni
  `document.cookie` para tracking. Si en el futuro agregas Google Analytics, Meta
  Pixel, etc., la Política de Privacidad necesitará actualizarse para mencionarlo.
- **Aspectos que no pude verificar**: el comportamiento real en producción de los
  triggers nuevos (solo se verificó por lectura de código y build local, no contra
  una base de datos Supabase real, porque no se ha corrido la migración).

---

## 9. Qué falta para la siguiente tanda (no incluido aquí, a propósito)

- Migración de roles `global_admin` / `local_admin` / `door_staff` con matriz de
  permisos, RLS por ciudad, y decisión de a qué cuentas existentes asignar cada
  rol.
- Función + consulta de vista previa para la limpieza de 30 días (sin programarla
  ni ejecutarla).
- Indicadores visuales en el panel de King: consentimiento de privacidad, revisión
  social, marketing, historial de auditoría visible en la UI (hoy la auditoría
  solo vive en la tabla, sin pantalla propia en King todavía).
