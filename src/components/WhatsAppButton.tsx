import React from 'react';
import { MessageCircle } from 'lucide-react';
import { sound } from '../utils/soundEngine';

// Número público único de soporte por WhatsApp — el mismo que responde el
// asistente de IA (Eco) para preguntas frecuentes del evento.
const WHATSAPP_NUMBER = '593997378787';
const WHATSAPP_MESSAGE = 'Hola, tengo un problema / duda con mi acceso a 403.';

export const WhatsAppButton: React.FC<{ hideOnMobile?: boolean }> = ({ hideOnMobile = false }) => {
  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;

  return (
    <div className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 ${hideOnMobile ? 'hidden sm:block' : ''}`}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => sound.playClick()}
        onMouseEnter={() => sound.playHover()}
        title="¿Problemas? Hablemos por WhatsApp"
        className="flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full border border-red-900/60 bg-black/70 backdrop-blur-md text-slate-200 hover:text-white hover:border-slate-300 shadow-[0_0_20px_rgba(0,0,0,0.5)] hover:shadow-[0_0_20px_rgba(34,197,94,0.25)] transition-all duration-300 cursor-pointer"
      >
        <MessageCircle className="w-4 h-4 text-green-400 flex-none" />
        <span className="hidden sm:inline font-marcellus text-[11px] tracking-wide">
          ¿Problemas? Hablemos por WhatsApp
        </span>
        <span className="sm:hidden font-marcellus text-[10px] tracking-wide">
          WhatsApp
        </span>
      </a>
    </div>
  );
};
