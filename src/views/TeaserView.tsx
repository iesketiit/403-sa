import React, { useEffect, useRef, useState } from "react";
import { Images, Volume2, VolumeX, Play, MapPin } from "lucide-react";
import { ShatteringMask } from "../components/ShatteringMask";
import { ScrambleText } from "../components/ScrambleText";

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

const VIDEO = "/media/amantes-720x1280-v2.mp4";
const POSTER = "/media/amantes-poster.jpg";
const VIDEO_DESKTOP = "/media/amantes-1280x720-v2.mp4";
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

const Title: React.FC<{ desktop?: boolean; soon?: boolean }> = ({ desktop, soon = true }) => (
  <div className="text-center select-none" style={{ color: INK }}>
    <h1 className="leading-none">
      <span
        className={`t403-rise block ${desktop ? "text-[min(7vw,14vh)] -ml-[3vw]" : "text-[19vw] -ml-[4vw]"}`}
        style={{ ...script, animationDelay: ".05s" }}
      >
        Tu amante
      </span>
      <span
        className={`t403-rise block ${desktop ? "text-[min(3vw,6vh)] -mt-[1vh]" : "text-[9vw] -mt-[2vw]"}`}
        style={{ ...serif, color: INK, animationDelay: ".25s" }}
      >
        o tu
      </span>
      <span
        className={`t403-rise block ${desktop ? "text-[min(7.8vw,15.5vh)] -mt-[2vh] ml-[5vw]" : "text-[21vw] -mt-[5vw] ml-[10vw]"}`}
        style={{ ...script, animationDelay: ".45s" }}
      >
        amigo
      </span>
    </h1>
    {soon && (
      <p
        className={`t403-fade uppercase ${desktop ? "mt-[3vh] text-base tracking-[0.7em]" : "mt-8 text-sm tracking-[0.55em]"}`}
        style={{ ...serif, color: INK, animationDelay: ".8s" }}
      >
        Próximamente
      </p>
    )}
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

// Ciudades activas para la portada. Se piden con un fetch directo a la API
// (la tabla events es pública) para no descargar supabase-js aquí: así la
// portada carga rápido.
interface City {
  city: string;
  slug: string;
  status: "open" | "coming_soon";
}

const useCities = () => {
  const [cities, setCities] = useState<City[]>([]);
  useEffect(() => {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    if (!url || !key) return;
    const ctrl = new AbortController();
    fetch(
      `${url}/rest/v1/events?select=city,slug,status,display_order` +
        "&archived=eq.false&unlisted=eq.false&status=in.(open,coming_soon)" +
        "&order=display_order.asc.nullslast",
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: ctrl.signal },
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: City[]) => setCities(Array.isArray(rows) ? rows.filter((c) => c.slug) : []))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, []);
  return cities;
};

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

const CityButtons: React.FC<{ cities: City[] }> = ({ cities }) => (
  <div className="flex flex-wrap justify-center gap-3 mb-6">
    {cities.map((c) =>
      c.status === "open" ? (
        <a
          key={c.slug}
          href={`/${c.slug}`}
          className="inline-flex items-center gap-3 px-8 py-3.5 text-xs sm:text-sm tracking-[0.35em] uppercase border transition-colors"
          style={{ borderColor: `${CREAM}b3`, color: CREAM, background: "#00000040", ...poppins }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#00000080")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "#00000040")}
        >
          <MapPin className="w-4 h-4" />
          {titleCase(c.city)}
        </a>
      ) : (
        <span
          key={c.slug}
          className="inline-flex items-center gap-3 px-8 py-3.5 text-xs sm:text-sm tracking-[0.35em] uppercase border"
          style={{ borderColor: `${CREAM}40`, color: `${CREAM}99`, ...poppins }}
        >
          <MapPin className="w-4 h-4" />
          {titleCase(c.city)}
          <span className="text-[10px] tracking-[0.25em] opacity-80">· Abre pronto</span>
        </span>
      ),
    )}
  </div>
);

// Anillo de texto girando alrededor del botón de play (celular).
const RitualRing: React.FC = () => (
  <svg
    viewBox="0 0 200 200"
    className="absolute inset-0 w-full h-full pointer-events-none t403-spin"
  >
    <path
      id="t403-ring"
      d="M 100,100 m -82,0 a 82,82 0 1,1 164,0 a 82,82 0 1,1 -164,0"
      fill="none"
    />
    <text
      style={{
        fill: "#ac9d84",
        fontSize: "9.5px",
        letterSpacing: "0.35em",
        opacity: 0.75,
        fontFamily: "Marcellus, serif",
      }}
    >
      <textPath href="#t403-ring" startOffset="0%">
        TU AMANTE · O TU AMIGO · NO TODOS ENTRAN ·
      </textPath>
    </text>
  </svg>
);

type Gate = "idle" | "shattering" | "revealed";
const GATE_KEY = "403-teaser-revealed";
const SHATTER_SECONDS = 2.4;

export const TeaserView: React.FC = () => {
  const isDesktop = useIsDesktop();
  const cities = useCities();
  const anyOpen = cities.some((c) => c.status === "open");
  // Entrada: en compu se rompe la máscara; en celular, botón de play. Si ya
  // entró en esta pestaña (ej. vuelve de la galería), no se repite.
  const [gate, setGate] = useState<Gate>(() => {
    try {
      return sessionStorage.getItem(GATE_KEY) === "1" ? "revealed" : "idle";
    } catch {
      return "idle";
    }
  });
  const reveal = () => {
    setGate("revealed");
    try {
      sessionStorage.setItem(GATE_KEY, "1");
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
  };
  const enter = () => {
    if (gate !== "idle") return;
    // El toque de entrada también arranca el video (en iPhone con ahorro de
    // batería no arranca solo y mostraba su propio botón de play encima).
    document.querySelectorAll<HTMLVideoElement>(".t403-root video").forEach((v) => {
      v.muted = true;
      v.play().catch(() => undefined);
    });
    if (isDesktop) setGate("shattering");
    else reveal();
  };
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Vigilante del video: si el navegador lo pausa (ahorro de batería,
  // cambio de pestaña, se cortó la descarga), lo vuelve a arrancar solo.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const kick = () => {
      if (document.hidden || !v.paused) return;
      v.muted = true;
      v.play().catch(() => undefined);
    };
    const onVisible = () => !document.hidden && kick();
    v.addEventListener("pause", kick);
    v.addEventListener("stalled", kick);
    v.addEventListener("canplay", kick);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(kick, 2500);
    kick();
    return () => {
      v.removeEventListener("pause", kick);
      v.removeEventListener("stalled", kick);
      v.removeEventListener("canplay", kick);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [isDesktop]);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);

  useEffect(() => {
    document.title = "403 · Tu amante o tu amigo";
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
          font-display: swap;
        }
        @keyframes t403-rise { from { opacity: 0; transform: translateY(18px) } to { opacity: 1; transform: none } }
        @keyframes t403-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes t403-pulse { 0%,100% { opacity: .55 } 50% { opacity: 1 } }
        .t403-root video::-webkit-media-controls,
        .t403-root video::-webkit-media-controls-start-playback-button,
        .t403-root video::-webkit-media-controls-overlay-play-button { display: none !important; -webkit-appearance: none; }
        @keyframes t403-spinkf { to { transform: rotate(360deg) } }
        .t403-spin { animation: t403-spinkf 22s linear infinite; transform-origin: 50% 50% }
        .t403-rise { animation: t403-rise 1s cubic-bezier(.2,.7,.2,1) both }
        .t403-fade { animation: t403-fade 1s ease both }
        .t403-pulse { animation: t403-pulse 2s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .t403-rise, .t403-fade, .t403-pulse { animation: none !important } }
      `}</style>

      <audio ref={audioRef} src={SONG} loop preload="metadata" />

      {/* Video a pantalla completa (vertical en celular, horizontal en compu). */}
      <div className="relative min-h-[100svh] flex flex-col overflow-hidden">
        <video
          ref={videoRef}
          key={isDesktop ? "d" : "m"}
          className="absolute inset-0 w-full h-full object-cover"
          src={isDesktop ? VIDEO_DESKTOP : VIDEO}
          poster={isDesktop ? POSTER_DESKTOP : POSTER}
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          controls={false}
          preload="auto"
        />
        {/* Cielo más claro arriba (para el título) y pasto más oscuro abajo. */}
        <div
          className="absolute inset-x-0 top-0 h-[55%] pointer-events-none"
          style={{
            background: `linear-gradient(${SKY_LIGHT}a6 0%, ${SKY}59 50%, transparent 100%)`,
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[45%] pointer-events-none"
          style={{
            background: `linear-gradient(transparent, ${FIELD_DEEP}cc 55%, ${FIELD_DEEP} 100%)`,
          }}
        />

        {/* El contenido entra apenas la máscara empieza a romperse (no al final). */}
        {gate !== "idle" && (
          <>
            <div
              className={`relative z-10 px-4 ${isDesktop ? "pt-[3vh]" : "pt-6"}`}
            >
              <img
                src="/logo-403.png"
                alt="403"
                className={`t403-fade mx-auto w-auto ${isDesktop ? "h-[min(5vh,2.6rem)] mb-[1.5vh]" : "h-8 mb-5"}`}
                style={{ filter: "drop-shadow(0 1px 6px rgba(0,0,0,.25))" }}
              />
              <Title desktop={isDesktop} soon={!anyOpen} />
            </div>

            <div
              className={`relative z-10 mt-auto px-6 text-center ${isDesktop ? "pb-[4vh]" : "pb-8"}`}
            >
              <p
                className={`t403-fade font-marcellus tracking-[0.55em] uppercase ${isDesktop ? "text-base mb-6" : "text-sm mb-7"}`}
                style={{ color: CREAM, animationDelay: "1s" }}
              >
                No todos entran
              </p>
              <div className="t403-fade" style={{ animationDelay: "1.2s" }}>
                {cities.length > 0 && <CityButtons cities={cities} />}
                <GalleryButton />
                <p
                  className="mt-3 text-[11px]"
                  style={{ color: `${CREAM}b3`, ...poppins }}
                >
                  Revive la última noche y descarga tus fotos
                </p>
              </div>
              <div className={isDesktop ? "mt-5" : "mt-7"}>
                <Legal color={`${CREAM}66`} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Entrada: máscara que se rompe (compu) o botón de play (celular). */}
      {gate !== "revealed" && (
        <div
          className="fixed inset-0 z-30 flex flex-col items-center justify-center px-6 text-center select-none"
          style={{
            background: gate === "shattering" ? "transparent" : "#050203",
            transition: "background .9s ease",
            // Mientras se rompe, los clics pasan a la página de abajo.
            pointerEvents: gate === "shattering" ? "none" : undefined,
          }}
        >
          <button
            type="button"
            onClick={enter}
            disabled={gate !== "idle"}
            aria-label="Entrar"
            className={`relative transition-transform duration-500 ${
              gate === "idle" ? "hover:scale-[1.03] active:scale-[0.98]" : ""
            } ${isDesktop ? "w-[26rem]" : "w-44 h-44"}`}
          >
            {isDesktop ? (
              <>
                {gate === "idle" && (
                  <div
                    className="absolute inset-0 -z-10 blur-3xl rounded-full scale-75"
                    style={{ background: `${WINE_BRAND}55` }}
                  />
                )}
                <ShatteringMask
                  phase={gate}
                  duration={SHATTER_SECONDS}
                  onDone={reveal}
                />
              </>
            ) : (
              <div className="relative w-44 h-44 mx-auto flex items-center justify-center">
                <RitualRing />
                <div
                  className="relative w-28 h-28 rounded-full border flex items-center justify-center"
                  style={{
                    borderColor: `${CREAM}26`,
                    background: "#0000008c",
                    boxShadow: `0 0 40px ${WINE_BRAND}66`,
                  }}
                >
                  <Play
                    className="w-7 h-7 translate-x-0.5"
                    style={{ color: `${CREAM}e6` }}
                    fill="currentColor"
                  />
                </div>
              </div>
            )}
          </button>
          {gate === "idle" && (
            <button
              type="button"
              onClick={enter}
              className="mt-6 text-[10px] sm:text-xs font-marcellus tracking-[0.45em] uppercase"
              style={{ color: "#ac9d84" }}
            >
              <ScrambleText
                text={isDesktop ? "ROMPE LA MÁSCARA" : "TOCA PARA ENTRAR"}
                duration={700}
              />
            </button>
          )}
        </div>
      )}

      {/* Botón de sonido */}
      {gate === "revealed" && (
        <button
          onClick={toggleSound}
          className="fixed z-20 right-4 top-4 lg:right-6 lg:top-6 flex items-center gap-2 px-3 py-2 rounded-full border"
          style={{
            background: "#00000080",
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
          {!playing && !muted && isDesktop && (
            <span className="t403-pulse text-[10px] tracking-[0.2em] uppercase">
              Toca para escuchar
            </span>
          )}
        </button>
      )}
    </div>
  );
};

export default TeaserView;
