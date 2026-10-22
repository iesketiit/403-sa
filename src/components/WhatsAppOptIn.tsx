import React, { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { sound } from '../utils/soundEngine';

// Número que manda los avisos automáticos de 403 (aprobación, plazo, etc.).
// Si la persona le escribe PRIMERO, los avisos que le lleguen después ya
// no son "chats nuevos" para WhatsApp y el número no se restringe.
export const WA_NOTICES_NUMBER = '13613197482';
// El número de avisos fue bloqueado por WhatsApp: el botón se oculta en toda
// la web. Para volver a mostrarlo (con un número nuevo): poner false y
// cambiar WA_NOTICES_NUMBER.
const WHATSAPP_OFF = true;

export const buildOptInLink = (firstName?: string) =>
  `https://wa.me/${WA_NOTICES_NUMBER}?text=${encodeURIComponent(
    `Hola 403${firstName ? `, soy ${firstName}` : ''}. Quiero recibir mis avisos por WhatsApp 👑`
  )}`;

const DISMISS_KEY = '403_wa_optin_done';

interface WhatsAppOptInProps {
  firstName?: string;
  /** "card" = tarjeta en la cuenta (se puede cerrar); "inline" = dentro de otra pantalla. */
  variant?: 'card' | 'inline';
}

export const WhatsAppOptIn: React.FC<WhatsAppOptInProps> = ({ firstName, variant = 'card' }) => {
  const [hidden, setHidden] = useState(() => {
    if (variant !== 'card') return false;
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (WHATSAPP_OFF || hidden) return null;

  const done = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Sin almacenamiento: no pasa nada, solo se volverá a mostrar.
    }
  };

  return (
    <div
      className={`relative p-4 sm:p-5 rounded-2xl border border-[#25D366]/40 bg-gradient-to-r from-[#0b1f14] via-[#0a0606] to-black ${
        variant === 'inline' ? 'max-w-md mx-auto text-left' : ''
      }`}
    >
      {variant === 'card' && (
        <button
          onClick={() => {
            done();
            setHidden(true);
          }}
          aria-label="Ocultar"
          className="absolute top-2.5 right-2.5 p-1.5 rounded-full text-slate-500 hover:text-slate-200"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 pr-6">
        <div className="flex-1">
          <p className="flex items-center gap-2 font-marcellus text-sm text-cream">
            <MessageCircle className="w-4 h-4 text-[#25D366]" /> Activa tus avisos por WhatsApp
          </p>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Toca el botón y envía el mensaje que ya está escrito. Así te llegan tu aprobación, tu plazo de compra y las
            novedades de 403 sin perderte nada.
          </p>
        </div>
        <a
          href={buildOptInLink(firstName)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            sound.playClick();
            done();
          }}
          className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/50 text-[#c9f7d9] text-xs font-marcellus tracking-widest uppercase transition-all"
        >
          <MessageCircle className="w-4 h-4" /> Activar
        </a>
      </div>
    </div>
  );
};
