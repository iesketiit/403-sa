---
name: estandares-codigo
description: "Estándares de código TypeScript/React para 403-sa, 403puerta y king (nombres, tipos, async/await y manejo de errores, prácticas de React y organización de archivos) que hay que seguir al escribir o revisar código."
---
<!-- Adaptado de everything-claude-code (Affaan Mustafa), licencia MIT — https://github.com/affaan-m/everything-claude-code -->

# Estándares de código: React 19 + Vite + Supabase

Aplica a los tres repos: **403-sa** (sitio público del evento), **403puerta** (app de ingreso en la puerta) y **king** (panel de administración). Los tres son SPA con React 19, Vite 6, TypeScript ~5.8, Tailwind CSS v4 y Supabase JS v2 en el navegador, desplegadas en Vercel. No hay Next.js, ni SSR, ni rutas de API.

## Antes de escribir

- **Inspecciona primero.** Lee el archivo que vas a tocar, sus imports y un componente vecino, y copia su estilo.
- **No inventes nada.** Antes de usar un archivo, tabla, columna, RPC o Edge Function, búscalo en `src/`, `supabase/`, `sql/` y, en 403-sa, también en `schema.sql`. Si no existe, dilo y propónlo; no lo des por hecho.
- **Conserva el diseño y la lógica existentes.** Haz cambios mínimos y no refactorices lo que no te pidieron.
- **Entrega código completo:** nada de `// TODO: implementar` ni `...` en lugar de código real.
- Principios: código legible antes que ingenioso (KISS); extrae solo lo que de verdad se repite (DRY); no construyas para casos hipotéticos (YAGNI).

## Estructura real

```
src/
├── App.tsx              # raíz; 403-sa enruta con history.pushState + popstate (no hay router)
├── main.tsx
├── types.ts             # tipos de dominio compartidos, en un solo archivo
├── components/          # componentes; en king, las pestañas *Tab.tsx
├── views/               # pantallas completas (casi todas *View.tsx)
├── hooks/               # solo 403puerta (useDoor.ts); en 403-sa y king los hooks viven en utils/
├── data/                # solo 403-sa: contenido estático (blogPosts.ts, sponsors.ts)
└── utils/
    ├── supabaseClient.ts   # cliente único con la anon/publishable key
    ├── api.ts              # funciones que hablan con Supabase (king: reexporta utils/api/*.ts)
    └── __tests__/          # pruebas Vitest *.test.ts
supabase/functions/<nombre>/index.ts   # Edge Functions (Deno), con utilidades en _shared/ (403-sa y king)
sql/migrations/migration-*.sql         # se corren a mano en el SQL Editor (403puerta: supabase/*.sql)
```

- Componentes: `PascalCase.tsx` con **export nombrado** (`export const X: React.FC<Props>` o `export function X`). Para cargarlos con `lazy`, 403-sa y king usan `lazy(() => import('./views/FinanceView').then(m => ({ default: m.FinanceView })))`.
- Hooks: `useAlgo.ts`. Utilidades: `camelCase.ts`. Tipos de dominio en `src/types.ts`; las props y el estado de formularios, junto al componente.
- Las consultas nuevas van en `utils/api.ts` (o en el archivo de `utils/api/` que corresponda en king), no sueltas dentro del JSX.
- Hay utilidades repetidas entre repos (`stripSpaces`, `formatMoney`) y no son un paquete compartido: si corriges una, revisa las otras copias. En 403-sa, los posts de `src/data/blogPosts.ts` también están copiados en `scripts/generate-seo-pages.mjs`.

## Nombres

- Identificadores en inglés; comentarios y textos de UI en español, como ya está en los repos.
- Nombres descriptivos (`searchQuery`, no `q`; `totalRevenue`, no `x`). Las letras sueltas solo en lambdas cortas (`prev.map(p => ...)`).
- Funciones con verbo + sustantivo: `getManagedUsers`, `approvePurchase`, `doorCheckIn`, `formatMoney`, `stripSpaces`.
- Manejadores `handleX` dentro del componente y props `onX` hacia afuera (`handleApprove`, `onChange`).
- Booleanos que se lean como sí o no: `loading`, `online`, `isCourtesy`, `hasCityLanding`.
- Constantes con su unidad en el nombre, nada de números mágicos: `BACKUP_EVERY_MS = 5 * 60 * 1000`.
- La base usa `snake_case` y la app `camelCase`: convierte en un mapper (`toStaff`, `mapUserRow`).

## Tipos

- `npm run lint` corre `tsc --noEmit`. king y 403puerta usan `strict`; 403-sa no, pero escribe como si lo usara. Además, 403-sa no tiene `@types/react` instalado, así que ahí `tsc` no detecta errores en props ni en hooks de React: revísalos a mano.
- Usa uniones literales para estados y veredictos (`EntryKind`, `CheckInResultCode`), no `string` sueltos.
- Evita `any` en props, estado y en lo que devuelven las funciones de `api.ts`. Como no hay tipos generados de Supabase, la fila cruda puede entrar como `any`, pero solo dentro del mapper:

```ts
// La fila llega en snake_case y sin tipos: el `any` no sale de aquí.
const toStaff = (row: any): DoorStaffProfile => ({
  id: row.id,
  fullName: row.full_name,
  email: row.email,
  role: row.role === 'admin' ? 'admin' : 'door_staff',
  eventId: row.event_id ?? undefined,
  city: row.events?.city ?? undefined,
});
```

- Para imports que solo traen tipos, usa `import type { RealtimeChannel } from '@supabase/supabase-js'`.

## Async/await y errores

- supabase-js **no lanza** en errores de consulta: revisa siempre `error` en `{ data, error }`.
- Las funciones de `api.ts` no lanzan: devuelven `{ data?, error? }` o `{ success, error? }` con un mensaje en español listo para mostrar. En código nuevo no tragues el error (`if (error) return []` hace que una falla parezca una lista vacía); devuélvelo y muéstralo.
- Si las llamadas son independientes, lánzalas en paralelo, como ya se hace en `PurchasesTab`:

```ts
const [data, upg, cat] = await Promise.all([getPurchases(), getUpgrades(), getTierCatalog()]);
```

- Cuando una Edge Function responde 4xx/5xx, `data` llega en `null` (así que `(data as any)?.error` no sirve) y el cuerpo con `{ error }` viene en `error.context`, un `Response`. 403-sa ya lo lee así en `DlocalGoWidget`:

```ts
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../supabaseClient';
import { stripSpaces } from '../sanitize';

export const resetUserPassword = async (
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> => {
  const { data, error } = await supabase.functions.invoke('admin-reset-password', {
    body: { userId, newPassword: stripSpaces(newPassword) },
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      return { success: false, error: body?.error ?? 'No se pudo cambiar la contraseña.' };
    }
    return { success: false, error: error.message };
  }
  return data?.success ? { success: true } : { success: false, error: data?.error ?? 'No se pudo cambiar la contraseña.' };
};
```

- En un `catch`, trata el error como `unknown`: `e instanceof Error ? e.message : 'Error inesperado'`.
- Si lanzas una promesa sin esperarla a propósito, márcala con `void promesa`. Usa `.catch(() => undefined)` solo cuando el fallo no importa (portapapeles, pantalla completa, wake lock).

## Seguridad en el código

- Al navegador solo llegan variables `VITE_*` (URL de Supabase, anon/publishable key, claves públicas por diseño), y todo lo que lleve ese prefijo queda público en el bundle: nunca le pongas `VITE_` a un secreto. La `service_role` y los secretos de pago viven solo como secretos de las Edge Functions.
- La barrera real es RLS: los filtros en el front son solo comodidad. Lo que necesita privilegios va en el servidor:
  - Una función SQL `security definer` con `set search_path = public`. Se salta RLS, así que valida adentro quién llama (`auth.uid()`) y da `grant execute` solo a quien la necesita.
  - Una **Edge Function** que valide a quien llama antes de crear el cliente con service role: JWT y rol en `profiles` si es un usuario (como `admin-reset-password`), la firma si es un webhook (`resend-webhook`) o un secreto compartido si es un cron.
- En la Edge Function, valida el cuerpo antes de usarlo (campos obligatorios, largo mínimo) y responde `{ error }` con su status; la validación del formulario en el front es solo para la experiencia de uso. Copia el `corsHeaders` y el manejo de `OPTIONS` de una función vecina (las de admin en king toman el origen de `KING_ALLOWED_ORIGIN`).
- No uses `dangerouslySetInnerHTML` con contenido de usuarios (hoy ningún repo lo usa).
- Evita los `console.log` de depuración sueltos y nunca registres tokens, contraseñas ni datos personales. El mensaje de consola de 403-sa (`src/utils/consoleSecret.ts`) es intencional: no lo quites.

## React

### Componentes

```tsx
import React from 'react';
import { Loader2 } from 'lucide-react';

interface SaveButtonProps {
  onClick: () => void;
  busy?: boolean;
  label?: string;
}

export const SaveButton: React.FC<SaveButtonProps> = ({ onClick, busy = false, label = 'Guardar' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={busy}
    className="inline-flex items-center gap-2 rounded-lg px-4 py-2 disabled:opacity-50"
  >
    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
    {label}
  </button>
);
```

- Props tipadas con `interface` y valores por defecto en la desestructuración.
- `type="button"` en todo botón que no envía un formulario.
- Estilos con clases de Tailwind v4 y las clases propias de `index.css` (p. ej. `skeleton-gold` en 403-sa). No metas CSS-in-JS ni librerías de UI nuevas.
- Íconos con `lucide-react`. Animaciones con `motion/react` (solo 403-sa); en efectos intensos respeta `useReducedMotion()`, como en `FlashlightReveal`.
- No agregues dependencias sin preguntar.

### Estado (aquí sí importa la inmutabilidad)

React compara el estado por referencia (`Object.is`): si mutas el objeto o el arreglo y lo vuelves a pasar, no detecta el cambio y no vuelve a renderizar. Crea siempre un valor nuevo:

```ts
setPurchases(prev => prev.map(p => (p.id === id ? data : p))); // reemplazar
setItems(prev => [...prev, item]);                             // agregar
setItems(prev => prev.filter(i => i.id !== id));               // quitar
setForm(prev => ({ ...prev, phone }));                        // editar un campo
setSyncTick(t => t + 1);                                       // depende del valor anterior
```

- `.sort()` y `.reverse()` mutan: copia antes (`[...rows].sort(...)`) si `rows` viene del estado o de las props.
- Los arreglos locales que armas dentro de una función (como `conflicts.push(...)` en `syncPending`) sí se pueden mutar: la regla es para el estado y las props.

### Efectos

- Limpia todo lo que abras: timers, listeners y canales Realtime (`supabase.removeChannel(channel)`).
- No actualices el estado después de desmontar ni con una respuesta vieja. Es el patrón de `useEventLocation`:

```ts
useEffect(() => {
  if (!eventId) return;
  let alive = true;
  supabase.rpc('get_event_location', { p_event_id: eventId }).then(({ data, error }) => {
    if (!alive) return;
    setLoc(error ? null : (data as LocationResult));
  });
  return () => {
    alive = false;
  };
}, [eventId]);
```

- Declara las dependencias completas. Si un callback cambia en cada render, guárdalo en un ref (`cbRef.current = onChange`, como en `useRealtimeRefresh`) en lugar de omitirlo.

### Renderizado y rendimiento

- Usa `&&` para casos simples, pero con números compara: `{items.length > 0 && <List />}`, porque `{items.length && <List />}` pinta un `0` cuando la lista está vacía. Si hay más de dos ramas, usa un return temprano o un objeto de mapeo en lugar de ternarios anidados.
- Carga con `lazy` + `Suspense` las pantallas o pestañas pesadas, como en el `App.tsx` de 403-sa y king.
- Usa `useMemo`/`useCallback` cuando el cálculo es caro o la función es dependencia de un efecto (como en `useDoor`), no por costumbre.
- En consultas nuevas, selecciona solo las columnas que usas: `.select('id, full_name, email, role, event_id, events:event_id(city)')`.

## Comentarios

- En español y explicando el **porqué**, como ya hace el código: "Comprobante en bucket privado: se abre la pestaña primero (evita el bloqueo de ventanas emergentes) y luego se le pone el enlace firmado."
- No narres lo obvio (`// suma 1`).
- Las migraciones SQL empiezan con un encabezado: qué hacen y `Requiere: ...` si dependen de otra.

## Pruebas (Vitest)

- Van en `src/utils/__tests__/<modulo>.test.ts` y las descripciones dicen en español qué comportamiento cuidan.
- Prioriza la lógica pura (dinero, saneo de texto, caché sin internet). No hay meta de cobertura: prueba lo que se rompería sin avisar. No hay jsdom ni Testing Library, así que probar componentes requiere dependencias nuevas: pregunta antes.

```ts
import { describe, expect, it } from 'vitest';
import { formatMoney } from '../money';

describe('formatMoney', () => {
  it('siempre agrega el código de moneda para no confundir pesos con dólares', () => {
    expect(formatMoney(80000, 'COP')).toMatch(/ COP$/);
  });
});
```

## Señales de alerta al revisar

- Funciones o componentes enormes (el `EventsTab` de king pasa de 2 500 líneas): no los hagas crecer más; pon el código nuevo en una subfunción o subcomponente aparte y no reescribas el resto sin que te lo pidan.
- Anidamiento profundo: usa returns tempranos (`if (!data) return;`).
- Números mágicos, `any` fuera del mapper, errores de Supabase ignorados o estado mutado.
- Secretos, `service_role` o logs con datos personales en `src/`.

## Antes de dar algo por terminado

Corre lo mismo que la CI en el repo que tocaste y reporta el resultado:

```bash
npm run lint    # tsc --noEmit
npm test        # vitest run
npm run build
```

No despliegues (Vercel, `supabase functions deploy`), no corras migraciones y no borres datos ni archivos sin autorización explícita.
