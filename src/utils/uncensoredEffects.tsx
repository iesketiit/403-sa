import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ScrambleText } from '../components/ScrambleText';

// Técnicas visuales de la estética "Uncensored" (glitch, flicker, tipografía
// Bebas Neue) — extraídas de UncensoredView.tsx para poder reusarlas en
// otras piezas (como el blog de ciudad) sin duplicar el código.

// Carga Bebas Neue SOLO cuando hace falta (Uncensored, o el blog de ciudad
// con el mismo look) — nunca se pide en el resto del sitio, así que no
// afecta el rendimiento de las demás páginas.
export function useUncensoredFont() {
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

// Poppins para los textos secundarios de las plantillas de ciudad (regla de
// marca) — también se pide solo cuando se usa, igual que Bebas Neue.
export function usePoppinsFont() {
  useEffect(() => {
    const id = 'poppins-font-link';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600&display=swap';
    document.head.appendChild(link);
  }, []);
}

// Título que se "descifra" letra por letra la PRIMERA VEZ que entra en
// pantalla al hacer scroll (no apenas se monta el componente).
export const ScrambleHeading: React.FC<{ text: string }> = ({ text }) => {
  const [entered, setEntered] = useState(false);
  return (
    <motion.span onViewportEnter={() => setEntered(true)} viewport={{ once: true, amount: 0.6 }}>
      <ScrambleText text={text} autoStart={false} trigger={entered || undefined} duration={1100} />
    </motion.span>
  );
};

// Palabra con cada letra titilando de forma independiente y al azar —
// como una señal corrupta/interferida. Puro CSS, cada letra arranca su
// parpadeo en un momento distinto para que nunca se vea sincronizado.
export const FlickerWord: React.FC<{ text: string; className?: string }> = ({ text, className }) => (
  <span className={className}>
    {text.split('').map((ch, i) => (
      <span
        key={i}
        className="uncensored-flicker-letter"
        style={{ animationDelay: `${(i * 0.37) % 2.6}s` }}
      >
        {/* inline-block colapsa los espacios normales — se usa uno duro */}
        {ch === ' ' ? '\u00A0' : ch}
      </span>
    ))}
  </span>
);

// CSS compartido del look "Uncensored" — headline en Bebas Neue, efecto
// glitch (capas de color desfasadas), glass (paneles esmerilados) y el
// parpadeo letra por letra. Se monta una vez por página que lo use.
export const UncensoredStyles: React.FC = () => (
  <style>{`
    .uncensored-headline {
      font-family: 'Bebas Neue', 'Cinzel', sans-serif;
      letter-spacing: 0.04em;
    }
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
    .uncensored-glass {
      background: rgba(255, 255, 255, 0.04);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }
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
);
