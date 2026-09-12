import React from 'react';

interface GlitchOverlayProps {
  /** Cambia este valor (ej. el nombre de la pantalla) para reproducir el
   * glitch de nuevo — al cambiar la key, React remonta el div y las
   * animaciones CSS arrancan desde cero. */
  triggerKey: string;
}

// Breve "interferencia de señal" al cambiar de pantalla — separación de
// color tipo VHS + líneas de escaneo, en vez de un fade plano. Todo vía CSS
// (ver .glitch-* en index.css), no depende de JS/timers.
export const GlitchOverlay: React.FC<GlitchOverlayProps> = ({ triggerKey }) => {
  return (
    <div key={triggerKey} className="glitch-overlay-root pointer-events-none fixed inset-0 z-[500]">
      <div className="glitch-slice glitch-slice-r" />
      <div className="glitch-slice glitch-slice-b" />
      <div className="glitch-scanlines" />
    </div>
  );
};
