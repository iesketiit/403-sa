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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isEnvivo ? (
      <Suspense fallback={null}>
        <EnvivoView />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
