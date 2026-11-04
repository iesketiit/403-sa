import React, { useEffect } from 'react';
import { Images } from 'lucide-react';

// Inicio en modo "Próximamente": sin ciudades. Muestra la próxima temática
// ("Tu amante o tu amigo · Próximamente · No todos entran") y un único
// botón activo: la Galería. Se activa/desactiva en main.tsx
// (TEASER_MODE). Basado en la pieza de redes de la campaña.

const SKY = '#e5dcd9';
const SKY_LIGHT = '#ece2e0';
const FIELD = '#20291f';
const FIELD_DEEP = '#18221c';
const WINE = '#8e1f22';
const WINE_BRAND = '#722F37';
const CREAM = '#f3e3c7';
const INK = '#141010';

const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&display=swap';

export const TeaserView: React.FC = () => {
  useEffect(() => {
    document.title = '403 · Tu amante o tu amigo · Próximamente';
    // Cualquier link viejo de ciudad queda en el inicio limpio.
    if (window.location.pathname !== '/') window.history.replaceState({}, '', '/');
    if (!document.querySelector(`link[href="${FONTS_HREF}"]`)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = FONTS_HREF;
      document.head.appendChild(l);
    }
    // Barra del navegador en el celular del color del cielo.
    const meta = document.querySelector('meta[name="theme-color"]');
    const prev = meta?.getAttribute('content');
    meta?.setAttribute('content', SKY);
    return () => {
      if (meta && prev) meta.setAttribute('content', prev);
    };
  }, []);

  // Letra cursiva (Pinyon Script, licencia libre OFL) servida desde la propia
  // web: siempre se ve en cursiva, aunque Google Fonts no cargue.
  const script: React.CSSProperties = {
    fontFamily: "'Pinyon Script 403', 'Pinyon Script', 'Snell Roundhand', 'Apple Chancery', cursive",
    color: WINE,
    fontWeight: 400,
  };
  const serif: React.CSSProperties = { fontFamily: "'Libre Caslon Text', 'Cormorant Garamond', Georgia, serif" };

  return (
    <div className="min-h-[100svh] flex flex-col" style={{ background: FIELD_DEEP, color: CREAM }}>
      <style>{`
        @font-face {
          font-family: 'Pinyon Script 403';
          src: url('/fonts/pinyon-script-latin-400.woff2') format('woff2');
          font-weight: 400;
          font-style: normal;
          font-display: block;
        }
        @keyframes t403-rise { from { opacity: 0; transform: translateY(18px) } to { opacity: 1; transform: none } }
        @keyframes t403-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes t403-drift { from { transform: scale(1.06) translateX(-1%) } to { transform: scale(1.06) translateX(1%) } }
        .t403-rise { animation: t403-rise 1.4s cubic-bezier(.2,.7,.2,1) both }
        .t403-fade { animation: t403-fade 1.8s ease both }
        .t403-drift { animation: t403-drift 14s ease-in-out infinite alternate }
        @media (prefers-reduced-motion: reduce) { .t403-rise, .t403-fade, .t403-drift { animation: none !important } }
      `}</style>

      {/* Cielo + título */}
      <section
        className="relative text-center px-5 pt-14 sm:pt-20 pb-10 sm:pb-14"
        style={{ background: `linear-gradient(180deg, ${SKY_LIGHT} 0%, ${SKY} 100%)`, color: INK }}
      >
        <h1 className="relative mx-auto max-w-[44rem] leading-none select-none">
          <span
            className="t403-rise block text-[19vw] sm:text-[9.5rem] -ml-[4vw] sm:-ml-24"
            style={{ ...script, animationDelay: '.2s' }}
          >
            Tu amante
          </span>
          <span
            className="t403-rise block text-[9vw] sm:text-6xl -mt-[2vw] sm:-mt-4"
            style={{ ...serif, color: INK, animationDelay: '.55s' }}
          >
            o tu
          </span>
          <span
            className="t403-rise block text-[21vw] sm:text-[10.5rem] -mt-[5vw] sm:-mt-10 ml-[10vw] sm:ml-32"
            style={{ ...script, animationDelay: '.9s' }}
          >
            amigo
          </span>
        </h1>
        <p
          className="t403-fade mt-8 sm:mt-14 text-sm sm:text-lg tracking-[0.55em] sm:tracking-[0.7em] uppercase"
          style={{ ...serif, color: INK, animationDelay: '1.4s' }}
        >
          Próximamente
        </p>
      </section>

      {/* Foto: del cielo al campo */}
      <section className="relative h-[46vw] sm:h-[52vh] min-h-[220px] overflow-hidden" aria-hidden="true">
        <img
          src="/teaser-amantes.webp"
          alt=""
          className="t403-drift absolute inset-0 w-full h-full object-cover"
          style={{ objectPosition: '50% 55%' }}
        />
        <div className="absolute inset-x-0 top-0 h-1/4" style={{ background: `linear-gradient(${SKY}, transparent)` }} />
        <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: `linear-gradient(transparent, ${FIELD})` }} />
      </section>

      {/* Campo: aviso + galería */}
      <section
        className="flex-1 text-center px-6 pt-10 pb-14"
        style={{ background: `linear-gradient(180deg, ${FIELD} 0%, ${FIELD_DEEP} 100%)` }}
      >
        <div className="mx-auto max-w-xl">
          <p
            className="font-marcellus text-sm sm:text-base tracking-[0.55em] uppercase"
            style={{ color: CREAM }}
          >
            No todos entran
          </p>

          <div className="mt-8 h-px w-24 mx-auto" style={{ background: `${CREAM}40` }} />

          <a
            href="/galeria"
            className="mt-10 inline-flex items-center gap-3 px-9 py-4 text-xs sm:text-sm tracking-[0.35em] uppercase border transition-colors"
            style={{ background: WINE_BRAND, borderColor: `${CREAM}55`, color: CREAM, fontFamily: 'Poppins, sans-serif' }}
            onMouseEnter={e => (e.currentTarget.style.background = '#8a3942')}
            onMouseLeave={e => (e.currentTarget.style.background = WINE_BRAND)}
          >
            <Images className="w-4 h-4" />
            Ver galería
          </a>
          <p className="mt-3 text-[11px]" style={{ color: `${CREAM}99`, fontFamily: 'Poppins, sans-serif' }}>
            Revive la última noche y descarga tus fotos
          </p>

          <p className="mt-12 text-lg italic" style={{ ...serif, color: `${CREAM}cc` }}>
            403events.com
          </p>
          <nav className="mt-5 flex justify-center gap-4 text-[10px]" style={{ color: `${CREAM}55`, fontFamily: 'Poppins, sans-serif' }}>
            <a href="/privacidad" className="hover:underline">
              Privacidad
            </a>
            <a href="/terminos" className="hover:underline">
              Términos
            </a>
            <a href="/reembolsos" className="hover:underline">
              Reembolsos
            </a>
          </nav>
        </div>
      </section>
    </div>
  );
};

export default TeaserView;
