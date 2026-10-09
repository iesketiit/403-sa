---
name: patrones-frontend
description: Ofrece patrones de React 19 + Vite (composición, hooks propios, estado, rendimiento con React.lazy/Suspense y memo, error boundaries, accesibilidad y animaciones con motion que respetan prefers-reduced-motion) para 403-sa, 403puerta y king; úsala al escribir o revisar componentes React.
---
<!-- Adaptado de everything-claude-code (Affaan Mustafa), licencia MIT — https://github.com/affaan-m/everything-claude-code -->

# Patrones frontend (React 19 + Vite)

Guía para las tres SPA: **403-sa** (sitio público del evento), **403puerta** (check-in en la puerta) y **king** (panel de administración). Stack: React 19, Vite 6, TypeScript ~5.8, Tailwind CSS v4, lucide-react y Supabase JS v2 en el navegador. No hay Next.js, SSR, rutas de API ni router: 403-sa navega con el estado `ScreenView` + `history.pushState` y king cambia de pestaña con un estado `tab`.

## Antes de escribir código

- Inspecciona primero: el componente, `src/types.ts`, `src/utils/api.ts` (en king solo reexporta `src/utils/api/*`) y `src/utils/supabaseClient.ts`. Usa solo archivos, tablas, RPC y Edge Functions que existan (búscalos con grep); no los inventes.
- Respeta el diseño: clases de Tailwind, paleta, fuentes (`font-marcellus`, `font-mono-code`), iconos de lucide-react y textos en español. Cambios mínimos; no reescribas lógica que funciona.
- `motion` (`motion/react`) solo está instalado en **403-sa**. En 403puerta y king usa transiciones de Tailwind; no agregues dependencias (motion, router, Zustand, react-virtual…) sin autorización.
- 403puerta y king compilan con `strict`; escribe código que compile con `strict` en los tres.

## Composición

Componentes pequeños, props tipadas y `children: React.ReactNode` declarado explícitamente. Ejemplo para 403-sa: un marco de modal que recibe el contenido como `children` (hoy cada modal repite su propio marco; no los migres sin que se pida).

```tsx
import React, { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({ isOpen, onClose, title, children }) => {
  const reduce = useReducedMotion();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  // Al abrir, el foco entra al diálogo; al cerrar, vuelve a donde estaba.
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => previous?.focus();
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="overlay"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            onClick={e => e.stopPropagation()}
            onKeyDown={e => e.key === 'Escape' && onClose()}
            initial={{ opacity: 0, scale: reduce ? 1 : 0.95, y: reduce ? 0 : 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.95, y: reduce ? 0 : 15 }}
            className="relative w-full max-w-lg rounded-2xl border border-slate-700/80 bg-black p-6 outline-none"
          >
            <h2 id={titleId} className="font-marcellus text-xl text-slate-100 pr-10">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Cerrar"
              className="absolute top-4 right-4 p-2 rounded-full text-slate-300 hover:text-white focus-visible:ring-2 focus-visible:ring-slate-300">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
```

- La condición va **dentro** de `AnimatePresence`; si el componente hace `if (!isOpen) return null` antes, la animación de salida nunca corre.
- En React 19, `ref` es una prop normal (no hace falta `forwardRef`) y `<MiContexto value={...}>` funciona como provider.
- Componentes compuestos con contexto (`Tabs` + `Tab`) solo cuando de verdad varias piezas comparten estado; si no, props simples.

## Hooks propios

Convenciones que ya existen: `src/hooks/useDoor.ts` en 403puerta (todo el estado vivo de la puerta, expuesto como objeto; su tipo `DoorApi = ReturnType<typeof useDoor>` se pasa como prop a las vistas) y `src/utils/useRealtimeRefresh.ts` en king (Realtime con debounce y `removeChannel` al limpiar). Reutilízalos antes de crear otros.

Carga de datos sin carreras: si cambia la ciudad antes de que llegue la respuesta, la vieja no debe pisar a la nueva. `BotStatusBadges` (king) ya lo hace con una bandera `cancelled`; `SalesTab` todavía no. Ejemplo con `getSalesSnapshot`:

```tsx
useEffect(() => {
  let active = true;
  setLoading(true);
  setError(null);
  getSalesSnapshot(activeEventId)
    .then(data => { if (active) setSnap(data); })
    .catch(() => { if (active) setError('No se pudieron cargar las ventas.'); })
    .finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
}, [activeEventId]);
```

Búsqueda con debounce (generaliza lo que hace `DirectoryView` en 403puerta). `search` debe ser estable y devolver `{ error }` en vez de lanzar, como `doorSearch` de `utils/api.ts`:

```ts
import { useEffect, useState } from 'react';

type Res<T> = { data?: T; error?: string; network?: boolean };

export function useDebouncedSearch<T>(query: string, search: (term: string) => Promise<Res<T[]>>, delay = 300) {
  const [results, setResults] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const term = query.trim();
    setLoading(false);
    if (term.length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const { data, error: err } = await search(term);
      if (!active) return;
      setLoading(false);
      setError(err ?? null);
      setResults(data ?? []);
    }, delay);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, search, delay]);

  return { results, loading, error };
}
```

- Dependencias completas. Si necesitas el callback más reciente sin re-suscribirte, guárdalo en un `ref` (como `useRealtimeRefresh`).
- Todo efecto que crea algo lo limpia: `clearInterval`/`clearTimeout`, `removeEventListener`, `cancelAnimationFrame`, `supabase.removeChannel`, `subscription.unsubscribe()`. `StrictMode` (activo en los tres `main.tsx`) monta los efectos dos veces en desarrollo para delatar cleanups que faltan.
- Intervalos de respaldo solo con la pestaña visible (`document.visibilityState === 'visible'`), como en `SalesTab`.

## Estado

- Primero `useState` local; si dos hermanos lo necesitan, súbelo al padre común. No hay Redux ni Zustand y no hacen falta. `useReducer` para flujos de varios pasos con transiciones relacionadas; Context solo para datos realmente globales como la sesión.
- Lo que se puede calcular a partir de props/estado se calcula en el render (o con `useMemo`), no se copia a otro estado con `useEffect`.
- La base de datos es la fuente de verdad. Ocultar un botón según el rol es solo UX: el permiso real lo imponen RLS, las RPC `SECURITY DEFINER` y las Edge Functions.

## Datos y seguridad en el navegador

- Prefiere las funciones de `utils/api.ts`; si llamas a Supabase directo, maneja siempre `{ data, error }` y muestra un mensaje claro en español. Pide solo las columnas que usas (`select('id, city, ...')`). En `supabase.functions.invoke`, el cuerpo del error viene en `error.context` (un `Response`); `StatusLookupBox` en 403-sa muestra cómo leerlo.
- Al navegador solo llegan las variables `import.meta.env.VITE_*` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`…) y todo lo que va ahí es público. La `service_role` vive únicamente como secreto de las Edge Functions; nunca en el frontend ni en un `.env` con prefijo `VITE_`.
- Lo privilegiado (cobros, cortesías, cambios de estado) va en Edge Functions o RPC `SECURITY DEFINER` con `set search_path`; el cliente solo las invoca.

## Rendimiento

- **Code splitting** con `React.lazy` + `Suspense` para vistas y pestañas pesadas, como ya hacen `App.tsx` (403-sa y king), `DashboardView` (king) y `CityLanding` (403-sa). Con exports con nombre:

```tsx
const SalesTab = lazy(() => import('../components/SalesTab').then(m => ({ default: m.SalesTab })));

<Suspense fallback={<TabFallback />}>
  {tab === 'sales' && <SalesTab activeEventId={activeEventId} />}
</Suspense>
```

- El `fallback` sigue el diseño existente: `<BootLoader show />` y `Skeleton` en 403-sa, `TabFallback`/`bootScreen` en king. Respeta los `manualChunks` de `vite.config.ts` en 403-sa.
- **Memo con criterio**: `useMemo` para derivaciones caras (las `stats` de `SalesTab`, el `filtered` de `EmailsTab`); `useCallback` cuando la función es dependencia de un efecto o va a un hijo con `React.memo`; `React.memo` para filas de listas largas que se re-renderizan sin cambiar. Nunca mutes dentro de `useMemo`: `[...rows].sort(...)`, no `rows.sort(...)` (el `lib` es ES2022, así que `toSorted` no está tipado).
- Listas largas: pagina en el servidor (`.range(desde, hasta)`) o limita resultados antes de pensar en virtualizar.
- Imágenes: en 403-sa usa `SmartImage` (pide la versión optimizada a Supabase y trae `loading="lazy"`).

## Error boundaries

Hoy ninguno de los tres proyectos tiene uno. Si se agrega, sigue siendo un componente de clase en React 19. Úsalo alrededor de los `Suspense` con `lazy`: tras un deploy nuevo en Vercel, un chunk viejo puede fallar al descargarse y, sin boundary, la pantalla queda en blanco.

```tsx
import React, { Component } from 'react';

interface Props { children: React.ReactNode; fallback?: React.ReactNode }
interface State { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return this.props.fallback ?? (
      <div role="alert" className="py-16 text-center text-slate-300">
        <p className="font-marcellus text-sm tracking-widest">Algo falló al cargar esta sección.</p>
        <button type="button" onClick={() => window.location.reload()}
          className="mt-4 px-4 py-2 rounded-xl border border-slate-700 hover:border-slate-400 text-xs uppercase tracking-widest">
          Recargar
        </button>
      </div>
    );
  }
}
```

- No muestres `error.message` al usuario (puede filtrar detalles internos); React 19 ya registra en consola los errores capturados.
- No atrapan errores de handlers ni de código async (`await supabase...`): ahí va `try/catch` o el `{ error }` de Supabase, guardado en estado.

## Accesibilidad

- Botones de solo ícono (la `X` de lucide) con `aria-label` ("Cerrar"); el ícono, `aria-hidden="true"`. Fuera de un submit, `type="button"`.
- Nada de `div` con `onClick` para acciones: `button` o `a`. Si quitas el `outline`, deja un foco visible (`focus-visible:ring-2`, cambio de borde). Un menú o lista propia se maneja con flechas, Enter y Escape, con los roles ARIA que correspondan (`listbox`/`option`).
- Modales: `role="dialog"`, `aria-modal`, `aria-labelledby`, cierre con Escape, foco al abrir y devolución al cerrar (ver `ModalShell`; `FlashlightReveal` ya usa `role="dialog"` + Escape).
- Formularios: `<label htmlFor>` con `useId`; errores con `role="alert"` o `aria-live="polite"` y `aria-invalid` en el campo.
- Siluetas de carga con `aria-hidden` (como `Skeleton`): acompáñalas de un texto `sr-only` ("Cargando…") o `aria-busy` en el contenedor.
- No comuniques solo con color: 403puerta combina color y título ("PASA", "YA INGRESÓ") en `ResultOverlay` con sonido y vibración (`utils/feedback.ts`). Vigila el contraste del texto pequeño (`text-[10px]`, `text-slate-400` sobre negro).

## Animaciones (motion en 403-sa)

- Importa de `motion/react`, no de `framer-motion`. Prefiere animar `opacity` y `transform` (x, y, scale); `height: 'auto'` solo en acordeones cortos, como el de `FaqModal`; evita `top`/`left`.
- Respeta `prefers-reduced-motion` con `useReducedMotion()`, como `MainEventLanding`:

```tsx
const reduce = useReducedMotion();
const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: reduce ? 0 : 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.3 },
  transition: { duration: 0.6, delay: reduce ? 0 : delay },
});

<motion.h2 {...fadeUp(0.1)}>...</motion.h2>
```

- Bucles infinitos (`animate={{ y: [0, 6, 0] }}`) y efectos con `requestAnimationFrame` se desactivan o se calman con `reduce`, y el rAF se cancela en el cleanup (ver `FlashlightReveal`).
- En CSS: `@media (prefers-reduced-motion: reduce)` en `index.css` (como `.skeleton-gold`) o las variantes `motion-safe:` / `motion-reduce:` de Tailwind v4. En king y 403puerta, lo mismo para `animate-pulse` y transiciones.

## Formularios

- Inputs controlados, estado `busy` que deshabilita el botón y mensajes de error en español. La validación del cliente es solo UX: el servidor valida de verdad (RPC o Edge Function).
- Limpia correo y contraseña con `stripSpaces` (403-sa y king: `utils/sanitize.ts`; 403puerta: `utils/api.ts`).
- Nunca renderices HTML que venga de usuarios ni uses `dangerouslySetInnerHTML`; React ya escapa el texto.
- React 19 trae `<form action>` y `useActionState`, pero los proyectos usan `onSubmit` + `useState`: mantén ese estilo salvo que se pida otro.

## Antes de entregar

- En el proyecto tocado: `npm run lint` (`tsc --noEmit`), `npm test` (`vitest run`) y `npm run build`. Reporta cualquier error en vez de ocultarlo. En 403-sa no hay `strict` ni `@types/react`, así que `tsc` no revisa props ni hooks: revisa los tipos a mano (instalar `@types/react` es una dependencia nueva; pide permiso).
- Sin logs de depuración sueltos. El mensaje de consola de 403-sa (`src/utils/consoleSecret.ts`) es intencional: no lo quites.
- Ningún secreto en el código ni en variables `VITE_*`. Revisa el ancho de móvil, el uso con teclado y el movimiento reducido.
- No despliegues en Vercel ni borres archivos, datos o funciones sin autorización explícita.
