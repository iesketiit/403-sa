import React, { useEffect, useRef, useState } from 'react';
import { isCitySoldOut } from '../utils/citySoldOut';
import { motion, AnimatePresence } from 'motion/react';
import { Play, ChevronDown } from 'lucide-react';
import { ScreenView, EventConfig } from '../types';
import { sound } from '../utils/soundEngine';
import { Countdown } from '../components/Countdown';
import { ScrambleText } from '../components/ScrambleText';
import { Magnetic } from '../components/Magnetic';
import { ShatteringMask } from '../components/ShatteringMask';
import { CityLanding, hasCityLanding } from '../components/cityLanding/CityLanding';
import { SmartImage } from '../components/SmartImage';

const SHATTER_DURATION = 1.1;

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

interface HomeViewCollabProps {
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
}

type MaskPhase = 'idle' | 'shattering' | 'revealed';

function fontClassFor(family?: string): string {
  switch (family) {
    case 'Cinzel':
      return 'font-cinzel';
    case 'Cinzel Decorative':
      return 'font-cinzel-dec';
    case 'Cormorant Garamond':
      return 'font-cormorant';
    default:
      return 'font-marcellus';
  }
}

export const HomeViewCollab: React.FC<HomeViewCollabProps> = ({ eventConfig, onNavigate }) => {
  const citySoldOut = isCitySoldOut(eventConfig);
  const accent = eventConfig.collabAccentColor || '#ff5a1f';
  const textColor = eventConfig.collabTextColor || '#f2ead9';
  const fontClass = fontClassFor(eventConfig.collabFontFamily);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isMobile = useIsMobile();

  const maskStorageKey = `403-mask-revealed-${eventConfig.slug}`;
  const [phase, setPhase] = useState<MaskPhase>(() =>
    sessionStorage.getItem(maskStorageKey) === '1' ? 'revealed' : 'idle'
  );

  const revealContent = () => {
    setPhase('revealed');
    sessionStorage.setItem(maskStorageKey, '1');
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
      revealContent();
      return;
    }
    setPhase('shattering');
  };

  const handleMaskDestroyed = () => {
    revealContent();
  };

  useEffect(() => {
    videoRef.current?.play().catch(() => {});
  }, []);

  const formattedDate = new Date(eventConfig.targetDate)
    .toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
    .toUpperCase();

  return (
    <>
    <div className="relative w-full min-h-screen overflow-hidden bg-black flex flex-col">
      {eventConfig.collabBackgroundVideoUrl && (
        <video
          ref={videoRef}
          src={eventConfig.collabBackgroundVideoUrl}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.45) 45%, rgba(0,0,0,0.65) 100%), linear-gradient(0deg, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.1) 35%, rgba(0,0,0,0.3) 70%, rgba(0,0,0,0.85) 100%)',
        }}
      />

      <AnimatePresence>
        {phase !== 'revealed' && (
          <motion.div
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4"
          >
            <button
              type="button"
              onClick={handleExecuteRitual}
              onMouseEnter={() => phase === 'idle' && sound.playHover()}
              disabled={phase !== 'idle'}
              title="Presiona la máscara para iniciar"
              className={`relative w-56 sm:w-80 transition-transform duration-500 ${
                phase === 'idle' ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.98]' : 'cursor-default'
              }`}
            >
              {phase === 'idle' && (
                <motion.div
                  animate={{ opacity: [0.15, 0.4, 0.15], scale: [0.95, 1, 0.95] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 -z-10 rounded-full blur-2xl pointer-events-none"
                  style={{ backgroundColor: `${accent}33` }}
                />
              )}
              {isMobile ? (
                <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                  <div
                    className="relative w-20 h-20 rounded-full border flex items-center justify-center bg-black/50"
                    style={{ borderColor: `${textColor}33` }}
                  >
                    <Play className="w-6 h-6 translate-x-0.5" style={{ color: textColor }} fill="currentColor" />
                  </div>
                </div>
              ) : (
                <ShatteringMask phase={phase} duration={SHATTER_DURATION} onDone={handleMaskDestroyed} />
              )}
            </button>

            {phase === 'idle' && (
              <button
                onClick={handleExecuteRitual}
                onMouseEnter={() => sound.playHover()}
                className={`${fontClass} text-[10px] sm:text-xs tracking-[0.4em] uppercase transition-colors cursor-pointer`}
                style={{ color: `${textColor}99` }}
              >
                Toca para entrar
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {phase === 'revealed' && (
        <>
          <div className="relative z-10 flex items-center justify-between px-6 sm:px-10 pt-6 sm:pt-8">
            <div className="flex items-center gap-2">
              <img src="/logo-403.png" alt="403" className="h-6 sm:h-8 w-auto object-contain" />
              {eventConfig.collabPartnerName && (
                <span className={`${fontClass} text-xs sm:text-sm tracking-[0.3em] uppercase`} style={{ color: textColor }}>
                  × {eventConfig.collabPartnerName}
                </span>
              )}
            </div>
            {eventConfig.collabPartnerLogoUrl && (
              <SmartImage
                src={eventConfig.collabPartnerLogoUrl}
                transform={{ height: 128, resize: 'contain', quality: 85 }}
                alt={eventConfig.collabPartnerName}
                className="h-6 sm:h-8 w-auto object-contain opacity-90"
              />
            )}
          </div>

          <div className="relative z-10 flex-1 flex flex-col justify-center items-center px-6 sm:px-14 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
            >
              <h1 className={`${fontClass} text-6xl sm:text-8xl tracking-wide leading-none mb-4`} style={{ color: textColor }}>
                {eventConfig.collabPartnerName ? `${eventConfig.collabPartnerName} X 403` : eventConfig.city}
              </h1>
              <p className={`${fontClass} text-sm sm:text-base tracking-[0.25em] uppercase mb-8`} style={{ color: textColor, opacity: 0.9 }}>
                {formattedDate}
              </p>
              {/* Ciudad SOLD OUT (desde King). */}
              {citySoldOut && (
                <div className="inline-flex items-center px-5 py-2 mb-6 rounded-full border border-[#c9a96e]/70 bg-[#722F37]/70 text-[#f3e7cf] font-marcellus text-[11px] sm:text-xs tracking-[0.35em] uppercase shadow-[0_0_25px_rgba(114,47,55,0.6)]">
                  Sold out · No todos entran
                </div>
              )}
            </motion.div>
          </div>

          <div className="relative z-10 flex flex-col items-center pb-10 sm:pb-14 px-6">
            <div className="mb-10 sm:mb-16">
              <Countdown targetDateIso={eventConfig.targetDate} />
            </div>

            <div className="w-full flex flex-col items-center gap-6">
              <p className={`${fontClass} text-[11px] sm:text-xs tracking-[0.4em] uppercase`} style={{ color: textColor, opacity: 0.8 }}>
                No todos entran
              </p>

              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full max-w-xl"
              >
                {!citySoldOut && (
                <Magnetic strength={10} className="w-full sm:w-1/2">
                  <button
                    onClick={() => {
                      sound.playPortalTransition();
                      onNavigate('request-access');
                    }}
                    onMouseEnter={() => sound.playButtonHover()}
                    className={`w-full min-h-[50px] py-3.5 px-6 rounded-md bg-[#722F37] hover:bg-[#8a3942] border border-[#d4af37]/70 hover:border-[#e8cf8f] text-[#fcf8f0] ${fontClass} text-[11px] sm:text-xs font-semibold tracking-[0.22em] whitespace-nowrap uppercase transition-all duration-300 cursor-pointer shadow-[0_0_22px_rgba(114,47,55,0.6)] hover:shadow-[0_0_30px_rgba(212,175,55,0.35)]`}
                  >
                    <ScrambleText text="SOLICITAR ACCESO" duration={650} />
                  </button>
                </Magnetic>
                )}

                <Magnetic strength={10} className={citySoldOut ? 'w-full' : 'w-full sm:w-1/2'}>
                  <button
                    onClick={() => {
                      sound.playPortalTransition();
                      onNavigate('login');
                    }}
                    onMouseEnter={() => sound.playButtonHover()}
                    className={`w-full min-h-[50px] py-3.5 px-6 rounded-md bg-black/60 hover:bg-black/80 border border-[#d4af37]/60 hover:border-[#e8cf8f] text-[#e8cf8f] hover:text-[#fcf8f0] ${fontClass} text-[11px] sm:text-xs font-semibold tracking-[0.22em] whitespace-nowrap uppercase transition-all duration-300 cursor-pointer backdrop-blur-sm`}
                  >
                    <ScrambleText text="ACCEDER" duration={650} />
                  </button>
                </Magnetic>
              </motion.div>

              {/* Aviso de que la página sigue hacia abajo (plantilla de la ciudad).
                 Va debajo de los botones (antes flotaba encima y tapaba
                 parte de "Acceder" en celular). */}
              {hasCityLanding(eventConfig) && (
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, y: [0, 6, 0] }}
                  transition={{ opacity: { delay: 0.8 }, y: { duration: 2, repeat: Infinity } }}
                  onClick={() => document.getElementById('city-landing')?.scrollIntoView({ behavior: 'smooth' })}
                  className={`mt-2 flex flex-col items-center gap-1 ${fontClass} text-[10px] tracking-[0.35em] uppercase cursor-pointer`}
                  style={{ color: textColor, opacity: 0.6 }}
                >
                  Descubre más
                  <ChevronDown className="w-4 h-4" />
                </motion.button>
              )}
            </div>
          </div>
        </>
      )}

    </div>

    {/* Plantilla de la ciudad (Main Event / Secret Session) debajo del ritual */}
    {phase === 'revealed' && <CityLanding eventConfig={eventConfig} onNavigate={onNavigate} />}
    </>
  );
};
