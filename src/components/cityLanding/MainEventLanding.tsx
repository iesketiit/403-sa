import React, { useEffect, useRef } from 'react';
import { isCitySoldOut } from '../../utils/citySoldOut';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { EventConfig, ScreenView } from '../../types';
import { sound } from '../../utils/soundEngine';
import { getCityLandingData } from '../../utils/cityLanding';
import {
  useUncensoredFont,
  usePoppinsFont,
  UncensoredStyles,
  FlickerWord,
  ScrambleHeading,
} from '../../utils/uncensoredEffects';

interface Props {
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
}

// Plantilla "Main Event" — la experiencia completa de 403 (base: texto de
// Ibarra). Video de fondo propio de la ciudad (subido en King), tipografía
// Bebas Neue con glitch/descifrado y textos secundarios en Poppins.
// Ciudad, fecha, hora, edad, localidades y line up salen del evento.
export const MainEventLanding: React.FC<Props> = ({ eventConfig, onNavigate }) => {
  useUncensoredFont();
  usePoppinsFont();
  const reduce = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const d = getCityLandingData(eventConfig);
  // Video propio de la plantilla; si no hay, reusa el video de fondo de la
  // home (ej. el telón de Ibarra) para que la página se sienta continua.
  const videoUrl = eventConfig.landingVideoUrl || eventConfig.collabBackgroundVideoUrl;

  useEffect(() => {
    videoRef.current?.play().catch(() => {});
  }, [videoUrl]);

  const goRequest = () => {
    sound.playPortalTransition();
    onNavigate('request-access');
  };

  const fadeUp = (delay = 0) => ({
    initial: { opacity: 0, y: reduce ? 0 : 18 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 },
    transition: { duration: 0.6, delay: reduce ? 0 : delay },
  });

  // Las agotadas (marcadas en King) van al final.
  const tiers = [...(eventConfig.ticketTiers ?? [])].sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut));

  const faq: { q: string; a: string }[] = [
    {
      q: '¿Es una fiesta swinger?',
      a: `No. 403 ${d.city} es una fiesta privada con DJs, artistas, producción y experiencias especiales, con código de vestimenta elegante.`,
    },
    {
      q: '¿A qué se refiere el misterio?',
      a: 'A la ubicación secreta, la puesta en escena y los momentos que serán revelados durante la noche.',
    },
    {
      q: '¿Dónde se realizará?',
      a: 'La ubicación se maneja como Secret Location y será compartida únicamente con las personas aceptadas que hayan completado la compra.',
    },
    { q: '¿Cuál es la edad mínima?', a: `El evento es exclusivamente para mayores de ${d.minAge} años.` },
    { q: '¿Hay código de vestimenta?', a: 'Sí. El código de vestimenta es elegante y es obligatorio para ingresar.' },
    {
      q: '¿Solicitar acceso garantiza una entrada?',
      a: 'No. Todas las solicitudes pasan por un proceso de revisión.',
    },
    { q: '¿Puedo transferir mi entrada?', a: 'No. El QR es personal e intransferible.' },
    { q: '¿Qué debo presentar al ingresar?', a: 'Tu QR personal y un documento de identidad válido.' },
    {
      q: '¿Hasta cuándo puedo comprar?',
      a: 'Si eres aceptado, tienes 24 horas desde tu aprobación para comprar tu entrada. Si no compras a tiempo, tu cupo pasa a otra persona.',
    },
  ];

  return (
    <div className="relative w-full text-[#FCF8F0] landing-main">
      <UncensoredStyles />
      <style>{`
        .landing-main .landing-body { font-family: 'Poppins', 'Plus Jakarta Sans', sans-serif; }
        .landing-main details > summary { list-style: none; }
        .landing-main details > summary::-webkit-details-marker { display: none; }
      `}</style>

      {/* Video de fondo "pegado" a la pantalla mientras se recorre toda la
          plantilla (sticky + margen negativo) — no se estira ni se deforma
          aunque la página sea larga. */}
      <div className="sticky top-0 h-screen w-full -mb-[100vh] overflow-hidden pointer-events-none">
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-[#722F37]/20 via-black to-black" />
        )}
        <div className="absolute inset-0 bg-black/55" />
        <div className="absolute inset-0 bg-gradient-to-b from-black via-transparent to-black/80" />
      </div>

      <div className="relative">
        {/* ================= HERO ================= */}
        <section className="min-h-screen flex flex-col items-center justify-center text-center px-5 py-24">
          <motion.span
            {...fadeUp()}
            className="landing-body text-[10px] sm:text-xs tracking-[0.35em] text-[#e8cf8f]"
          >
            {d.dateLong} · {d.time} · SECRET LOCATION
          </motion.span>
          <motion.h2
            {...fadeUp(0.1)}
            className="uncensored-headline uncensored-glitch text-6xl sm:text-8xl md:text-9xl leading-none mt-5"
            data-text={`403 ${d.cityUpper}`}
          >
            403 {d.cityUpper}
          </motion.h2>
          <motion.p {...fadeUp(0.2)} className="uncensored-headline text-xl sm:text-3xl text-[#FCF8F0]/80 mt-3">
            NO ES OTRA FIESTA
          </motion.p>

          <div className="landing-body mt-10 space-y-1.5 text-sm sm:text-base text-[#FCF8F0]/75">
            {[
              'No vas a recibir la dirección por casualidad.',
              'No vas a entrar solamente porque compraste una entrada.',
              'Primero debes ser aceptado.',
            ].map((line, i) => (
              <motion.p key={line} {...fadeUp(0.3 + i * 0.25)} className={i === 2 ? 'text-[#FCF8F0] font-medium' : ''}>
                {line}
              </motion.p>
            ))}
          </div>

          <motion.p
            {...fadeUp(1.1)}
            className="landing-body mt-8 max-w-xl text-sm text-[#FCF8F0]/65 leading-relaxed"
          >
            Este {d.dayMonth.toLowerCase()}, 403 llega a {d.city} con una experiencia privada y elegante de música
            y producción inmersiva, creada para quienes se atrevan a cruzar la puerta.
          </motion.p>

          <motion.p {...fadeUp(1.3)} className="uncensored-headline text-3xl sm:text-4xl text-[#e8cf8f] mt-10">
            <FlickerWord text="NO TODOS ENTRAN." />
          </motion.p>

          <motion.div
            animate={reduce ? undefined : { y: [0, 6, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="mt-12 text-[#FCF8F0]/40"
          >
            <ChevronDown className="w-5 h-5" />
          </motion.div>
        </section>

        {/* ================= SECRET LOCATION ================= */}
        <section className="py-24 sm:py-32 px-5">
          <div className="max-w-2xl mx-auto text-center">
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6">
              <ScrambleHeading text="LA NOCHE EMPIEZA ANTES DE CONOCER EL LUGAR" />
            </h3>
            <motion.div {...fadeUp()} className="landing-body space-y-4 text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed">
              <p>403 {d.city} se desarrolla bajo el concepto Secret Location.</p>
              <p>
                La ubicación exacta será revelada únicamente a las personas aceptadas que hayan completado la compra de su
                entrada. El misterio no esconde el tipo de evento: es parte de una experiencia construida desde la
                solicitud hasta el momento de entrar.
              </p>
            </motion.div>
            <div className="mt-10 space-y-2">
              {['TU ACCESO ES PERSONAL.', 'TU UBICACIÓN ES SECRETA.', 'VESTIR ELEGANTE ES OBLIGATORIO.'].map((line, i) => (
                <motion.p
                  key={line}
                  {...fadeUp(i * 0.2)}
                  className={`uncensored-headline text-2xl sm:text-3xl ${i === 2 ? 'text-[#e8cf8f]' : 'text-[#FCF8F0]'}`}
                >
                  {line}
                </motion.p>
              ))}
            </div>
          </div>
        </section>

        {/* ================= LA NOCHE ================= */}
        <section className="py-24 sm:py-32 px-5 uncensored-glass border-y border-white/5">
          <div className="max-w-2xl mx-auto">
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6 text-center">
              <ScrambleHeading text="UNA NOCHE FUERA DE LO NORMAL" />
            </h3>
            <motion.p {...fadeUp()} className="landing-body text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed text-center">
              403 {d.city} reunirá {d.genres} dentro de una puesta en escena creada especialmente para esa noche.
            </motion.p>
            <p className="landing-body text-xs tracking-[0.25em] text-[#e8cf8f] text-center mt-10 mb-5 uppercase">
              Durante la noche encontrarás
            </p>
            <ul className="landing-body grid sm:grid-cols-2 gap-3 text-sm text-[#FCF8F0]/80">
              {[
                'DJs y artistas invitados.',
                'Producción audiovisual y efectos especiales.',
                'Personajes y actores integrados en la experiencia.',
                'Espacios fotográficos.',
                'Activaciones especiales.',
                'Momentos que no serán anunciados antes del evento.',
              ].map((item, i) => (
                <motion.li
                  key={item}
                  {...fadeUp(i * 0.08)}
                  className="flex items-start gap-3 p-3.5 border border-[#722F37]/40 bg-black/40"
                >
                  <span className="text-[#722F37] mt-0.5">◆</span>
                  {item}
                </motion.li>
              ))}
            </ul>
            <div className="text-center mt-10">
              <p className="landing-body text-sm text-[#FCF8F0]/60">Aquí no vienes solamente a observar.</p>
              <p className="uncensored-headline text-2xl sm:text-3xl mt-2">VIENES A FORMAR PARTE DE LA EXPERIENCIA.</p>
            </div>
          </div>
        </section>

        {/* ================= CÓDIGO DE VESTIMENTA ================= */}
        <section className="py-24 sm:py-32 px-5">
          <div className="max-w-2xl mx-auto text-center">
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6">
              <ScrambleHeading text="LA ELEGANCIA ES TU PRIMER CÓDIGO DE ACCESO" />
            </h3>
            <motion.div {...fadeUp()} className="landing-body space-y-4 text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed">
              <p className="text-[#FCF8F0] font-medium">El código de vestimenta elegante es obligatorio.</p>
              <p>
                403 no busca marcas ni ropa costosa. Busca personas que se presenten a la altura de la noche y formen
                parte del universo que construiremos dentro del venue.
              </p>
              <p className="text-[#FCF8F0]/50 text-xs sm:text-sm">
                Ropa deportiva, gorras o sandalias podrían no considerarse vestimenta elegante.
              </p>
            </motion.div>
            <motion.p {...fadeUp(0.2)} className="uncensored-headline text-3xl sm:text-4xl text-[#e8cf8f] mt-10">
              SI VAS A ENTRAR, ENTRA CON TODO.
            </motion.p>
          </div>
        </section>

        {/* ================= MEDIANOCHE ================= */}
        <section className="py-24 sm:py-32 px-5 bg-gradient-to-b from-transparent via-[#722F37]/15 to-transparent">
          <div className="max-w-2xl mx-auto text-center">
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-10">
              <ScrambleHeading text="CUANDO LLEGUE LA MEDIANOCHE" />
            </h3>
            <div className="landing-body flex flex-col gap-3 items-center text-sm sm:text-base tracking-wide">
              {[
                'La noche tendrá un momento central.',
                'Las luces cambiarán.',
                'La música se detendrá.',
                'La cuenta regresiva comenzará.',
              ].map((line, i) => (
                <motion.span key={line} {...fadeUp(i * 0.3)} className="text-[#FCF8F0]/75">
                  {line}
                </motion.span>
              ))}
            </div>
            <motion.p {...fadeUp(1.3)} className="landing-body text-sm text-[#FCF8F0]/60 leading-relaxed mt-10">
              A medianoche, 403 revelará uno de los momentos principales de la experiencia. No se anunciarán todos los
              detalles antes del evento.
            </motion.p>
            <motion.p {...fadeUp(1.5)} className="uncensored-headline text-2xl sm:text-3xl mt-8">
              <FlickerWord text="ALGUNAS COSAS SOLO TIENEN SENTIDO CUANDO ESTÁS ADENTRO." />
            </motion.p>
          </div>
        </section>

        {/* ================= LINE UP (solo si ya hay artistas en King) ================= */}
        {eventConfig.lineup.length > 0 && (
          <section className="py-24 sm:py-32 px-5">
            <div className="max-w-xl mx-auto text-center">
              <h3 className="uncensored-headline text-4xl sm:text-5xl mb-10">
                <ScrambleHeading text="LINE UP" />
              </h3>
              <div className="space-y-2.5">
                {eventConfig.lineup.map((slot, i) => (
                  <motion.div
                    key={`${slot.artist}-${i}`}
                    {...fadeUp(i * 0.1)}
                    className="flex items-center justify-between p-4 border border-[#722F37]/40 bg-black/50"
                  >
                    <span className="uncensored-headline text-xl sm:text-2xl">{slot.artist}</span>
                    <span className="landing-body text-xs tracking-[0.2em] text-[#e8cf8f]">{slot.time}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ================= CÓMO CONSEGUIR TU ACCESO ================= */}
        <section className="py-24 sm:py-32 px-5 uncensored-glass border-y border-white/5">
          <div className="max-w-2xl mx-auto">
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-4 text-center">
              <ScrambleHeading text="CÓMO CONSEGUIR TU ACCESO" />
            </h3>
            <p className="landing-body text-sm text-[#FCF8F0]/70 text-center mb-10">
              403 {d.city} funciona mediante solicitud y aprobación previa.
            </p>
            <ol className="landing-body space-y-2.5 max-w-md mx-auto">
              {[
                'Ingresa a 403events.com.',
                `Selecciona ${d.city}.`,
                'Completa tu solicitud de acceso.',
                'Nuestro equipo revisará tu perfil.',
                'Si eres aceptado, recibirás las instrucciones de compra.',
                'Compra tu entrada en máximo 24 horas.',
                'Recibe tu QR personal.',
                'Presenta tu QR y documento de identidad al ingresar.',
              ].map((step, i) => (
                <motion.li key={step} {...fadeUp(i * 0.06)} className="flex items-baseline gap-4 text-sm text-[#FCF8F0]/80">
                  <span className="uncensored-headline text-2xl text-[#722F37] w-6 shrink-0 text-right">{i + 1}</span>
                  {step}
                </motion.li>
              ))}
            </ol>
            <div className="landing-body text-xs text-[#FCF8F0]/45 text-center mt-10 space-y-1.5 max-w-lg mx-auto">
              <p>Enviar una solicitud no garantiza la aprobación ni reserva una entrada.</p>
              <p>
                Si eres aceptado, tienes 24 horas para comprar tu entrada, siempre que todavía exista disponibilidad en la
                localidad seleccionada.
              </p>
            </div>
          </div>
        </section>

        {/* ================= LOCALIDADES (desde King) ================= */}
        {tiers.length > 0 && (
          <section className="py-24 sm:py-32 px-5">
            <div className="max-w-3xl mx-auto">
              <h3 className="uncensored-headline text-4xl sm:text-5xl mb-10 text-center">
                <ScrambleHeading text="LOCALIDADES" />
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {tiers.map((tier, i) => (
                  <motion.div
                    key={tier.id}
                    {...fadeUp(i * 0.1)}
                    className={`p-5 sm:p-6 border transition-colors ${
                      tier.soldOut
                        ? 'border-[#722F37] bg-[#722F37]/25'
                        : 'border-[#722F37]/50 bg-black/60 hover:border-[#e8cf8f]/50'
                    }`}
                  >
                    <p
                      className={`uncensored-headline text-2xl sm:text-3xl ${
                        tier.soldOut ? 'text-[#c25a66] line-through decoration-[#722F37] decoration-2' : 'text-[#e8cf8f]'
                      }`}
                    >
                      {tier.name.toUpperCase()}
                    </p>
                    {tier.soldOut && (
                      <p className="landing-body text-[10px] font-bold tracking-[0.3em] text-[#FCF8F0] bg-[#722F37] inline-block px-2 py-1 mt-2 uppercase">
                        Agotado
                      </p>
                    )}
                    {tier.isGroupTier && tier.groupSize ? (
                      <p className="landing-body text-[10px] tracking-[0.25em] text-[#FCF8F0]/50 mt-1 uppercase">
                        Para {tier.groupSize} personas
                      </p>
                    ) : null}
                    {tier.description && (
                      <p className="landing-body text-sm text-[#FCF8F0]/70 leading-relaxed mt-3">{tier.description}</p>
                    )}
                    {tier.perks && tier.perks.length > 0 && (
                      <ul className="landing-body mt-3 space-y-1 text-xs text-[#FCF8F0]/60">
                        {tier.perks.map(perk => (
                          <li key={perk}>· {perk}</li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                ))}
              </div>
              <p className="landing-body text-xs text-[#FCF8F0]/45 text-center mt-8">
                Las localidades son limitadas y pueden agotarse antes de la fecha del evento.
              </p>
            </div>
          </section>
        )}

        {/* ================= FAQ ================= */}
        <section className="py-24 sm:py-32 px-5">
          <div className="max-w-2xl mx-auto">
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-10 text-center">
              <ScrambleHeading text="PREGUNTAS FRECUENTES" />
            </h3>
            <div className="landing-body divide-y divide-white/10 border-y border-white/10">
              {faq.map(item => (
                <details key={item.q} className="group py-4">
                  <summary className="flex items-center justify-between gap-4 cursor-pointer text-sm sm:text-base text-[#FCF8F0]">
                    {item.q}
                    <ChevronDown className="w-4 h-4 text-[#e8cf8f] shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="text-sm text-[#FCF8F0]/60 leading-relaxed mt-3">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ================= CIERRE ================= */}
        <section className="py-24 sm:py-32 px-5 text-center bg-gradient-to-b from-transparent via-[#722F37]/20 to-black">
          <h3 className="uncensored-headline text-4xl sm:text-6xl mb-8">
            <ScrambleHeading text={`${d.cityUpper}, TU SOLICITUD ESTÁ ABIERTA`} />
          </h3>
          <div className="landing-body space-y-1.5 text-sm text-[#FCF8F0]/70 mb-10">
            <p>La dirección todavía no es pública.</p>
            <p>La experiencia todavía no ha sido revelada por completo.</p>
            <p>Tu acceso todavía debe ser aprobado.</p>
          </div>
          <p className="landing-body text-xs tracking-[0.3em] text-[#e8cf8f] mb-8">
            {d.dayMonth} · {d.time} · +{d.minAge}
          </p>
          <button
            onClick={goRequest}
            onMouseEnter={() => sound.playButtonHover()}
            className="landing-body min-h-[44px] px-10 py-3.5 bg-[#722F37] hover:bg-[#8a3942] border border-[#e8cf8f]/40 text-[#FCF8F0] text-xs tracking-[0.3em] font-semibold transition-colors"
          >
            {isCitySoldOut(eventConfig) ? 'SOLD OUT · ACCEDER' : 'SOLICITA TU ACCESO'}
          </button>
          <p className="uncensored-headline text-3xl sm:text-4xl text-[#e8cf8f] mt-12">
            <FlickerWord text="NO TODOS ENTRAN." />
          </p>
        </section>
      </div>
    </div>
  );
};
