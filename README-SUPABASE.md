# 403 — Configuración de Supabase (backend real)

Este proyecto ya NO usa localStorage como base de datos falsa: ahora usa
**Supabase** (Postgres + Auth) de verdad. Sigue estos pasos una sola vez.

## 1. Ejecutar el esquema de base de datos

1. Entra a tu proyecto en https://supabase.com/dashboard
2. Ve a **SQL Editor → New query**
3. Copia y pega **todo** el contenido de `supabase/schema.sql`
4. Click en **Run**

Esto crea las tablas (`profiles`, `access_requests`, `promoter_courtesies`,
`purchased_tickets`, `event_config`), las políticas de seguridad (RLS) y las
funciones necesarias. Es seguro volver a ejecutarlo si algo falla.

## 2. Crear tu primer administrador (a mano, una sola vez)

Antes de tener `king403` funcionando necesitas UN admin inicial:

1. Ve a **Authentication → Users → Add user** (crea el usuario con email +
   contraseña, marca "Auto Confirm User")
2. Copia el UUID del usuario recién creado
3. Ve a **SQL Editor** y ejecuta (reemplaza los valores):

```sql
insert into public.profiles (id, full_name, email, role, invitation_code)
values ('EL-UUID-QUE-COPIASTE', 'Tu Nombre', 'tu-correo@ejemplo.com', 'admin', 'ADMIN-MASTER-0001');
```

Con esta cuenta ya puedes entrar a **king403** y desde ahí crear el resto de
administradores y promotores (sin volver a tocar SQL).

## 3. Desplegar la Edge Function (para que king403 pueda crear usuarios)

Necesitas tener instalado el [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
supabase login
supabase link --project-ref zhklyoykeiizsxuvrnzq
supabase functions deploy admin-create-user
```

Luego define el secreto de la función (**nunca** lo pongas en el código ni
lo subas a git):

```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=tu_clave_secreta_aqui
```

`SUPABASE_URL` y `SUPABASE_ANON_KEY` ya están disponibles automáticamente
dentro de toda Edge Function de tu proyecto, no hace falta configurarlos.

## 4. Variables de entorno del sitio (frontend)

El archivo `.env` ya viene con la URL y la **publishable key** (segura de
exponer en el navegador). No necesitas tocar nada para desarrollo local:

```
VITE_SUPABASE_URL="https://zhklyoykeiizsxuvrnzq.supabase.co"
VITE_SUPABASE_ANON_KEY="sb_publishable_..."
```

Si despliegas en Vercel/Netlify, agrega esas mismas dos variables en la
configuración de entorno del proyecto.

## 5. Flujo de usuarios, resumido

- **Invitado**: llena el formulario en "Solicitar Acceso" → queda en
  `access_requests` con estado `pending`.
- **Admin (desde king403)**: aprueba o rechaza. Al aprobar se genera un
  código de invitación único.
- **Invitado**: entra a "Activar Invitación" en el sitio principal, pone su
  correo (el mismo de la solicitud), crea una contraseña y su código →
  se crea su cuenta real de Supabase Auth + su perfil `guest`.
- **Promotor**: desde su panel emite "cortesías" (invitados pre-aprobados
  con código ya generado, sin pasar por revisión de admin).
- **Admin/Promotor nuevos**: se crean exclusivamente desde **king403**
  (usa la Edge Function con permisos elevados, nunca expuestos al navegador).

## 6. El "panel test" fue eliminado

`AdminQuickPanel.tsx` (el botón "PANEL TEST" del header) fue eliminado. Todo
lo que hacía —aprobar accesos, revelar ubicación, revelar "qué encontrarás"—
ahora vive en el proyecto separado **king403**.
