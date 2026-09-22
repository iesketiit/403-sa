import React, { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { sound } from '../utils/soundEngine';

// Dos números, uno por bot — mismo criterio que usa King al mandar el
// WhatsApp automático de aprobación: Ecuador (Ibarra, Tulcán) tiene su
// propio número; el resto de ciudades sigue con el de siempre.
const WHATSAPP_OPTIONS = [
  { id: 'ec', label: 'Ecuador (Ibarra / Tulcán)', number: '13613197482' },
  { id: 'global', label: 'Colombia / Brasil', number: '17073806872' },
];

const WHATSAPP_MESSAGE = 'Hola, tengo un problema / duda con mi acceso a 403.';

export const WhatsAppButton: React.FC = () => {
  const [open, setOpen] = useState(false);

  const buildHref = (number: string) =>
    `https://wa.me/${number}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-2">
      {open && (
        <div className="flex flex-col gap-2">
          {WHATSAPP_OPTIONS.map(opt => (
            <a
              key={opt.id}
              href={buildHref(opt.number)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                sound.playClick();
                setOpen(false);
              }}
              onMouseEnter={() => sound.playHover()}
              className="flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full border border-red-900/60 bg-black/80 backdrop-blur-md text-slate-200 hover:text-white hover:border-slate-300 shadow-[0_0_20px_rgba(0,0,0,0.5)] hover:shadow-[0_0_20px_rgba(34,197,94,0.25)] transition-all duration-300 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-green-400 flex-none" />
              <span className="font-marcellus text-[11px] tracking-wide whitespace-nowrap">
                {opt.label}
              </span>
            </a>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          sound.playClick();
          setOpen(v => !v);
        }}
        onMouseEnter={() => sound.playHover()}
        title="¿Problemas? Hablemos por WhatsApp"
        className="flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full border border-red-900/60 bg-black/70 backdrop-blur-md text-slate-200 hover:text-white hover:border-slate-300 shadow-[0_0_20px_rgba(0,0,0,0.5)] hover:shadow-[0_0_20px_rgba(34,197,94,0.25)] transition-all duration-300 cursor-pointer"
      >
        {open ? (
          <X className="w-4 h-4 text-slate-300 flex-none" />
        ) : (
          <MessageCircle className="w-4 h-4 text-green-400 flex-none" />
        )}
        <span className="hidden sm:inline font-marcellus text-[11px] tracking-wide">
          ¿Problemas? Hablemos por WhatsApp
        </span>
        <span className="sm:hidden font-marcellus text-[10px] tracking-wide">
          WhatsApp
        </span>
      </button>
    </div>
  );
};
