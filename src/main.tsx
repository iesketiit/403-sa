import {StrictMode, Suspense, lazy} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { printConsoleSecret } from './utils/consoleSecret';

printConsoleSecret();

// /envivo (acceso en vivo el día del evento) es una página aparte y liviana:
// no carga fondos animados, cursor ni sonido del resto de la web.
const EnvivoView = lazy(() => import('./views/EnvivoView'));
const isEnvivo = window.location.pathname.replace(/\/+$/, '') === '/envivo';
// /galeria y /galeria/<álbum>: fotos públicas para ver y descargar.
const GalleryView = lazy(() => import('./views/GalleryView'));
const isGallery = /^\/galeria(\/|$)/.test(window.location.pathname);

// MODO "PRÓXIMAMENTE": sin ciudades. Todo el sitio muestra el inicio nuevo
// (¿Amantes o amigos?) con un solo botón activo: la Galería. Siguen
// funcionando /galeria, las páginas legales y el regreso del pago con
// tarjeta. Para volver a la web normal con ciudades: TEASER_MODE = false.
const TEASER_MODE = true;
const TeaserView = lazy(() => import('./views/TeaserView'));
const KEEP_PATHS = new Set(['privacidad', 'terminos', 'reembolsos', 'pago-confirmado']);
const firstSegment = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
const isTeaser = TEASER_MODE && !KEEP_PATHS.has(firstSegment);

// Estas páginas no dibujan el cursor propio de la web: mouse normal.
if (isEnvivo || isGallery || isTeaser) document.documentElement.classList.add('native-cursor');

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
      <App />
    )}
  </StrictMode>,
);
