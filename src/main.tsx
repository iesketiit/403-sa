import {StrictMode, Suspense, lazy} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import { printConsoleSecret } from './utils/consoleSecret';
import { TEASER_MODE } from './utils/homeMode';

printConsoleSecret();

// /envivo (acceso en vivo el día del evento) es una página aparte y liviana:
// no carga fondos animados, cursor ni sonido del resto de la web.
const EnvivoView = lazy(() => import('./views/EnvivoView'));
const isEnvivo = window.location.pathname.replace(/\/+$/, '') === '/envivo';
// /galeria y /galeria/<álbum>: fotos públicas para ver y descargar.
const GalleryView = lazy(() => import('./views/GalleryView'));
// La web completa (ciudades, cuentas, compras) se descarga solo cuando hace
// falta: la portada no la espera.
const App = lazy(() => import('./App.tsx'));
const isGallery = /^\/galeria(\/|$)/.test(window.location.pathname);

// PORTADA "Tu amante o tu amigo": es el inicio (/). Muestra las ciudades
// activas (las abiertas llevan a su página; las de "Próximamente" salen
// como "Abre pronto") y el botón de la Galería. Las páginas de cada ciudad
// (/ibarra…), cuentas, legales y pagos siguen en la web completa.
// Para volver al selector de ciudades de antes: TEASER_MODE = false
// (src/utils/homeMode.ts).
const TeaserView = lazy(() => import('./views/TeaserView'));
const isRoot = window.location.pathname.replace(/\/+$/, '') === '';
const isTeaser = TEASER_MODE && isRoot && new URLSearchParams(window.location.search).get('puerta') !== '403';

// Estas páginas no dibujan el cursor propio de la web: mouse normal.

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isEnvivo ? (
      <Suspense fallback={null}>
        <EnvivoView />
      </Suspense>
    ) : isGallery ? (
      <Suspense fallback={null}>
        <GalleryView />
      </Suspense>
    )  : isTeaser ? (
      <Suspense fallback={<div style={{ minHeight: '100vh', background: '#050203' }} />}>
        <TeaserView />
      </Suspense>
    ) : (
      <Suspense fallback={<div style={{ minHeight: '100vh', background: '#050203' }} />}>
        <App />
      </Suspense>
    )}
  </StrictMode>,
);
