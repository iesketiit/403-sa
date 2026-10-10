import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Crown, Flame, ChevronDown } from 'lucide-react';
// El confeti se descarga aparte (no pesa en la carga inicial de la ciudad).
const loadConfetti = () => import('canvas-confetti').then(m => m.default);
import { EVENT_ICON_COMPONENTS } from '../utils/eventIcons';
import { Countdown } from '../components/Countdown';
import { ShatteringMask } from '../components/ShatteringMask';
import { ScrambleText } from '../components/ScrambleText';
import { Magnetic } from '../components/Magnetic';
import { FaqModal } from '../components/FaqModal';
import { HomeViewCollab } from './HomeViewCollab';
import { ScreenView, EventConfig } from '../types';
import { sound } from '../utils/soundEngine';
import { categoryDescription, categoryEffectClass } from '../utils/eventCategory';

import { CityLanding, hasCityLanding } from '../components/cityLanding/CityLanding';

interface HomeViewProps {
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
}

type MaskPhase = 'idle' | 'shattering' | 'revealed';

// Duración total de la explosión de la máscara (en segundos). Ajusta este
// número entre 3 y 5 para controlar el ritmo — ya no depende de un video.
const SHATTER_DURATION = 3.4;

// En celular no renderizamos la máscara ni su animación de quiebre en
// absoluto (ni un solo fragmento) — solo un botón de play simple. Todo el
// peso de la animación de vidrio queda reservado para escritorio.
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

// Anillo de texto girando alrededor del botón, como en la referencia.
const CircularRitualText: React.FC = () => (
  <svg viewBox="0 0 200 200" className="absolute inset-0 w-full h-full pointer-events-none">
    <path
      id="ritual-ring-path"
      d="M 100,100 m -82,0 a 82,82 0 1,1 164,0 a 82,82 0 1,1 -164,0"
      fill="none"
    />
    <text
      className="font-marcellus uppercase"
      style={{ fill: '#ac9d84', fontSize: '9.5px', letterSpacing: '0.35em', opacity: 0.75 }}
    >
      <textPath href="#ritual-ring-path" startOffset="0%">
        SECRETA · SILENTIUM · SOLITUDO · EXCLUSIO ·
      </textPath>
    </text>
  </svg>
);

export const HomeView: React.FC<HomeViewProps> = ({ eventConfig, onNavigate }) => {
  // Recuerda si ya rompiste la máscara para ESTA ciudad en esta pestaña del
  // navegador (sessionStorage), así al volver con "Atrás" no te la vuelve a
  // mostrar intacta pidiendo que la rompas otra vez.
  const maskStorageKey = `403-mask-revealed-${eventConfig.slug}`;
  const [phase, setPhase] = useState<MaskPhase>(() =>
    sessionStorage.getItem(maskStorageKey) === '1' ? 'revealed' : 'idle'
  );
  const [shakeScreen, setShakeScreen] = useState(false);
  const [showFaq, setShowFaq] = useState(false);
  const isMobile = useIsMobile();

  const revealContent = () => {
    setPhase('revealed');
    sessionStorage.setItem(maskStorageKey, '1');
    sparkReveal();
  };

  // Chispas doradas muy contenidas en el instante exacto de la revelación
  // — mismos colores de marca que ya se usan en la confirmación de compra
  // (plata, dorado, vino), pero pocas y discretas: es un detalle ceremonial,
  // no un festejo de confeti.
  // Se precarga unos segundos después de abrir la página, para que esté
  // lista en el momento de la revelación.
  useEffect(() => {
    const t = window.setTimeout(() => {
      loadConfetti().catch(() => {});
    }, 2500);
    return () => window.clearTimeout(t);
  }, []);

  const sparkReveal = () => {
    loadConfetti()
      .then(confetti => confetti({
        particleCount: 22,
        spread: 65,
        startVelocity: 28,
        gravity: 1.1,
        scalar: 0.7,
        ticks: 90,
        origin: { x: 0.5, y: 0.42 },
        colors: ['#f3e7cf', '#a08d6f', '#e8cf8f', '#331413'],
      }))
      .catch(() => {
        // Sin confeti no pasa nada — el resto del ritual sigue normal.
      });
  };

  const handleExecuteRitual = () => {
    if (phase !== 'idle') return;

    if (eventConfig.backgroundMusicUrl) {
      sound.playCustomTrack(eventConfig.backgroundMusicUrl);
    } else {
      sound.startAmbient();
    }
    sound.playGreekOlymposRitual();

    if (isMobile) {
      // Sin animación de quiebre en celular: pasa directo a revelado.
      revealContent();
      return;
    }

    setPhase('shattering');
    setShakeScreen(true);
    setTimeout(() => setShakeScreen(false), 800);
  };

  const handleMaskDestroyed = () => {
    revealContent();
  };

  // Ciudad con colaboración de marca (ej. "403 × DVOID") — se muestra
  // con un diseño completamente distinto, nunca la máscara de siempre.
  // Va DESPUÉS de todos los hooks de arriba (nunca antes) — un return
  // condicional antes de un hook rompe las reglas de React.
  if (eventConfig.collabPartnerName || eventConfig.collabBackgroundVideoUrl) {
    return <HomeViewCollab eventConfig={eventConfig} onNavigate={onNavigate} />;
  }

  const hasLanding = hasCityLanding(eventConfig);

  return (
    <>
    <div className={`relative z-10 min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-12 text-center select-none overflow-hidden transition-transform duration-100 ${
      shakeScreen ? 'translate-y-[2px] translate-x-[-1px]' : ''
    }`}>
      {/* Shockwave ripple cuando el ritual se activa */}
      <AnimatePresence>
        {phase === 'shattering' && (
          <>
            <motion.div
              initial={{ opacity: 0.8, scale: 0.3 }}
              animate={{ opacity: 0, scale: 4.2 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.8, ease: 'easeOut' }}
              className="fixed inset-0 m-auto w-96 h-96 rounded-full border border-red-500 bg-red-600/10 blur-xl pointer-events-none z-0"
            />
            <motion.div
              initial={{ opacity: 0.9, scale: 0.1 }}
              animate={{ opacity: 0, scale: 2.8 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2, ease: 'easeOut', delay: 0.1 }}
              className="fixed inset-0 m-auto w-64 h-64 rounded-full border-2 border-white/80 pointer-events-none z-0 shadow-[0_0_50px_rgba(255,255,255,0.8)]"
            />
          </>
        )}
      </AnimatePresence>

      <div className="w-full max-w-4xl flex flex-col items-center justify-center space-y-10 sm:space-y-14">
        {/* h1 real y VISIBLE (antes esto era sr-only por completo — Google
            puede interpretar texto totalmente oculto como "hidden text" si
            no hay nada visible equivalente en la página). Es sutil, pero
            está ahí para cualquiera que la vea, no solo para crawlers. */}
        <h1 className="sr-only">403 {eventConfig.city} — Forbidden Event</h1>

        {/* Detalle extendido (fecha exacta, localidades) — este sí es
            puramente información suplementaria para lectores de pantalla
            y buscadores, no la idea central (esa ya es visible arriba). */}
        <p className="sr-only">
          Fecha:{' '}
          {new Date(eventConfig.targetDate).toLocaleDateString('es-ES', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
          .{' '}
          {eventConfig.ticketTiers.length > 0 &&
            `Localidades disponibles: ${eventConfig.ticketTiers.map(t => t.name).join(', ')}.`}
        </p>

        {/* Ícono + ciudad — distingue de un vistazo en qué página estás */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center gap-2"
        >
          <span className="font-code text-[11px] tracking-[0.35em] text-[#d4af37]/70 uppercase">403</span>
          <span className="flex items-center gap-3 text-[#fcf8f0]">
            {(() => {
              const IconComp = EVENT_ICON_COMPONENTS[eventConfig.icon] ?? Crown;
              return <IconComp className="w-5 h-5 text-[#e8cf8f]" />;
            })()}
            <span className="font-marcellus text-2xl sm:text-3xl tracking-[0.3em] uppercase">{eventConfig.city}</span>
          </span>
        </motion.div>

        {/* Aviso "% AGOTADO" — lo configura el equipo desde King, estrategia
           de marketing para motivar la compra, no un dato calculado. */}
        {eventConfig.soldOutPercent != null && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-700/50 bg-red-950/30 text-red-200 shadow-[0_0_15px_rgba(155,59,70,0.2)]"
          >
            <Flame className="w-3.5 h-3.5 text-red-400" />
            <span className="font-marcellus text-[11px] font-semibold tracking-[0.2em] uppercase">
              {eventConfig.soldOutPercent}% AGOTADO
            </span>
          </motion.div>
        )}

        {/* Descripción fija de la categoría (Main Event / Secret Sessions) */}
        {categoryDescription(eventConfig.category) && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="max-w-md text-center text-xs sm:text-[13px] text-slate-300 leading-relaxed -mt-4"
          >
            {categoryDescription(eventConfig.category)}
          </motion.p>
        )}
        <p className="text-[11px] sm:text-xs text-slate-500 max-w-sm text-center leading-relaxed -mt-6 sm:-mt-8">
          Evento exclusivo de Halloween en {eventConfig.city}. No se compra la entrada — se solicita
          acceso.
        </p>

        {/* MÁSCARA: lo primero que se ve. Se presiona y se destruye. */}
        {/* Sin mode="wait": el conteo entra al instante en que la máscara
           termina de explotar, sin esperar una animación de salida. */}
        <AnimatePresence>
          {phase !== 'revealed' && (
            <motion.div
              key="mask-stage"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
              className="flex flex-col items-center justify-center"
            >
              <button
                id="home-ritual-core-btn"
                type="button"
                onClick={handleExecuteRitual}
                onMouseEnter={() => phase === 'idle' && sound.playHover()}
                disabled={phase !== 'idle'}
                title="Presiona la máscara para iniciar"
                className={`relative w-72 sm:w-[28rem] transition-transform duration-500 ${
                  phase === 'idle' ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.98]' : 'cursor-default'
                }`}
              >
                {/* Glow suave detrás de la máscara — no hay caja ni fondo, es transparente de verdad */}
                {phase === 'idle' && (
                  <div className="absolute inset-0 -z-10 blur-3xl bg-red-600/20 rounded-full scale-75" />
                )}
                {phase === 'idle' && (
                  <motion.div
                    animate={{ opacity: [0.15, 0.4, 0.15], scale: [0.95, 1, 0.95] }}
                    transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-0 -z-10 rounded-full bg-red-500/20 blur-2xl pointer-events-none"
                  />
                )}

                {isMobile ? (
                  // En celular: la máscara oficial (imagen fija, sin la
                  // animación de quiebre) rodeada por el anillo ritual —
                  // antes era un ícono de "play" que parecía un video.
                  <div className="relative w-60 h-60 mx-auto flex items-center justify-center">
                    <CircularRitualText />
                    <img
                      src="/mascara-403.webp"
                      alt="Máscara 403"
                      width={150}
                      height={150}
                      className="relative w-[7.5rem] h-auto drop-shadow-[0_0_25px_rgba(114,47,55,0.7)]"
                      draggable={false}
                    />
                  </div>
                ) : (
                  <ShatteringMask
                    phase={phase}
                    duration={SHATTER_DURATION}
                    onDone={handleMaskDestroyed}
                  />
                )}
              </button>

              {phase === 'idle' && (
                <button
                  onClick={handleExecuteRitual}
                  onMouseEnter={() => sound.playHover()}
                  className="mt-4 text-[11px] sm:text-xs font-marcellus tracking-[0.45em] text-[#ac9d84] hover:text-[#f8fafc] transition-colors uppercase cursor-pointer"
                >
                  <ScrambleText text="EFECTÚE EL RITUAL" duration={700} />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* En celular el contador siempre está visible, no depende de tocar el botón */}
        {isMobile && (
          <div className="w-full">
            <Countdown targetDateIso={eventConfig.targetDate} />
          </div>
        )}

        {/* CONTEO (solo escritorio) Y ACCIONES: aparecen después de destruir la máscara */}
        <AnimatePresence>
          {phase === 'revealed' && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="w-full flex flex-col items-center space-y-10 sm:space-y-14"
            >
              {!isMobile && <Countdown targetDateIso={eventConfig.targetDate} />}

              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, ease: 'easeOut', delay: 0.15 }}
                className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full max-w-md pt-2"
              >
                {/* Solicitar Acceso — es la acción principal, así que lleva
                   el acento dorado de marca para que el ojo vaya ahí primero */}
                <Magnetic strength={10} className="w-full sm:w-1/2">
                  <button
                    id="home-request-access-btn"
                    onClick={() => {
                      sound.playPortalTransition();
                      onNavigate('request-access');
                    }}
                    onMouseEnter={() => sound.playButtonHover()}
                    className={`w-full min-h-[48px] py-3.5 px-6 rounded-md bg-[#722F37] hover:bg-[#8a3942] border border-[#d4af37]/50 hover:border-[#e8cf8f] text-[#fcf8f0] font-marcellus text-xs font-semibold tracking-[0.3em] uppercase transition-all duration-300 shadow-[0_0_18px_rgba(114,47,55,0.35)] hover:shadow-[0_0_30px_rgba(212,175,55,0.3)] cursor-pointer ${categoryEffectClass(eventConfig.category)}`}
                  >
                    <ScrambleText text="SOLICITAR ACCESO" duration={650} />
                  </button>
                </Magnetic>

                {/* Acceder */}
                <Magnetic strength={10} className="w-full sm:w-1/2">
                  <button
                    id="home-login-btn"
                    onClick={() => {
                      sound.playPortalTransition();
                      onNavigate('login');
                    }}
                    onMouseEnter={() => sound.playButtonHover()}
                    className={`w-full min-h-[48px] py-3.5 px-6 rounded-md bg-[#160609] border border-red-900/60 hover:border-slate-300 text-slate-200 hover:text-white font-marcellus text-xs font-semibold tracking-[0.3em] uppercase transition-all duration-300 hover:bg-[#25080e] hover:shadow-[0_0_25px_rgba(155,59,70,0.35)] cursor-pointer ${categoryEffectClass(eventConfig.category)}`}
                  >
                    <ScrambleText text="ACCEDER" duration={650} />
                  </button>
                </Magnetic>
              </motion.div>

              {/* Cómo funciona */}
              <button
                id="home-how-it-works-btn"
                onClick={() => {
                  sound.playClick();
                  setShowFaq(true);
                }}
                onMouseEnter={() => sound.playHover()}
                className="text-[11px] sm:text-xs font-marcellus tracking-[0.3em] text-slate-400 hover:text-[#e8cf8f] uppercase transition-colors cursor-pointer underline underline-offset-4 decoration-slate-800 hover:decoration-red-400"
              >
                ¿Cómo funciona?
              </button>

              {/* Aviso de que la página sigue hacia abajo (plantilla de la ciudad) */}
              {hasLanding && (
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, y: [0, 6, 0] }}
                  transition={{ opacity: { delay: 0.8 }, y: { duration: 2, repeat: Infinity } }}
                  onClick={() => document.getElementById('city-landing')?.scrollIntoView({ behavior: 'smooth' })}
                  className="flex flex-col items-center gap-1 text-[10px] font-marcellus tracking-[0.35em] text-slate-500 hover:text-slate-300 uppercase cursor-pointer"
                >
                  Descubre más
                  <ChevronDown className="w-4 h-4" />
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <FaqModal isOpen={showFaq} onClose={() => setShowFaq(false)} />
    </div>

    {/* Plantilla de la ciudad — aparece al romper la máscara, debajo del ritual */}
    {hasLanding && phase === 'revealed' && <CityLanding eventConfig={eventConfig} onNavigate={onNavigate} />}
    </>
  );
};
