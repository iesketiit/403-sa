import React, { useEffect, useState } from 'react';

interface TerminalTypewriterProps {
  /** Frases a mostrar en secuencia, escritas letra por letra. */
  phrases: string[];
  className?: string;
  typingSpeedMs?: number;
  /** Cuánto se queda cada frase completa en pantalla antes de borrarse. */
  pauseMs?: number;
  /** false = se queda escrita en la última frase, sin borrar ni repetir. */
  loop?: boolean;
}

// Efecto "consola autorizando acceso": escribe cada frase letra por letra
// con un cursor parpadeante, la borra y pasa a la siguiente — para reforzar
// la identidad de marca ("NO TODOS ENTRAN", "CÓDIGO 403") en momentos
// clave (pantalla de carga, Conócenos) sin depender de una sola imagen.
export const TerminalTypewriter: React.FC<TerminalTypewriterProps> = ({
  phrases,
  className = '',
  typingSpeedMs = 55,
  pauseMs = 1400,
  loop = true,
}) => {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [displayed, setDisplayed] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const current = phrases[phraseIdx] ?? '';
    let timeout: ReturnType<typeof setTimeout>;

    if (!deleting && displayed.length < current.length) {
      timeout = setTimeout(() => setDisplayed(current.slice(0, displayed.length + 1)), typingSpeedMs);
    } else if (!deleting && displayed.length === current.length) {
      if (!loop && phraseIdx === phrases.length - 1) return;
      timeout = setTimeout(() => setDeleting(true), pauseMs);
    } else if (deleting && displayed.length > 0) {
      timeout = setTimeout(() => setDisplayed(current.slice(0, displayed.length - 1)), typingSpeedMs / 1.6);
    } else if (deleting && displayed.length === 0) {
      setDeleting(false);
      setPhraseIdx(prev => (prev + 1) % phrases.length);
    }

    return () => clearTimeout(timeout);
  }, [displayed, deleting, phraseIdx, phrases, typingSpeedMs, pauseMs, loop]);

  return (
    <span className={`inline-flex items-center ${className}`}>
      {displayed}
      <span className="terminal-cursor ml-0.5" aria-hidden="true">▌</span>
    </span>
  );
};
