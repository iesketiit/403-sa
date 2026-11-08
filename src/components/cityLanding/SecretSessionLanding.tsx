import React from 'react';
import { isCitySoldOut } from '../../utils/citySoldOut';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { EventConfig, ScreenView } from '../../types';
import { sound } from '../../utils/soundEngine';
import { getCityLandingData } from '../../utils/cityLanding';
import { useUncensoredFont, usePoppinsFont, UncensoredStyles, ScrambleHeading } from '../../utils/uncensoredEffects';

interface Props {
  eventConfig: EventConfig;
  onNavigate: (screen: ScreenView) => void;
}

// Frase "tachada" con una barra de censura que se retira al llegar a ella
// con el scroll — como un documento que se va desclasificando.
const Redacted: React.FC<{ text: string; className?: string; delay?: number }> = ({ text, className = '', delay = 0 }) => {
  const reduce = useReducedMotion();
  return (
    <span className={`relative inline-block ${className}`}>
      {text}
      {!reduce && (
        <motion.span
          aria-hidden
          initial={{ scaleX: 1 }}
          whileInView={{ scaleX: 0 }}
          viewport={{ once: true, amount: 0.8 }}
          transition={{ duration: 0.7, delay: 0.25 + delay, ease: 'easeInOut' }}
          style={{ originX: 1 }}
          className="absolute -inset-x-1 inset-y-0 bg-[#0d0d0d] border-y border-[#722F37]/60"
        />
      )}
    </span>
  );
};

// Dato que sigue clasificado (no se revela): barra negra fija.
const Classified: React.FC<{ width?: string }> = ({ width = 'w-28' }) => (
  <span
    title="Clasificado"
    className={`inline-block align-middle h-4 ${width} bg-[#0d0d0d] border border-[#722F37]/60`}
    aria-label="Información clasificada"
  />
);

// Sello "CONFIDENCIAL" que cae sobre el expediente al aparecer en pantalla.
const Stamp: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const reduce = useReducedMotion();
  return (
    <motion.span
      initial={reduce ? { opacity: 0.85, rotate: -8 } : { opacity: 0, scale: 1.8, rotate: -8 }}
      whileInView={{ opacity: 0.85, scale: 1, rotate: -8 }}
      viewport={{ once: true, amount: 0.6 }}
      transition={{ duration: 0.35, delay: 0.4, ease: 'easeIn' }}
      className={`uncensored-headline inline-block px-3 py-1 border-2 border-[#a3434d] text-[#a3434d] tracking-[0.2em] ${className}`}
    >
      {text}
    </motion.span>
  );
};

const FileLabel: React.FC<{ n: number; title: string }> = ({ n, title }) => (
  <div className="flex items-center gap-3 mb-4">
    <span className="font-mono-code text-[10px] tracking-[0.3em] text-[#a3434d]">
      ARCHIVO {String(n).padStart(2, '0')}
    </span>
    <span className="h-px flex-1 bg-white/10" />
    <span className="font-mono-code text-[10px] tracking-[0.3em] text-[#FCF8F0]/30 hidden sm:inline">{title}</span>
  </div>
);

// Plantilla "Secret Session" — edición íntima (base: texto de Tulcán), con
// estética de expediente clasificado: barras de censura que se retiran al
// hacer scroll, sello de confidencial, datos que siguen tachados y
// numeración de archivos. Sobria a propósito: negro, vinotinto y crema.
export const SecretSessionLanding: React.FC<Props> = ({ eventConfig, onNavigate }) => {
  useUncensoredFont();
  usePoppinsFont();
  const reduce = useReducedMotion();
  const d = getCityLandingData(eventConfig);
  // Las agotadas (marcadas en King) van al final.
  const tiers = [...(eventConfig.ticketTiers ?? [])].sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut));
  const hasLineup = eventConfig.lineup.length > 0;

  const goRequest = () => {
    sound.playPortalTransition();
    onNavigate('request-access');
  };

  const fadeUp = (delay = 0) => ({
    initial: { opacity: 0, y: reduce ? 0 : 14 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 },
    transition: { duration: 0.6, delay: reduce ? 0 : delay },
  });

  const faq: { q: string; a: string }[] = [
    {
      q: '¿Qué es Secret Session?',
      a: 'Es una edición más pequeña e íntima de 403, creada para un grupo reducido de asistentes y con mayor cercanía entre el público, el DJ y la producción.',
    },
    {
      q: '¿Es una fiesta privada?',
      a: 'Sí. Para ingresar debes enviar una solicitud y recibir una aprobación previa.',
    },
    {
      q: '¿Dónde se realizará?',
      a: 'La información completa del lugar será comunicada a las personas aceptadas cuando corresponda.',
    },
    { q: '¿Cuál es la edad mínima?', a: `El evento es exclusivamente para mayores de ${d.minAge} años.` },
    { q: '¿Hay código de vestimenta?', a: 'Sí. El código de vestimenta es elegante y es obligatorio para ingresar.' },
    {
      q: '¿Solicitar acceso garantiza una entrada?',
      a: 'No. Todas las solicitudes pasan por revisión y la capacidad es limitada.',
    },
    { q: '¿Puedo transferir mi entrada?', a: 'No. El QR es personal e intransferible.' },
    { q: '¿Qué debo presentar al ingresar?', a: 'Tu QR personal y un documento de identidad válido.' },
  ];

  // Numeración de archivos (el Line Up solo existe si ya hay artistas).
  let fileN = 0;
  const nextFile = () => ++fileN;

  return (
    <div className="relative w-full text-[#FCF8F0] landing-secret">
      <UncensoredStyles />
      <style>{`
        .landing-secret .landing-body { font-family: 'Poppins', 'Plus Jakarta Sans', sans-serif; }
        .landing-secret details > summary { list-style: none; }
        .landing-secret details > summary::-webkit-details-marker { display: none; }
      `}</style>

      <div className="relative bg-gradient-to-b from-transparent via-black to-black">
        {/* ================= PORTADA DEL EXPEDIENTE ================= */}
        <section className="min-h-screen flex flex-col items-center justify-center text-center px-5 py-24">
          <motion.span {...fadeUp()} className="font-mono-code text-[10px] sm:text-xs tracking-[0.35em] text-[#FCF8F0]/60">
            {d.dateLong} · +{d.minAge} · CUPOS LIMITADOS
          </motion.span>

          <motion.h2 {...fadeUp(0.1)} className="uncensored-headline text-6xl sm:text-8xl md:text-9xl leading-none mt-5">
            403 {d.cityUpper}
          </motion.h2>
          <div className="mt-3 flex items-center gap-4">
            <motion.span {...fadeUp(0.2)} className="uncensored-headline text-xl sm:text-3xl text-[#FCF8F0]/80 tracking-[0.15em]">
              SECRET SESSION
            </motion.span>
            <Stamp text="CONFIDENCIAL" className="text-sm sm:text-base" />
          </div>

          <div className="landing-body mt-10 space-y-1.5 text-sm sm:text-base text-[#FCF8F0]/75">
            {[
              'No será una fiesta masiva.',
              'No habrá espacio para una multitud cualquiera.',
              'Esta sesión fue creada para un círculo reducido.',
            ].map((line, i) => (
              <motion.p key={line} {...fadeUp(0.3 + i * 0.25)} className={i === 2 ? 'text-[#FCF8F0] font-medium' : ''}>
                {line}
              </motion.p>
            ))}
          </div>

          <motion.p {...fadeUp(1.1)} className="landing-body mt-8 max-w-xl text-sm text-[#FCF8F0]/65 leading-relaxed">
            403 llega a {d.city} con una edición más cercana, intensa y privada: una noche elegante donde la música, las
            luces y las personas estarán conectadas dentro de un mismo espacio.
          </motion.p>

          <p className="uncensored-headline text-2xl sm:text-4xl mt-10">
            <Redacted text="POCOS INVITADOS. UNA SOLA SESIÓN." delay={0.8} />
          </p>

          <motion.div
            animate={reduce ? undefined : { y: [0, 6, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="mt-12 text-[#FCF8F0]/40"
          >
            <ChevronDown className="w-5 h-5" />
          </motion.div>
        </section>

        {/* ================= FICHA ================= */}
        <section className="px-5 pb-24">
          <motion.div
            {...fadeUp()}
            className="relative max-w-xl mx-auto border border-white/10 bg-[#0b0708] shadow-[0_0_40px_rgba(114,47,55,0.15)]"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
              <span className="font-mono-code text-[10px] tracking-[0.25em] text-[#FCF8F0]/50">
                EXP. N.º 403-{d.cityUpper}
              </span>
              <span className="font-mono-code text-[10px] tracking-[0.25em] text-[#a3434d]">● CLASIFICADO</span>
            </div>
            <dl className="font-mono-code text-[11px] sm:text-xs tracking-[0.15em] divide-y divide-white/5">
              {[
                ['FORMATO', 'SECRET SESSION'],
                ['CIUDAD', d.cityUpper],
                ['FECHA', d.dateLong],
                ['HORA', null],
                ['UBICACIÓN', null],
                ['AFORO', 'LIMITADO'],
                ['EDAD MÍNIMA', `+${d.minAge}`],
                ['VESTIMENTA', 'ELEGANTE · OBLIGATORIA'],
                ['ESTADO DEL SOLICITANTE', 'PENDIENTE DE APROBACIÓN'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-5 py-3">
                  <dt className="text-[#FCF8F0]/40">{k}</dt>
                  <dd className={`text-right ${k === 'ESTADO DEL SOLICITANTE' ? 'text-[#e8cf8f]' : 'text-[#FCF8F0]/85'}`}>
                    {v ?? <Classified />}
                  </dd>
                </div>
              ))}
            </dl>
          </motion.div>
        </section>

        {/* ================= MÁS CERCA DE TODO ================= */}
        <section className="py-20 sm:py-28 px-5">
          <div className="max-w-2xl mx-auto">
            <FileLabel n={nextFile()} title="FORMATO" />
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6">
              <ScrambleHeading text="MÁS CERCA DE TODO" />
            </h3>
            <motion.div {...fadeUp()} className="landing-body space-y-4 text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed">
              <p>Secret Session transforma 403 en una experiencia íntima.</p>
              <p>
                La distancia entre el público y el DJ desaparece. La energía se concentra en una pista reducida, donde cada
                persona forma parte de lo que está sucediendo.
              </p>
              <p>Aquí no existen rincones desconectados de la fiesta.</p>
            </motion.div>
            <p className="uncensored-headline text-2xl sm:text-3xl mt-8">
              <Redacted text="TODOS ESTÁN DENTRO DE LA EXPERIENCIA." />
            </p>
          </div>
        </section>

        {/* ================= UNA SESIÓN SIN PAUSAS ================= */}
        <section className="py-20 sm:py-28 px-5 border-y border-white/5 bg-[#0b0708]/70">
          <div className="max-w-2xl mx-auto">
            <FileLabel n={nextFile()} title="MÚSICA" />
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6">
              <ScrambleHeading text="UNA SESIÓN SIN PAUSAS" />
            </h3>
            <motion.div {...fadeUp()} className="landing-body space-y-4 text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed">
              <p>La música será el centro de la noche.</p>
              <p>
                {d.genresCapitalized} se mezclarán dentro de una sesión continua, acompañada por iluminación roja, efectos
                visuales y momentos preparados exclusivamente para esta edición.
              </p>
            </motion.div>
            <p className="font-mono-code text-[10px] tracking-[0.3em] text-[#FCF8F0]/40 mt-10 mb-4">
              DURANTE LA NOCHE ENCONTRARÁS
            </p>
            <ul className="landing-body space-y-2 text-sm text-[#FCF8F0]/80">
              {[
                'DJs seleccionados por 403.',
                'Una pista cercana y envolvente.',
                'Producción de iluminación en tonos rojos y vinotinto.',
                'Experiencias fotográficas.',
                'Activaciones especiales.',
                'Contenido audiovisual producido durante la noche.',
                'Momentos que no serán anunciados previamente.',
              ].map((item, i) => (
                <motion.li key={item} {...fadeUp(i * 0.07)} className="flex items-start gap-3">
                  <span className="font-mono-code text-[#a3434d] text-xs mt-0.5">[✓]</span>
                  {item}
                </motion.li>
              ))}
            </ul>
            <p className="uncensored-headline text-2xl sm:text-3xl mt-10">
              <Redacted text="LO QUE PASE DENTRO PERTENECE A LA SESIÓN." />
            </p>
          </div>
        </section>

        {/* ================= CÓDIGO DE VESTIMENTA ================= */}
        <section className="py-20 sm:py-28 px-5">
          <div className="max-w-2xl mx-auto">
            <FileLabel n={nextFile()} title="CÓDIGO DE VESTIMENTA" />
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6">
              <ScrambleHeading text="TU ESTILO ES PARTE DE LA NOCHE" />
            </h3>
            <motion.div {...fadeUp()} className="landing-body space-y-4 text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed">
              <p className="text-[#FCF8F0] font-medium">El código de vestimenta elegante es obligatorio.</p>
              <p>
                Secret Session está diseñada para que cada asistente aporte a la atmósfera del lugar. No necesitas lo más
                costoso, pero sí presentarte a la altura de la noche.
              </p>
              <p className="text-[#FCF8F0]/50 text-xs sm:text-sm">
                Ropa deportiva, gorras o sandalias podrían no considerarse vestimenta elegante.
              </p>
            </motion.div>
            <p className="uncensored-headline text-2xl sm:text-3xl mt-8">
              <Redacted text="NO VENGAS A MIRAR. VEN A FORMAR PARTE." />
            </p>
          </div>
        </section>

        {/* ================= ESPACIO PEQUEÑO ================= */}
        <section className="py-20 sm:py-28 px-5 border-y border-white/5 bg-[#0b0708]/70">
          <div className="max-w-2xl mx-auto">
            <FileLabel n={nextFile()} title="EL ESPACIO" />
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-6">
              <ScrambleHeading text="CUANDO EL ESPACIO ES PEQUEÑO, TODO SE SIENTE MÁS" />
            </h3>
            <motion.div {...fadeUp()} className="landing-body space-y-4 text-sm sm:text-base text-[#FCF8F0]/70 leading-relaxed">
              <p>No necesitas un escenario lejano para vivir una gran experiencia.</p>
              <p>
                En 403 {d.city} sentirás al DJ a pocos metros, las luces sobre la pista y la energía de una comunidad
                seleccionada. Cada cambio musical, cada efecto y cada momento será visible desde cualquier punto.
              </p>
            </motion.div>
            <div className="mt-8 space-y-1">
              {['SIN DISTANCIAS.', 'SIN FILTROS.', 'SIN REPETICIÓN.'].map((line, i) => (
                <p key={line} className="uncensored-headline text-3xl sm:text-4xl">
                  <Redacted text={line} delay={i * 0.25} />
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* ================= LINE UP (solo si ya hay artistas en King) ================= */}
        {hasLineup && (
          <section className="py-20 sm:py-28 px-5">
            <div className="max-w-2xl mx-auto">
              <FileLabel n={nextFile()} title="LINE UP" />
              <h3 className="uncensored-headline text-4xl sm:text-5xl mb-8">
                <ScrambleHeading text="LINE UP" />
              </h3>
              <div className="font-mono-code border border-white/10 divide-y divide-white/5 bg-[#0b0708]">
                {eventConfig.lineup.map((slot, i) => (
                  <motion.div
                    key={`${slot.artist}-${i}`}
                    {...fadeUp(i * 0.08)}
                    className="flex items-center justify-between px-5 py-3.5"
                  >
                    <span className="uncensored-headline text-xl sm:text-2xl text-[#FCF8F0]">{slot.artist}</span>
                    <span className="text-xs tracking-[0.2em] text-[#a3434d]">{slot.time}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ================= CÓMO ENTRAR ================= */}
        <section className="py-20 sm:py-28 px-5">
          <div className="max-w-2xl mx-auto">
            <FileLabel n={nextFile()} title="PROTOCOLO DE ACCESO" />
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-4">
              <ScrambleHeading text="CÓMO ENTRAR A SECRET SESSION" />
            </h3>
            <p className="landing-body text-sm text-[#FCF8F0]/70 mb-8">
              403 {d.city} funciona mediante solicitud y aprobación previa.
            </p>
            <ol className="landing-body space-y-2.5">
              {[
                'Ingresa a 403events.com.',
                `Selecciona ${d.city}.`,
                'Completa tu solicitud.',
                'Nuestro equipo revisará tu perfil.',
                'Si eres aceptado, recibirás las instrucciones de compra.',
                'Completa el pago dentro del plazo indicado.',
                'Recibe tu QR personal.',
                'Presenta tu QR y documento de identidad al ingresar.',
              ].map((step, i) => (
                <motion.li key={step} {...fadeUp(i * 0.06)} className="flex items-baseline gap-4 text-sm text-[#FCF8F0]/80">
                  <span className="font-mono-code text-xs text-[#a3434d] w-7 shrink-0">{String(i + 1).padStart(2, '0')}</span>
                  {step}
                </motion.li>
              ))}
            </ol>
            <div className="landing-body text-xs text-[#FCF8F0]/45 mt-8 space-y-1.5">
              <p>Enviar una solicitud no garantiza el acceso ni reserva una entrada.</p>
              <p>Debido al formato reducido de Secret Session, las entradas pueden agotarse antes de la fecha establecida.</p>
            </div>
          </div>
        </section>

        {/* ================= LOCALIDADES (desde King) ================= */}
        {tiers.length > 0 && (
          <section className="py-20 sm:py-28 px-5 border-y border-white/5 bg-[#0b0708]/70">
            <div className="max-w-2xl mx-auto">
              <FileLabel n={nextFile()} title="LOCALIDADES" />
              <h3 className="uncensored-headline text-4xl sm:text-5xl mb-8">
                <ScrambleHeading text="LOCALIDADES" />
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {tiers.map((tier, i) => (
                  <motion.div
                    key={tier.id}
                    {...fadeUp(i * 0.1)}
                    className={`p-5 border ${tier.soldOut ? 'border-[#722F37] bg-[#722F37]/25' : 'border-white/10 bg-black'}`}
                  >
                    <p
                      className={`uncensored-headline text-2xl sm:text-3xl ${
                        tier.soldOut ? 'text-[#c25a66] line-through decoration-[#722F37] decoration-2' : 'text-[#FCF8F0]'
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
                      <p className="font-mono-code text-[10px] tracking-[0.25em] text-[#FCF8F0]/50 mt-1">
                        PARA {tier.groupSize} PERSONAS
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
              <p className="landing-body text-xs text-[#FCF8F0]/45 mt-6">
                Todas las localidades tienen disponibilidad limitada.
              </p>
            </div>
          </section>
        )}

        {/* ================= FAQ ================= */}
        <section className="py-20 sm:py-28 px-5">
          <div className="max-w-2xl mx-auto">
            <FileLabel n={nextFile()} title="PREGUNTAS" />
            <h3 className="uncensored-headline text-4xl sm:text-5xl mb-8">
              <ScrambleHeading text="PREGUNTAS FRECUENTES" />
            </h3>
            <div className="landing-body divide-y divide-white/10 border-y border-white/10">
              {faq.map(item => (
                <details key={item.q} className="group py-4">
                  <summary className="flex items-center justify-between gap-4 cursor-pointer text-sm sm:text-base text-[#FCF8F0]">
                    {item.q}
                    <ChevronDown className="w-4 h-4 text-[#a3434d] shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="text-sm text-[#FCF8F0]/60 leading-relaxed mt-3">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ================= CIERRE ================= */}
        <section className="py-24 sm:py-32 px-5 text-center bg-gradient-to-b from-transparent via-[#722F37]/10 to-black">
          <h3 className="uncensored-headline text-4xl sm:text-6xl mb-8">
            <ScrambleHeading text={`${d.cityUpper}, LA SESIÓN ESTÁ POR COMENZAR`} />
          </h3>
          <div className="landing-body space-y-1.5 text-sm text-[#FCF8F0]/70 mb-10 max-w-md mx-auto">
            <p>No necesitas miles de personas para vivir una noche inolvidable.</p>
            <p>Necesitas el espacio correcto, la música correcta y a las personas correctas.</p>
          </div>
          <p className="font-mono-code text-xs tracking-[0.3em] text-[#FCF8F0]/60 mb-8">
            {d.dayMonth} · +{d.minAge}
          </p>
          <button
            onClick={goRequest}
            onMouseEnter={() => sound.playButtonHover()}
            className="landing-body min-h-[44px] px-10 py-3.5 bg-black hover:bg-[#722F37]/30 border border-[#722F37] text-[#FCF8F0] text-xs tracking-[0.3em] font-semibold transition-colors"
          >
            {isCitySoldOut(eventConfig) ? 'SOLD OUT · ACCEDER' : 'SOLICITA TU ACCESO'}
          </button>
          <p className="font-mono-code text-[10px] tracking-[0.4em] text-[#FCF8F0]/40 mt-12">SECRET SESSION</p>
          <p className="uncensored-headline text-3xl sm:text-4xl mt-2">
            <Redacted text="NO TODOS ENTRAN." />
          </p>
        </section>
      </div>
    </div>
  );
};
