import React, { useState } from 'react';
import { ScreenView } from '../types';
import { sound } from '../utils/soundEngine';

interface LegalFooterBarProps {
  onNavigate: (screen: ScreenView) => void;
}

const FIXED_PATHS: Partial<Record<ScreenView, string>> = {
  about: '/nosotros',
  blog: '/blog',
  privacy: '/privacidad',
  terms: '/terminos',
  refunds: '/reembolsos',
};

// Aparece en todas las pantallas — discreto pero legible (nada de sr-only
// ni texto ilegiblemente pequeño). Fondo semi-transparente para no pelear
// visualmente con la máscara/animaciones del resto del sitio.
export const LegalFooterBar: React.FC<LegalFooterBarProps> = ({ onNavigate }) => {
  const [copied, setCopied] = useState(false);
  const [infoCopied, setInfoCopied] = useState(false);

  // <a href> real (no solo un <button onClick>) — así un rastreador que no
  // ejecute JavaScript también puede descubrir y seguir estos enlaces
  // como enlaces internos de verdad hacia cada página.
  const NavLink: React.FC<{ screen: ScreenView; children: React.ReactNode }> = ({ screen, children }) => (
    <a
      href={FIXED_PATHS[screen]}
      onClick={e => {
        e.preventDefault();
        sound.playClick();
        onNavigate(screen);
      }}
      className="hover:text-slate-300 transition-colors"
    >
      {children}
    </a>
  );

  return (
    <footer className="relative z-30 w-full border-t border-slate-900 bg-black/60 backdrop-blur-sm py-3 px-4">
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex items-center gap-4 flex-wrap justify-center">
          <NavLink screen="about">Conócenos</NavLink>
          <NavLink screen="blog">Blog</NavLink>
          <NavLink screen="privacy">Privacidad</NavLink>
          <NavLink screen="terms">Términos</NavLink>
          <NavLink screen="refunds">Reembolsos</NavLink>
          {/* mailto: puede no hacer nada si el dispositivo no tiene una app
              de correo configurada por defecto — por eso también copiamos
              el correo al portapapeles al hacer click, como respaldo. */}
          <a
            href="mailto:support@403events.com"
            className="hover:text-slate-300 transition-colors"
            onClick={() => {
              navigator.clipboard?.writeText('support@403events.com').then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            Soporte{copied && <span className="text-emerald-400"> (correo copiado)</span>}
          </a>
          <a
            href="mailto:info@403events.com"
            className="hover:text-slate-300 transition-colors"
            onClick={() => {
              navigator.clipboard?.writeText('info@403events.com').then(() => {
                setInfoCopied(true);
                setTimeout(() => setInfoCopied(false), 2000);
              });
            }}
          >
            info@403events.com{infoCopied && <span className="text-emerald-400"> (copiado)</span>}
          </a>
          <a href="tel:+17073806872" className="hover:text-slate-300 transition-colors">
            +1 (707) 380-6872
          </a>
        </div>
        <p className="text-slate-600 text-center">
          CUATROCIENTOSTRES 403 EVENTS S.A.S. (RUC 0491535057001) · 403 Events LLC — New York City, New York,
          United States
        </p>
      </div>
    </footer>
  );
};
