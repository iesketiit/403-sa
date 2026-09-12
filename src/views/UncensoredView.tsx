import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ScreenView, EventConfig } from '../types';
import { sound } from '../utils/soundEngine';
import { ShatteringMask } from '../components/ShatteringMask';
import { ScrambleText } from '../components/ScrambleText';

interface UncensoredViewProps {
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
  onSwitchEvent: () => void;
}

// Carga Bebas Neue SOLO cuando alguien visita esta página — nunca se pide
// en ninguna otra parte del sitio, así que no afecta el rendimiento de
// las demás ciudades. El resto de la tipografía (texto, botones, nav)
// reutiliza Plus Jakarta Sans, que ya es la fuente base de todo el sitio
// — el brief permite reusar la selección tipográfica oficial existente
// en vez de sumar una fuente nueva solo para eso.
function useUncensoredFont() {
  useEffect(() => {
    const id = 'uncensored-font-link';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap';
    document.head.appendChild(link);
  }, []);
}

const BAR_WORDS = ['RESTRICTED', 'PRIVATE', 'ACCESS PENDING', '403 ERROR', 'CONTENT HIDDEN'];

// Título que se "descifra" letra por letra la PRIMERA VEZ que entra en
// pantalla al hacer scroll (no apenas se monta el componente) —
// reutiliza ScrambleText, con el efecto disparado por intersección.
const ScrambleHeading: React.FC<{ text: string }> = ({ text }) => {
  const [entered, setEntered] = useState(false);
  return (
    <motion.span
      onViewportEnter={() => setEntered(true)}
      viewport={{ once: true, amount: 0.6 }}
    >
      <ScrambleText text={text} autoStart={false} trigger={entered || undefined} duration={1100} />
    </motion.span>
  );
};

// Palabra con cada letra titilando de forma independiente y al azar —
// como una señal corrupta/interferida. Puro CSS, cada letra arranca su
// parpadeo en un momento distinto para que nunca se vea sincronizado.
const FlickerWord: React.FC<{ text: string; className?: string }> = ({ text, className }) => {
  return (
    <span className={className}>
      {text.split('').map((ch, i) => (
        <span
          key={i}
          className="uncensored-flicker-letter"
          style={{ animationDelay: `${(i * 0.37) % 2.6}s` }}
        >
          {ch}
        </span>
      ))}
    </span>
  );
};

type MaskPhase = 'idle' | 'shattering' | 'revealed';

export const UncensoredView: React.FC<UncensoredViewProps> = ({ eventConfig, onNavigate, onSwitchEvent }) => {
  useUncensoredFont();
  const prefersReducedMotion = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [barsRevealed, setBarsRevealed] = useState(false);
  const [floatingWordIdx, setFloatingWordIdx] = useState(0);
  const heroRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // La máscara que hay que romper para entrar — al romperse, arranca la
  // música (la propia del evento si hay una subida, o el paisaje sonoro
  // genérico) — el mismo ritual que usan las demás ciudades, pero con la
  // identidad visual de esta página.
  const maskStorageKey = `403-mask-revealed-${eventConfig.slug}`;
  const [maskPhase, setMaskPhase] = useState<MaskPhase>(() =>
    sessionStorage.getItem(maskStorageKey) === '1' ? 'revealed' : 'idle'
  );

  const breakMask = () => {
    if (maskPhase !== 'idle') return;
    if (eventConfig.backgroundMusicUrl) {
      sound.playCustomTrack(eventConfig.backgroundMusicUrl);
    } else {
      sound.startAmbient();
    }
    sound.playGreekOlymposRitual();
    setMaskPhase('shattering');
  };

  const revealAfterMask = () => {
    setMaskPhase('revealed');
    sessionStorage.setItem(maskStorageKey, '1');
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setBarsRevealed(true), prefersReducedMotion ? 0 : 900);
    return () => clearTimeout(t);
  }, [prefersReducedMotion]);

  // Palabra de censura flotante que va cambiando cada tanto (RESTRICTED,
  // PRIVATE, ACCESS PENDING...) — un microtexto editorial de fondo.
  useEffect(() => {
    if (prefersReducedMotion) return;
    const interval = setInterval(() => {
      setFloatingWordIdx(i => (i + 1) % BAR_WORDS.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [prefersReducedMotion]);

  // El video de fondo (si King tiene uno subido) empieza a reproducirse
  // solo, en silencio — el autoplay muteado sí lo permiten los
  // navegadores, a diferencia del audio con sonido.
  useEffect(() => {
    videoRef.current?.play().catch(() => {});
  }, []);

  const goRequest = () => {
    sound.playPortalTransition();
    onNavigate('request-access');
  };

  const goLogin = () => {
    sound.playPortalTransition();
    onNavigate('login');
  };

  const formattedDate = new Date(eventConfig.targetDate).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div className="relative w-full bg-black text-[#FCF8F0] font-sans overflow-x-hidden">
      <style>{`
        .uncensored-headline {
          font-family: 'Bebas Neue', 'Cinzel', sans-serif;
          letter-spacing: 0.04em;
        }
        /* Efecto glitch — capas de color desfasadas que aparecen y
           desaparecen, aludiendo a interferencia digital/censura */
        .uncensored-glitch {
          position: relative;
          display: inline-block;
        }
        .uncensored-glitch::before,
        .uncensored-glitch::after {
          content: attr(data-text);
          position: absolute;
          inset: 0;
          overflow: hidden;
        }
        .uncensored-glitch::before {
          left: 2px;
          text-shadow: -2px 0 #DC3A16;
          animation: uncensored-glitch-1 3.2s infinite linear alternate-reverse;
        }
        .uncensored-glitch::after {
          left: -2px;
          text-shadow: 2px 0 #722F37;
          animation: uncensored-glitch-2 2.6s infinite linear alternate-reverse;
        }
        @keyframes uncensored-glitch-1 {
          0%, 92%, 100% { clip-path: inset(0 0 0 0); opacity: 0; }
          93% { clip-path: inset(20% 0 60% 0); opacity: 0.7; }
          95% { clip-path: inset(60% 0 10% 0); opacity: 0.7; }
          97% { clip-path: inset(10% 0 80% 0); opacity: 0; }
        }
        @keyframes uncensored-glitch-2 {
          0%, 90%, 100% { clip-path: inset(0 0 0 0); opacity: 0; }
          91% { clip-path: inset(70% 0 5% 0); opacity: 0.6; }
          94% { clip-path: inset(15% 0 65% 0); opacity: 0.6; }
          96% { clip-path: inset(45% 0 30% 0); opacity: 0; }
        }
        /* Glassmorphism — paneles con vidrio esmerilado, para las
           tarjetas de contenido sobre el video de fondo */
        .uncensored-glass {
          background: rgba(255, 255, 255, 0.04);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.08);
        }
        /* Letra por letra titilando al azar, como señal interferida */
        .uncensored-flicker-letter {
          display: inline-block;
          animation: uncensored-flicker 2.6s infinite ease-in-out;
        }
        @keyframes uncensored-flicker {
          0%, 100% { opacity: 1; }
          42% { opacity: 1; }
          45% { opacity: 0.15; }
          48% { opacity: 1; }
          70% { opacity: 1; }
          72% { opacity: 0.3; }
          74% { opacity: 1; }
        }
      `}</style>

      {/* Video de fondo — fijo, cubre TODA la página mientras haces
          scroll (no solo el hero). Opacidad baja + capa oscura pareja
          encima para que el texto de cualquier sección se siga leyendo
          bien, sin que el video se vea "crudo" o compita con el texto. */}
      {eventConfig.collabBackgroundVideoUrl && (
        <video
          ref={videoRef}
          src={eventConfig.collabBackgroundVideoUrl}
          autoPlay
          loop
          muted
          playsInline
          className="fixed inset-0 w-screen h-screen object-cover opacity-40"
        />
      )}
      <div className="fixed inset-0 w-screen h-screen bg-black/35" />

      {/* Palabra de censura flotante, discreta, fija en la esquina —
          cambia cada tanto, un microtexto editorial de fondo */}
      <div className="fixed top-20 right-4 z-40 pointer-events-none hidden sm:block">
        <AnimatePresence mode="wait">
          <motion.span
            key={floatingWordIdx}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.2 }}
            exit={{ opacity: 0 }}
            className="uncensored-headline text-xs tracking-[0.3em] text-[#FCF8F0]"
          >
            {BAR_WORDS[floatingWordIdx]}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* La máscara — hay que romperla para entrar. Al hacerlo, arranca
          la música (la propia del evento, o el paisaje sonoro genérico)
          — el mismo ritual de siempre, con la identidad de esta página. */}
      <AnimatePresence>
        {maskPhase !== 'revealed' && (
          <motion.div
            exit={{ opacity: 0, transition: { duration: 0.3 } }}
            className="fixed inset-0 z-[70] bg-black flex flex-col items-center justify-center gap-6"
          >
            <button
              type="button"
              onClick={breakMask}
              onMouseEnter={() => maskPhase === 'idle' && sound.playHover()}
              disabled={maskPhase !== 'idle'}
              title="Rompe la máscara para entrar"
              className={`relative w-56 sm:w-80 transition-transform duration-500 ${
                maskPhase === 'idle' ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.98]' : 'cursor-default'
              }`}
            >
              {maskPhase === 'idle' && (
                <motion.div
                  animate={{ opacity: [0.15, 0.4, 0.15], scale: [0.95, 1, 0.95] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 -z-10 rounded-full blur-2xl pointer-events-none"
                  style={{ backgroundColor: '#DC3A1633' }}
                />
              )}
              <ShatteringMask phase={maskPhase} duration={1.1} onDone={revealAfterMask} />
            </button>
            {maskPhase === 'idle' && (
              <button
                onClick={breakMask}
                onMouseEnter={() => sound.playHover()}
                className="uncensored-headline text-xs tracking-[0.4em] uppercase text-[#FCF8F0]/60 hover:text-[#FCF8F0] transition-colors cursor-pointer"
              >
                Rompe la máscara para entrar
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {maskPhase === 'revealed' && (
      <>
      {/* ================= NAV ================= */}
      <nav
        className={`fixed top-0 inset-x-0 z-50 transition-colors duration-300 ${
          scrolled ? 'bg-black/95 backdrop-blur border-b border-white/10' : 'bg-transparent'
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between">
          <button
            onClick={() => {
              sound.playClick();
              onSwitchEvent();
            }}
            className="flex items-center gap-1.5 cursor-pointer"
            title="Volver al sitio principal de 403"
          >
            <img src="/logo-403.png" alt="403" className="h-7 w-auto object-contain" />
            {eventConfig.specialLogoUrl && (
              <>
                <span className="text-[#DC3A16] text-sm">×</span>
                <img src={eventConfig.specialLogoUrl} alt="" className="h-7 w-auto object-contain" />
              </>
            )}
          </button>
          <div className="flex items-center gap-4 sm:gap-6">
            <button
              onClick={() => document.getElementById('concepto')?.scrollIntoView({ behavior: 'smooth' })}
              className="text-[11px] tracking-[0.2em] text-[#FCF8F0]/70 hover:text-[#FCF8F0] transition-colors hidden sm:inline min-h-[44px]"
            >
              EL CONCEPTO
            </button>
            <button
              onClick={goRequest}
              className="min-h-[44px] px-4 sm:px-5 rounded-sm border border-[#DC3A16] text-[11px] tracking-[0.2em] text-[#FCF8F0] hover:bg-[#DC3A16]/15 transition-colors"
            >
              SOLICITAR ACCESO
            </button>
          </div>
        </div>
      </nav>

      {/* ================= HERO ================= */}
      <header ref={heroRef} className="relative min-h-screen flex flex-col items-center justify-center px-5 pt-16 overflow-hidden">
        {/* Degradado extra, SOLO en el hero (no fijo) — le da más
            fuerza/vino específicamente a la primera pantalla, encima
            del video+capa oscura que ya cubre toda la página. */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#722F37]/15 via-transparent to-black/40" />

        <div className="relative z-10 flex flex-col items-center text-center gap-6 max-w-3xl">
          <span className="text-[10px] sm:text-xs tracking-[0.35em] text-[#DC3A16]">
            403 × {eventConfig.collabPartnerName || eventConfig.city}
          </span>

          {/* Barras de censura — se desplazan UNA sola vez para revelar el título */}
          <div className="relative">
            <h1
              className="uncensored-headline uncensored-glitch text-6xl sm:text-8xl md:text-9xl leading-none text-[#FCF8F0]"
              data-text={eventConfig.eventName}
            >
              {eventConfig.eventName}
            </h1>
            {!prefersReducedMotion && (
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: barsRevealed ? 0 : 1 }}
                transition={{ duration: 0.6, ease: 'easeInOut' }}
                style={{ originX: 1 }}
                className="absolute inset-0 bg-black flex items-center justify-center"
              >
                <span className="uncensored-headline text-4xl sm:text-6xl text-[#FCF8F0]/40">RESTRICTED</span>
              </motion.div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:text-sm tracking-[0.2em] text-[#FCF8F0]/80">
            <span>{eventConfig.city.toUpperCase()}</span>
            <span className="text-[#DC3A16]">·</span>
            <span>{formattedDate}</span>
          </div>

          <p className="text-sm sm:text-base text-[#FCF8F0]/70 max-w-xl leading-relaxed">
            LO QUE PASE DESPUÉS DEL BEEP NO SE PUBLICA.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-4 pt-2 w-full max-w-md">
            <button
              onClick={goRequest}
              className="min-h-[44px] w-full sm:w-auto px-8 py-3 bg-[#DC3A16] text-black text-xs tracking-[0.25em] font-semibold hover:bg-[#DC3A16]/90 transition-colors"
            >
              SOLICITAR ACCESO
            </button>
            <button
              onClick={goLogin}
              className="min-h-[44px] w-full sm:w-auto px-8 py-3 border border-[#FCF8F0]/30 text-xs tracking-[0.25em] hover:border-[#FCF8F0] transition-colors"
            >
              ACCEDER
            </button>
          </div>

          <p className="text-[10px] tracking-[0.2em] text-[#FCF8F0]/40 pt-2">
            ACCESO SUJETO A APROBACIÓN
          </p>
        </div>
      </header>

      {/* ================= EL CONCEPTO ================= */}
      <section id="concepto" className="relative py-24 sm:py-32 px-5">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="uncensored-headline text-4xl sm:text-5xl mb-6 text-[#FCF8F0]">
            <ScrambleHeading text="UNA NOCHE SIN FILTRO" />
          </h2>
          <p className="text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed max-w-2xl mx-auto">
            UNCENSORED convierte la censura en el código de la noche. Mensajes incompletos, confesiones
            interrumpidas y contenido que no pertenece al feed. El {formattedDate}, 403 y{' '}
            {eventConfig.collabPartnerName || eventConfig.city} abren un acceso reservado para quienes
            conecten con la experiencia.
          </p>

          <div className="flex flex-wrap justify-center gap-6 sm:gap-10 mt-12">
            {['PRIVATE', 'RESTRICTED', 'EXPOSED'].map(word => (
              <FlickerWord
                key={word}
                text={word}
                className="uncensored-headline text-2xl sm:text-3xl text-[#FCF8F0]/25 hover:text-[#DC3A16] transition-colors duration-500"
              />
            ))}
          </div>
        </div>
      </section>

      {/* ================= MIDNIGHT UNCENSORED ================= */}
      <section className="relative py-24 sm:py-32 px-5">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="uncensored-headline text-4xl sm:text-5xl mb-10 text-[#FCF8F0]">
            <ScrambleHeading text="MIDNIGHT UNCENSORED" />
          </h2>
          <div className="flex flex-col gap-3 items-center font-mono text-xs sm:text-sm tracking-widest">
            {['23:59 — RESTRICTED CONTENT', '00:00 — BEEP', '403 ERROR', 'BLACKOUT', 'CENSORSHIP DISABLED', 'DROP'].map(
              (line, i) => (
                <motion.span
                  key={line}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: prefersReducedMotion ? 0 : i * 0.15, duration: 0.4 }}
                  className={i === 5 ? 'text-[#DC3A16] text-lg sm:text-xl' : 'text-[#FCF8F0]/60'}
                >
                  {line}
                </motion.span>
              )
            )}
          </div>
          <p className="text-sm text-[#FCF8F0]/70 mt-10">A medianoche, la censura termina.</p>
        </div>
      </section>

      {/* ================= EXPERIENCIA ================= */}
      <section className="relative py-24 sm:py-32 px-5 uncensored-glass border-y border-white/5">
        <div className="max-w-2xl mx-auto">
          <h2 className="uncensored-headline text-4xl sm:text-5xl mb-10 text-center text-[#FCF8F0]">
            EXPERIENCIA
          </h2>
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm text-[#FCF8F0]/70">
            <li>· Acceso previamente aprobado</li>
            <li>· Identificación personal</li>
            <li>· Códigos y credenciales</li>
            <li>· Flash room</li>
            <li>· Retratos con censura visual</li>
            <li>· Mensajes ocultos en el venue</li>
            <li>· Contenido creado durante la noche</li>
            <li>· QR personal e intransferible</li>
          </ul>
          <p className="text-[11px] text-[#FCF8F0]/30 mt-8 text-center">
            Algunas activaciones están sujetas a confirmación final antes del evento.
          </p>
        </div>
      </section>

      {/* ================= MÚSICA ================= */}
      <section className="relative py-24 sm:py-32 px-5">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="uncensored-headline text-4xl sm:text-5xl mb-10 text-[#FCF8F0]"><ScrambleHeading text="ENERGY CURVE" /></h2>
          <div className="flex flex-col sm:flex-row justify-center gap-4 sm:gap-2 text-xs sm:text-sm tracking-wide text-[#FCF8F0]/70">
            <span className="px-4 py-2 border border-white/10">HOUSE / AFRO HOUSE</span>
            <span className="px-4 py-2 border border-white/10">REGUETÓN</span>
            <span className="px-4 py-2 border border-white/10">DEMBOW</span>
            <span className="px-4 py-2 border border-white/10">FUNK BRASILEÑO</span>
          </div>
        </div>
      </section>

      {/* ================= ACCESO ================= */}
      <section className="relative py-24 sm:py-32 px-5 uncensored-glass border-y border-white/5">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="uncensored-headline text-4xl sm:text-5xl mb-4 text-[#FCF8F0]"><ScrambleHeading text="NO TODOS ENTRAN" /></h2>
          <p className="text-sm text-[#FCF8F0]/70 leading-relaxed mb-10 max-w-xl mx-auto">
            UNCENSORED funciona mediante solicitud y aprobación previa. Enviar una solicitud no garantiza
            el acceso ni reserva una entrada.
          </p>
          <ol className="text-left text-xs sm:text-sm text-[#FCF8F0]/60 space-y-1.5 max-w-xs mx-auto mb-10">
            <li>1. Solicitud</li>
            <li>2. Revisión</li>
            <li>3. Aprobación</li>
            <li>4. Compra</li>
            <li>5. Confirmación</li>
            <li>6. QR personal</li>
            <li>7. Validación de identidad en la entrada</li>
          </ol>
          <button
            onClick={goRequest}
            className="min-h-[44px] px-10 py-3 bg-[#DC3A16] text-black text-xs tracking-[0.25em] font-semibold hover:bg-[#DC3A16]/90 transition-colors"
          >
            SOLICITAR ACCESO
          </button>
        </div>
      </section>

      {/* ================= FAQ ================= */}
      <section className="relative py-24 sm:py-32 px-5">
        <div className="max-w-2xl mx-auto">
          <h2 className="uncensored-headline text-4xl sm:text-5xl mb-10 text-center text-[#FCF8F0]"><ScrambleHeading text="FAQ" /></h2>
          <div className="space-y-6 text-sm">
            <div>
              <p className="text-[#FCF8F0] font-semibold mb-1">¿Solicitar acceso garantiza una entrada?</p>
              <p className="text-[#FCF8F0]/60">No. Todas las solicitudes pasan por revisión.</p>
            </div>
            <div>
              <p className="text-[#FCF8F0] font-semibold mb-1">¿Cuál es la edad mínima?</p>
              <p className="text-[#FCF8F0]/60">{eventConfig.minAge}+ años.</p>
            </div>
            <div>
              <p className="text-[#FCF8F0] font-semibold mb-1">¿Puedo transferir mi entrada?</p>
              <p className="text-[#FCF8F0]/60">No. El QR es personal e intransferible.</p>
            </div>
            <div>
              <p className="text-[#FCF8F0] font-semibold mb-1">¿Qué debo presentar al ingresar?</p>
              <p className="text-[#FCF8F0]/60">Tu QR y un documento de identidad válido.</p>
            </div>
            <div>
              <p className="text-[#FCF8F0] font-semibold mb-1">¿Dónde se realiza?</p>
              <p className="text-[#FCF8F0]/60">
                DVOID, Quito. Los detalles finales se comunicarán a las personas aprobadas cuando corresponda.
              </p>
            </div>
            <div>
              <p className="text-[#FCF8F0] font-semibold mb-1">¿Qué sucede si no cumplo la edad mínima?</p>
              <p className="text-[#FCF8F0]/60">
                El acceso será rechazado. Si la edad declarada es falsa o no presentas identificación
                válida, se negará el ingreso conforme a los términos aplicables.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CIERRE ================= */}
      <section className="relative py-24 sm:py-32 px-5 text-center bg-gradient-to-b from-black via-[#722F37]/10 to-black">
        <p className="uncensored-headline text-2xl sm:text-3xl text-[#EDC677] mb-4">
          <FlickerWord text="CENSORSHIP ENDS AT MIDNIGHT." />
        </p>
        <p className="text-xs tracking-[0.25em] text-[#FCF8F0]/60 mb-1">
          403 × {eventConfig.collabPartnerName || eventConfig.city}
        </p>
        <p className="text-xs tracking-[0.25em] text-[#FCF8F0]/60 mb-8">
          {eventConfig.city.toUpperCase()} · {formattedDate}
        </p>
        <button
          onClick={goRequest}
          className="min-h-[44px] px-10 py-3 bg-[#DC3A16] text-black text-xs tracking-[0.25em] font-semibold hover:bg-[#DC3A16]/90 transition-colors"
        >
          SOLICITAR ACCESO
        </button>

        {/* Pedido explícito: desde esta página sí se puede llegar a los
            eventos de Halloween normales, aunque esta página no aparezca
            en el selector de ciudades. */}
        <div className="mt-14">
          <button
            onClick={() => {
              sound.playClick();
              onSwitchEvent();
            }}
            className="text-[11px] tracking-[0.2em] text-[#FCF8F0]/40 hover:text-[#FCF8F0]/80 underline underline-offset-4 transition-colors"
          >
            Conoce también nuestros eventos de Halloween
          </button>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="relative py-10 px-5 border-t border-white/10 text-center">
        <div className="flex flex-wrap justify-center gap-4 text-[11px] text-[#FCF8F0]/50 mb-4">
          <button onClick={() => onNavigate('privacy')} className="hover:text-[#FCF8F0]">Privacidad</button>
          <button onClick={() => onNavigate('terms')} className="hover:text-[#FCF8F0]">Términos</button>
          <button onClick={() => onNavigate('refunds')} className="hover:text-[#FCF8F0]">Reembolsos</button>
          <a href="mailto:support@403events.com" className="hover:text-[#FCF8F0]">Soporte</a>
          <a
            href="/"
            onClick={e => {
              e.preventDefault();
              onSwitchEvent();
            }}
            className="hover:text-[#FCF8F0]"
          >
            Sitio principal de 403
          </a>
        </div>
        <p className="text-[10px] text-[#FCF8F0]/30">
          403 Events LLC · New York City, New York, United States
        </p>
      </footer>
      </>
      )}
    </div>
  );
};
