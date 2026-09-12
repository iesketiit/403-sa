import React, { useEffect, useRef, useState } from 'react';

interface ScrambleTextProps {
  text: string;
  className?: string;
  duration?: number; // ms totales del descifrado
  charset?: string;
  /** Si true, arranca apenas se monta. Si false, hay que disparar con `trigger`. */
  autoStart?: boolean;
  trigger?: unknown; // cambiar este valor reinicia la animación
}

const DEFAULT_CHARSET = '#%&*+=/\\<>{}01♱☠✕';

// Efecto tipo "descifrando código": el texto arranca como caracteres al azar
// y se va resolviendo de izquierda a derecha hasta mostrar el texto real.
// Encaja con la estética 403/hacker-ritual sin necesitar ninguna librería.
export const ScrambleText: React.FC<ScrambleTextProps> = ({
  text,
  className = '',
  duration = 900,
  charset = DEFAULT_CHARSET,
  autoStart = true,
  trigger,
}) => {
  const [display, setDisplay] = useState(autoStart ? text : text);
  const frameRef = useRef<number>();

  useEffect(() => {
    if (!autoStart && trigger === undefined) return;

    let start: number | null = null;
    const chars = text.split('');

    const step = (ts: number) => {
      if (start === null) start = ts;
      const elapsed = ts - start;
      const progress = Math.min(1, elapsed / duration);
      const resolvedCount = Math.floor(progress * chars.length);

      const next = chars
        .map((c, i) => {
          if (c === ' ') return ' ';
          if (i < resolvedCount) return c;
          return charset[Math.floor(Math.random() * charset.length)];
        })
        .join('');

      setDisplay(next);

      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        setDisplay(text);
      }
    };

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, duration, charset, trigger]);

  return <span className={className}>{display}</span>;
};
