/**
 * 403 — Exclusive & Mysterious Event Portal
 * Red & Dark Theme with Gold Accents, Interactive Sound, Glowing Cursor & Multi-phase Flow
 */

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MysticBackground } from './components/MysticBackground';
import { FilmGrainOverlay } from './components/FilmGrainOverlay';
import { BootLoader } from './components/BootLoader';
import { Header } from './components/Header';
import { WhatsAppButton } from './components/WhatsAppButton';
import { SelectEventView } from './views/SelectEventView';
import { SoulsAtTheDoor } from './components/SoulsAtTheDoor';
import { HomeView } from './views/HomeView';
import { TEASER_MODE } from './utils/homeMode';
// Solo para el evento UNCENSORED: se carga aparte para no pesar en las demás ciudades.
const UncensoredView = lazy(() => import('./views/UncensoredView').then(m => ({ default: m.UncensoredView })));
// Estas 2 solo hacen falta después de un click (nadie las ve en la
// primera pantalla) — se difieren igual que los dashboards y el blog,
// para que el paquete que sí hay que descargar de entrada sea más chico.
const RequestAccessView = lazy(() => import('./views/RequestAccessView').then(m => ({ default: m.RequestAccessView })));
const WaitingRoomView = lazy(() => import('./views/WaitingRoomView').then(m => ({ default: m.WaitingRoomView })));
const DlocalGoConfirmView = lazy(() => import('./views/DlocalGoConfirmView').then(m => ({ default: m.DlocalGoConfirmView })));
const LoginView = lazy(() => import('./views/LoginView').then(m => ({ default: m.LoginView })));
const ForgotPasswordView = lazy(() => import('./views/ForgotPasswordView').then(m => ({ default: m.ForgotPasswordView })));
const ResetPasswordView = lazy(() => import('./views/ResetPasswordView').then(m => ({ default: m.ResetPasswordView })));
// Vistas menos frecuentes (dashboards, blog, legales) — se cargan solo
// cuando alguien de verdad las visita, no en la carga inicial del sitio.
// Esto baja bastante el peso del bundle que descarga todo el mundo solo
// para ver la home.
const GuestDashboard = lazy(() => import('./views/GuestDashboard').then(m => ({ default: m.GuestDashboard })));
const PromoterDashboard = lazy(() => import('./views/PromoterDashboard').then(m => ({ default: m.PromoterDashboard })));
const AboutView = lazy(() => import('./views/AboutView').then(m => ({ default: m.AboutView })));
const BlogListView = lazy(() => import('./views/BlogListView').then(m => ({ default: m.BlogListView })));
const BlogPostView = lazy(() => import('./views/BlogPostView').then(m => ({ default: m.BlogPostView })));
const PrivacyView = lazy(() => import('./views/PrivacyView').then(m => ({ default: m.PrivacyView })));
const TermsView = lazy(() => import('./views/TermsView').then(m => ({ default: m.TermsView })));
const RefundsView = lazy(() => import('./views/RefundsView').then(m => ({ default: m.RefundsView })));
import { LegalFooterBar } from './components/LegalFooterBar';
import { UserAccount, ScreenView, EventConfig } from './types';
import { getCurrentUser, getEventConfig, getEventConfigById, signOutUser } from './utils/api';
import { applyCitySeo, applyHomeSeo, applyAboutSeo, applyBlogListSeo, applyBlogPostSeo } from './utils/seo';
import { supabase } from './utils/supabaseClient';
import { sound } from './utils/soundEngine';
import { isCitySoldOut } from './utils/citySoldOut';

// Lee el slug de la ciudad desde la URL, ej: "/ibarra" -> "ibarra".
// La raíz "/" (sin slug) es el selector de ciudades.
function slugFromPathname(pathname: string): string {
  return pathname.replace(/^\/+|\/+$/g, '').split('/')[0] ?? '';
}

export default function App() {
  const [currentUser, setLocalCurrentUser] = useState<UserAccount | null>(null);
  const [eventConfig, setEventConfig] = useState<EventConfig | null>(null);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [isBooting, setIsBooting] = useState(true);
  const [currentScreen, setCurrentScreen] = useState<ScreenView>('select-event');
  const [blogSlug, setBlogSlug] = useState<string>('');

  // Carga el evento correspondiente al slug actual de la URL (o el selector
  // de ciudades si no hay slug / el evento no existe / no está habilitado).
  // Devuelve la config cargada (o null) para que quien la llame sepa si
  // hay o no un evento activo, sin depender del timing del estado de React.
  const loadFromPathname = async (pathname: string): Promise<EventConfig | null> => {
    const cleanPath = pathname.replace(/^\/+|\/+$/g, '');
    const segments = cleanPath.split('/');

    // Páginas fijas, sin relación a ninguna ciudad: Conócenos y Blog.
    if (cleanPath === 'nosotros') {
      setCurrentScreen('about');
      window.history.replaceState({ screen: 'about' }, '', '/nosotros');
      applyAboutSeo();
      return null;
    }
    if (cleanPath === 'blog') {
      setCurrentScreen('blog');
      window.history.replaceState({ screen: 'blog' }, '', '/blog');
      applyBlogListSeo();
      return null;
    }
    if (segments[0] === 'blog' && segments[1]) {
      setBlogSlug(segments[1]);
      setCurrentScreen('blog-post');
      window.history.replaceState({ screen: 'blog-post', blogSlug: segments[1] }, '', `/blog/${segments[1]}`);
      applyBlogPostSeo(segments[1]);
      return null;
    }
    // Regreso del pago con tarjeta (dLocal Go): no es una ciudad. Se deja la
    // URL tal cual (trae ?purchaseId=…) y la pantalla la pone el arranque.
    if (cleanPath === 'pago-confirmado') {
      setCurrentScreen('dlocalgo-confirm');
      return null;
    }
    // Páginas legales — también fijas, sin relación a ninguna ciudad.
    if (cleanPath === 'privacidad') {
      setCurrentScreen('privacy');
      window.history.replaceState({ screen: 'privacy' }, '', '/privacidad');
      return null;
    }
    if (cleanPath === 'terminos') {
      setCurrentScreen('terms');
      window.history.replaceState({ screen: 'terms' }, '', '/terminos');
      return null;
    }
    if (cleanPath === 'reembolsos') {
      setCurrentScreen('refunds');
      window.history.replaceState({ screen: 'refunds' }, '', '/reembolsos');
      return null;
    }
    // Acá cae el link del correo de "olvidé mi contraseña" (Supabase manda
    // al usuario de vuelta aquí, con el token de recuperación en el hash de
    // la URL — supabase-js ya lo detecta solo al inicializar el cliente).
    if (cleanPath === 'reset-password') {
      setCurrentScreen('reset-password');
      // Limpia el token de recuperación de la URL visible una vez que
      // supabase-js ya lo leyó (queda solo la ruta, sin el hash).
      window.history.replaceState({ screen: 'reset-password' }, '', '/reset-password');
      return null;
    }

    const slug = segments[0] ?? '';

    if (!slug) {
      // Se conserva solo el enlace de la puerta secreta (/?puerta=403); la
      // portada lo lee al montarse y luego lo quita de la URL.
      const keepSecret = new URLSearchParams(window.location.search).get('puerta') === '403';
      // El inicio es la portada nueva (con ciudades y Galería).
      if (TEASER_MODE && !keepSecret) {
        window.location.replace('/');
        return null;
      }
      setEventConfig(null);
      setCurrentScreen('select-event');
      window.history.replaceState({ screen: 'select-event' }, '', keepSecret ? '/?puerta=403' : '/');
      applyHomeSeo();
      return null;
    }

    const config = await getEventConfig(slug);

    if (!config || config.status !== 'open') {
      if (TEASER_MODE) {
        window.location.replace('/');
        return null;
      }
      setNotice(
        config && config.status !== 'open'
          ? `${config.city} — este evento aún no está disponible.`
          : 'No encontramos ese evento.'
      );
      setEventConfig(null);
      setCurrentScreen('select-event');
      window.history.replaceState({ screen: 'select-event' }, '', '/');
      applyHomeSeo();
      return null;
    }

    setNotice(undefined);
    setEventConfig(config);
    setCurrentScreen('home');
    applyCitySeo(config);
    // Guardamos el slug junto con la pantalla: así, al volver con "Atrás",
    // sabemos si seguimos en el mismo evento (solo cambiar de pantalla) o
    // si hay que recargar la config de otro evento distinto.
    window.history.replaceState({ screen: 'home', slug }, '', pathname);
    return config;
  };

  // Carga inicial: sesión actual + evento según la URL
  useEffect(() => {
    let isMounted = true;

    // Duración mínima de la pantalla de carga: si los datos llegan más
    // rápido que esto, igual esperamos, porque si no el giro de la máscara
    // ni se alcanza a ver (parpadeo de medio segundo se ve como un bug, no
    // como un efecto). Si los datos tardan más que esto, no se agrega
    // espera extra — se libera en cuanto ambos terminen.
    const minDuration = new Promise<void>(resolve => setTimeout(resolve, 1800));

    const bootstrap = async () => {
      try {
        const [user, config] = await Promise.all([
          getCurrentUser(),
          loadFromPathname(window.location.pathname),
          minDuration,
        ]).then(([u, c]) => [u, c] as const);
        if (!isMounted) return;

        // Si ya tienes sesión pero es de OTRA ciudad distinta a la que
        // estás viendo, no te mostramos su panel — cerramos esa sesión
        // para que entres con la cuenta correcta desde aquí.
        if (user && config && user.eventId && user.eventId !== config.id) {
          await signOutUser();
          setLocalCurrentUser(null);
        } else {
          setLocalCurrentUser(user);
          if (user && config) {
            setCurrentScreen(user.role === 'promoter' ? 'promoter-dashboard' : 'guest-dashboard');
          }
        }

        // dLocal Go te manda de vuelta a esta ruta exacta después de pagar
        // con tarjeta (autenticación 3DS) — sin importar en qué pantalla
        // estabas antes, hay que mostrar la confirmación del pago.
        if (window.location.pathname.replace(/\/+$/, '') === '/pago-confirmado') {
          // Carga la ciudad de la cuenta para que "Ir a mi cuenta" funcione.
          if (user?.eventId) {
            const cfg = await getEventConfigById(user.eventId);
            if (isMounted && cfg) {
              setEventConfig(cfg);
              applyCitySeo(cfg);
            }
          }
          setCurrentScreen('dlocalgo-confirm');
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (isMounted) setIsBooting(false);
      }
    };

    bootstrap();

    // Botón atrás/adelante del navegador:
    // - Si el estado guardado trae una "screen" para el MISMO evento en el
    //   que ya estás, solo cambiamos de pantalla (sin recargar el evento,
    //   sin reiniciar la máscara).
    // - Si no hay estado, o el slug cambió (otra ciudad), recargamos con
    //   loadFromPathname como antes.
    const handlePopState = (e: PopStateEvent) => {
      const state = e.state as { screen?: ScreenView; slug?: string; blogSlug?: string } | null;
      const currentSlug = slugFromPathname(window.location.pathname);

      if (state?.screen && (!state.slug || state.slug === currentSlug)) {
        if (state.blogSlug) setBlogSlug(state.blogSlug);
        setCurrentScreen(state.screen);
        return;
      }

      loadFromPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);

    // Mantener sincronizado el usuario si la sesión cambia (ej. cierre en otra pestaña)
    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!session) {
        setLocalCurrentUser(null);
      }
    });

    return () => {
      isMounted = false;
      window.removeEventListener('popstate', handlePopState);
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Handle ambient sound on first user gesture
  useEffect(() => {
    const handleFirstGesture = () => {
      // Si el mismo click ya disparó la canción propia de una ciudad (o
      // el ambiente genérico) desde un manejador más específico, no lo
      // pisamos con el paisaje sonoro genérico.
      if (!sound.isSoundActive()) {
        sound.startAmbient();
      }
      window.removeEventListener('click', handleFirstGesture);
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };

    window.addEventListener('click', handleFirstGesture);
    window.addEventListener('pointerdown', handleFirstGesture);
    window.addEventListener('touchstart', handleFirstGesture);
    window.addEventListener('keydown', handleFirstGesture);

    return () => {
      window.removeEventListener('click', handleFirstGesture);
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  // Pantallas con URL propia (no dependen de ninguna ciudad) — Conócenos y
  // Blog necesitan ruta real para que Google pueda indexarlas y la gente
  // pueda compartir/guardar el enlace directo.
  const FIXED_SCREEN_PATHS: Partial<Record<ScreenView, string>> = {
    about: '/nosotros',
    blog: '/blog',
    privacy: '/privacidad',
    terms: '/terminos',
    refunds: '/reembolsos',
  };

  // Si la ciudad pasa a SOLD OUT con alguien en "Solicitar acceso" (o
  // vuelve ahí con "Atrás"), se le lleva a Acceder.
  useEffect(() => {
    if (currentScreen === 'request-access' && isCitySoldOut(eventConfig)) setCurrentScreen('login');
  }, [currentScreen, eventConfig]);

  const waitingRoomOn = !!eventConfig?.waitingRoom?.enabled;

  const handleNavigate = (screen: ScreenView) => {
    // Empuja un escalón en el historial del navegador por cada cambio de
    // pantalla (Inicio -> Solicitar acceso -> Login, etc.), sin cambiar la
    // URL visible. Así "Atrás" retrocede una pantalla a la vez dentro del
    // mismo evento, en vez de saltar directo al selector de ciudades.
    // Ciudad SOLD OUT: ya no se reciben solicitudes — va directo a Acceder.
    if (screen === 'request-access' && isCitySoldOut(eventConfig)) screen = 'login';
    const fixedPath = FIXED_SCREEN_PATHS[screen];
    const path = fixedPath ?? window.location.pathname;
    window.history.pushState({ screen, slug: fixedPath ? undefined : eventConfig?.slug }, '', path);
    setCurrentScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (screen === 'about') applyAboutSeo();
    if (screen === 'blog') applyBlogListSeo();
  };

  // Abrir un artículo del blog — URL propia /blog/:slug para que cada
  // artículo también sea indexable individualmente.
  const handleOpenBlogPost = (slug: string) => {
    window.history.pushState({ screen: 'blog-post', blogSlug: slug }, '', `/blog/${slug}`);
    setBlogSlug(slug);
    setCurrentScreen('blog-post');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    applyBlogPostSeo(slug);
  };

  // Desde el selector de ciudades: entra a la URL propia de esa ciudad
  // (ej. /medellin) y carga su configuración.
  const handleSelectEvent = (slug: string) => {
    window.history.pushState({ screen: 'home', slug }, '', `/${slug}`);
    setIsBooting(true);
    loadFromPathname(`/${slug}`)
      .then(async config => {
        // Si tenías sesión de otra ciudad, no te la dejamos puesta al
        // entrar a esta — evita mostrar el panel de una cuenta que no
        // corresponde a la ciudad que estás viendo ahora.
        if (config && currentUser?.eventId && currentUser.eventId !== config.id) {
          await signOutUser();
          setLocalCurrentUser(null);
        }
      })
      .finally(() => setIsBooting(false));
  };

  const handleLoginSuccess = (user: UserAccount) => {
    setLocalCurrentUser(user);
    if (user.role === 'promoter') {
      handleNavigate('promoter-dashboard');
    } else {
      handleNavigate('guest-dashboard');
    }
  };

  const handleLogout = async () => {
    await signOutUser();
    setLocalCurrentUser(null);
    handleNavigate('home');
  };

  // Botón "Cambiar de ciudad": manda al selector, empujando un escalón de
  // historial para que "Atrás" desde ahí regrese a donde estabas.
  const handleSwitchEvent = () => {
    window.history.pushState({ screen: 'select-event' }, '', '/');
    setEventConfig(null);
    setNotice(undefined);
    setCurrentScreen('select-event');
    applyHomeSeo();
  };

  if (isBooting) {
    return <BootLoader show={isBooting} />;
  }

  return (
    <div className="relative min-h-screen bg-[#050203] text-stone-100 font-sans selection:bg-wine selection:text-cream">

      {/* Fondo elegante de la marca — se oculta en
          UNCENSORED, que tiene su propia identidad visual (negro
          absoluto, sin partículas de otro tema compitiendo). */}
      {eventConfig?.slug !== 'uncensored' && <MysticBackground />}
      {eventConfig?.slug !== 'uncensored' && <FilmGrainOverlay />}

      {/* Main App Container */}
      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Global Navigation Header — se muestra en todas las pantallas,
            EXCEPTO en UNCENSORED, que tiene su propio nav completo
            (logo, "403 × DVOID", "EL CONCEPTO", "SOLICITAR ACCESO"). */}
        {eventConfig?.slug !== 'uncensored' && (
          <Header
            currentUser={currentUser}
            currentScreen={currentScreen}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            onSwitchEvent={handleSwitchEvent}
            currentEventIcon={eventConfig?.icon}
          />
        )}

        {/* View Transitions */}
        <main className="flex-1">
          <Suspense fallback={<BootLoader show={true} />}>
          <AnimatePresence mode="wait">
            {currentScreen === 'select-event' && (
              <motion.div
                key="screen-select-event"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35 }}
              >
                <SelectEventView onSelectEvent={handleSelectEvent} notice={notice} />
              </motion.div>
            )}

            {currentScreen === 'home' && eventConfig && (
              <motion.div
                key="screen-home"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35 }}
              >
                {eventConfig.slug === 'uncensored' ? (
                  <UncensoredView eventConfig={eventConfig} onNavigate={handleNavigate} onSwitchEvent={handleSwitchEvent} />
                ) : (
                  <HomeView
                    eventConfig={eventConfig}
                    onNavigate={handleNavigate}
                  />
                )}
                <SoulsAtTheDoor eventId={eventConfig.id} targetDate={eventConfig.targetDate} />
              </motion.div>
            )}

            {currentScreen === 'request-access' && eventConfig && !isCitySoldOut(eventConfig) && (
              <motion.div
                key="screen-request-access"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                {/* Sala de espera (King → Lista de espera): animación de
                   máx. 1 min y luego el formulario. Se espera una sola vez
                   por visita. */}
                {waitingRoomOn && eventConfig.waitingRoom ? (
                  <WaitingRoomView
                    city={eventConfig.city}
                    room={eventConfig.waitingRoom}
                    onNavigate={handleNavigate}
                    onOpen={() =>
                      setEventConfig(c =>
                        c && c.waitingRoom ? { ...c, waitingRoom: { ...c.waitingRoom, enabled: false } } : c
                      )
                    }
                  />
                ) : (
                  <RequestAccessView
                    onNavigate={handleNavigate}
                    defaultCity={eventConfig.city}
                    eventId={eventConfig.id}
                    minAge={eventConfig.minAge}
                    isUncensored={eventConfig.slug === 'uncensored'}
                    soldOutPercent={eventConfig.soldOutPercent}
                  />
                )}
              </motion.div>
            )}

            {currentScreen === 'login' && (
              <motion.div
                key="screen-login"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <LoginView
                  onNavigate={handleNavigate}
                  onLoginSuccess={handleLoginSuccess}
                  eventId={eventConfig?.id}
                  isUncensored={eventConfig?.slug === 'uncensored'}
                  onSwitchEvent={handleSwitchEvent}
                  soldOut={isCitySoldOut(eventConfig)}
                />
              </motion.div>
            )}

            {currentScreen === 'forgot-password' && (
              <motion.div
                key="screen-forgot-password"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <ForgotPasswordView onNavigate={handleNavigate} />
              </motion.div>
            )}

            {currentScreen === 'reset-password' && (
              <motion.div
                key="screen-reset-password"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <ResetPasswordView onNavigate={handleNavigate} />
              </motion.div>
            )}

            {currentScreen === 'guest-dashboard' && currentUser && eventConfig && (
              <motion.div
                key="screen-guest-dashboard"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <GuestDashboard
                  currentUser={currentUser}
                  eventConfig={eventConfig}
                  onNavigate={handleNavigate}
                  onUserUpdated={setLocalCurrentUser}
                  onSwitchEvent={handleSwitchEvent}
                />
              </motion.div>
            )}

            {currentScreen === 'promoter-dashboard' && currentUser && eventConfig && (
              <motion.div
                key="screen-promoter-dashboard"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <PromoterDashboard
                  currentUser={currentUser}
                  eventConfig={eventConfig}
                  onNavigate={handleNavigate}
                  onUserUpdated={setLocalCurrentUser}
                />
              </motion.div>
            )}

            {currentScreen === 'about' && (
              <motion.div
                key="screen-about"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <AboutView onNavigate={handleNavigate} onSelectEvent={handleSelectEvent} />
              </motion.div>
            )}

            {currentScreen === 'blog' && (
              <motion.div
                key="screen-blog"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <BlogListView onNavigate={handleNavigate} onOpenPost={handleOpenBlogPost} />
              </motion.div>
            )}

            {currentScreen === 'blog-post' && (
              <motion.div
                key="screen-blog-post"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <BlogPostView slug={blogSlug} onNavigate={handleNavigate} onOpenPost={handleOpenBlogPost} />
              </motion.div>
            )}

            {currentScreen === 'privacy' && (
              <motion.div
                key="screen-privacy"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <PrivacyView onNavigate={handleNavigate} />
              </motion.div>
            )}

            {currentScreen === 'terms' && (
              <motion.div
                key="screen-terms"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <TermsView onNavigate={handleNavigate} />
              </motion.div>
            )}

            {currentScreen === 'refunds' && (
              <motion.div
                key="screen-refunds"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <RefundsView onNavigate={handleNavigate} />
              </motion.div>
            )}

            {currentScreen === 'dlocalgo-confirm' && (
              <motion.div
                key="screen-dlocalgo-confirm"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >
                <DlocalGoConfirmView
                  onNavigate={screen => {
                    // Sale de /pago-confirmado a la URL de su ciudad.
                    if (eventConfig) window.history.replaceState({ screen, slug: eventConfig.slug }, '', `/${eventConfig.slug}`);
                    handleNavigate(screen);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
          </Suspense>
        </main>

        {/* Footer legal — presente en todas las páginas, discreto pero
            siempre legible (nunca sr-only). */}
        <LegalFooterBar onNavigate={handleNavigate} />
      </div>

      {/* Botón flotante de soporte por WhatsApp — visible en toda la app.
          En formularios, en celular se oculta para no tapar los campos
          (el soporte sigue a mano en el footer). */}
      <WhatsAppButton
        hideOnMobile={['request-access', 'login', 'forgot-password', 'reset-password'].includes(currentScreen)}
      />
    </div>
  );
}
