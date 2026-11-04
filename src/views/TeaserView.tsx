import React, { useEffect, useRef, useState } from "react";
import { Images, Volume2, VolumeX } from "lucide-react";

// Inicio en modo "Próximamente": sin ciudades. "Tu amante o tu amigo ·
// Próximamente · No todos entran", video de fondo, la canción de la campaña
// y un único botón activo: la Galería. Se activa/desactiva en main.tsx
// (TEASER_MODE).
//
// · Video a pantalla completa en celular (vertical) y en compu (horizontal),
//   difuminado para que no se vean los rostros. Título arriba en el cielo,
//   "No todos entran" y la galería abajo en el pasto.
// · Música: /media/tu-amigo-o-tu-amante.mp3 ya viene recortada desde el
//   0:54 con fade de entrada (a los 0:57 suena completa). Los navegadores
//   no dejan sonar audio hasta que la persona toca la pantalla: suena al
//   primer toque/clic, y hay un botón para silenciarla.

const SKY = "#e5dcd9";
const SKY_LIGHT = "#ece2e0";
const FIELD_DEEP = "#18221c";
const WINE = "#8e1f22";
const WINE_BRAND = "#722F37";
const CREAM = "#f3e3c7";
const INK = "#141010";

const VIDEO = "/media/amantes-720x1280.mp4";
const POSTER = "/media/amantes-poster.jpg";
const VIDEO_DESKTOP = "/media/amantes-1280x720.mp4";
const POSTER_DESKTOP = "/media/amantes-poster-1280.jpg";
const SONG = "/media/tu-amigo-o-tu-amante.mp3";
const VOLUME = 0.85;

const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&display=swap";

const script: React.CSSProperties = {
  fontFamily:
    "'Pinyon Script 403', 'Pinyon Script', 'Snell Roundhand', 'Apple Chancery', cursive",
  color: WINE,
  fontWeight: 400,
};
const serif: React.CSSProperties = {
  fontFamily: "'Libre Caslon Text', 'Cormorant Garamond', Georgia, serif",
};
const poppins: React.CSSProperties = { fontFamily: "Poppins, sans-serif" };

// Sube el volumen poco a poco (fade) en vez de entrar de golpe.
const fadeTo = (audio: HTMLAudioElement, target: number, ms: number) => {
  const start = audio.volume;
  const t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    audio.volume = start + (target - start) * k;
    if (k < 1) requestAnimationFrame(step);
    else if (target === 0) audio.pause();
  };
  requestAnimationFrame(step);
};

const Title: React.FC<{ desktop?: boolean }> = ({ desktop }) => (
  <div className="text-center select-none" style={{ color: INK }}>
    <h1 className="leading-none">
      <span
        className={`t403-rise block ${desktop ? "text-[min(7vw,14vh)] -ml-[3vw]" : "text-[19vw] -ml-[4vw]"}`}
        style={{ ...script, animationDelay: ".2s" }}
      >
        Tu amante
      </span>
      <span
        className={`t403-rise block ${desktop ? "text-[min(3vw,6vh)] -mt-[1vh]" : "text-[9vw] -mt-[2vw]"}`}
        style={{ ...serif, color: INK, animationDelay: ".55s" }}
      >
        o tu
      </span>
      <span
        className={`t403-rise block ${desktop ? "text-[min(7.8vw,15.5vh)] -mt-[2vh] ml-[5vw]" : "text-[21vw] -mt-[5vw] ml-[10vw]"}`}
        style={{ ...script, animationDelay: ".9s" }}
      >
        amigo
      </span>
    </h1>
    <p
      className={`t403-fade uppercase ${desktop ? "mt-[3vh] text-base tracking-[0.7em]" : "mt-8 text-sm tracking-[0.55em]"}`}
      style={{ ...serif, color: INK, animationDelay: "1.4s" }}
    >
      Próximamente
    </p>
  </div>
);

const GalleryButton: React.FC = () => (
  <a
    href="/galeria"
    className="inline-flex items-center gap-3 px-9 py-4 text-xs sm:text-sm tracking-[0.35em] uppercase border transition-colors"
    style={{
      background: WINE_BRAND,
      borderColor: `${CREAM}55`,
      color: CREAM,
      ...poppins,
    }}
    onMouseEnter={(e) => (e.currentTarget.style.background = "#8a3942")}
    onMouseLeave={(e) => (e.currentTarget.style.background = WINE_BRAND)}
  >
    <Images className="w-4 h-4" />
    Ver galería
  </a>
);

const Legal: React.FC<{ color: string }> = ({ color }) => (
  <nav
    className="flex justify-center gap-4 text-[10px]"
    style={{ color, ...poppins }}
  >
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
);

// Solo se monta UN video (el de celular o el de compu), así no se descargan dos.
const useIsDesktop = () => {
  const q = "(min-width: 1024px)";
  const [desk, setDesk] = useState(
    () => typeof window !== "undefined" && window.matchMedia(q).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setDesk(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desk;
};

export const TeaserView: React.FC = () => {
  const isDesktop = useIsDesktop();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    document.title = "403 · Tu amante o tu amigo · Próximamente";
    // Cualquier link viejo de ciudad queda en el inicio limpio.
    if (window.location.pathname !== "/")
      window.history.replaceState({}, "", "/");
    if (!document.querySelector(`link[href="${FONTS_HREF}"]`)) {
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = FONTS_HREF;
      document.head.appendChild(l);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    const prev = meta?.getAttribute("content");
    meta?.setAttribute("content", SKY);
    return () => {
      if (meta && prev) meta.setAttribute("content", prev);
    };
  }, []);

  // Música: intenta sonar sola; si el navegador no deja, suena al primer
  // toque, clic o tecla (y no vuelve a sonar sola si la silenciaron).
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const start = () => {
      if (mutedRef.current || !audio.paused) return;
      audio.volume = 0;
      audio
        .play()
        .then(() => {
          setPlaying(true);
          fadeTo(audio, VOLUME, 1500);
          off();
        })
        .catch(() => {
          /* todavía sin permiso: espera el primer toque */
        });
    };
    const events = ["pointerdown", "touchend", "keydown"] as const;
    const off = () =>
      events.forEach((ev) => window.removeEventListener(ev, start));
    events.forEach((ev) =>
      window.addEventListener(ev, start, { passive: true }),
    );
    start();
    return () => {
      off();
      audio.pause();
    };
  }, []);

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      mutedRef.current = true;
      setMuted(true);
      setPlaying(false);
      fadeTo(audio, 0, 600);
    } else {
      mutedRef.current = false;
      setMuted(false);
      audio.volume = 0;
      audio
        .play()
        .then(() => {
          setPlaying(true);
          fadeTo(audio, VOLUME, 1200);
        })
        .catch(() => undefined);
    }
  };

  return (
    <div
      className="t403-root relative min-h-[100svh]"
      style={{ background: FIELD_DEEP, color: CREAM }}
    >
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
        @keyframes t403-pulse { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
        .t403-rise { animation: t403-rise 1.4s cubic-bezier(.2,.7,.2,1) both }
        .t403-fade { animation: t403-fade 1.8s ease both }
        .t403-pulse { animation: t403-pulse 2s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .t403-rise, .t403-fade, .t403-pulse { animation: none !important } }
      `}</style>

      <audio ref={audioRef} src={SONG} loop preload="metadata" />

      {/* Video a pantalla completa (vertical en celular, horizontal en compu),
         difuminado para que no se vean los rostros. */}
      <div className="relative min-h-[100svh] flex flex-col overflow-hidden">
        <video
          key={isDesktop ? "d" : "m"}
          className="absolute inset-0 w-full h-full object-cover"
          src={isDesktop ? VIDEO_DESKTOP : VIDEO}
          poster={isDesktop ? POSTER_DESKTOP : POSTER}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
        {/* Cielo más claro arriba (para el título) y pasto más oscuro abajo. */}
        <div
          className="absolute inset-x-0 top-0 h-[55%] pointer-events-none"
          style={{
            background: `linear-gradient(${SKY_LIGHT}d9 0%, ${SKY}99 55%, transparent 100%)`,
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[45%] pointer-events-none"
          style={{
            background: `linear-gradient(transparent, ${FIELD_DEEP}cc 55%, ${FIELD_DEEP} 100%)`,
          }}
        />

        <div className={`relative z-10 px-4 ${isDesktop ? "pt-[5vh]" : "pt-16"}`}>
          <Title desktop={isDesktop} />
        </div>

        <div className={`relative z-10 mt-auto px-6 text-center ${isDesktop ? "pb-[4vh]" : "pb-8"}`}>
          <p
            className={`t403-fade font-marcellus tracking-[0.55em] uppercase ${isDesktop ? "text-base mb-6" : "text-sm mb-7"}`}
            style={{ color: CREAM, animationDelay: "1.8s" }}
          >
            No todos entran
          </p>
          <div className="t403-fade" style={{ animationDelay: "2.1s" }}>
            <GalleryButton />
            <p className="mt-3 text-[11px]" style={{ color: `${CREAM}b3`, ...poppins }}>
              Revive la última noche y descarga tus fotos
            </p>
          </div>
          <div className={isDesktop ? "mt-5" : "mt-7"}>
            <Legal color={`${CREAM}66`} />
          </div>
        </div>
      </div>

      {/* Botón de sonido */}
      <button
        onClick={toggleSound}
        className="fixed z-20 right-4 top-4 lg:right-6 lg:top-6 flex items-center gap-2 px-3 py-2 rounded-full border backdrop-blur-sm"
        style={{
          background: "#00000059",
          borderColor: `${CREAM}40`,
          color: CREAM,
          ...poppins,
        }}
        aria-label={playing ? "Silenciar música" : "Activar música"}
      >
        {playing ? (
          <Volume2 className="w-4 h-4" />
        ) : (
          <VolumeX className="w-4 h-4" />
        )}
        {!playing && !muted && (
          <span className="t403-pulse text-[10px] tracking-[0.2em] uppercase">
            Toca para escuchar
          </span>
        )}
      </button>
    </div>
  );
};

export default TeaserView;
