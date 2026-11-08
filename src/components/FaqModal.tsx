import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Plus } from 'lucide-react';
import { sound } from '../utils/soundEngine';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'que-es',
    question: '¿Qué es 403 Forbidden Event?',
    answer:
      '403 es una experiencia privada y exclusiva. No se compra la entrada — se solicita acceso, un equipo revisa la solicitud, y solo algunos son aceptados. Existe en varias ciudades a la vez, cada una con su propia fecha, sede y disponibilidad.',
  },
  {
    id: 'cuando-donde',
    question: '¿Cuándo y dónde es el evento?',
    answer:
      'Cada ciudad tiene su propia fecha, sede y contador — elige tu ciudad en la página principal para ver toda la información específica de ese evento. La ubicación exacta se revela más cerca de la fecha.',
  },
  {
    id: 'paso-1-solicitud',
    question: 'Paso 1 — ¿Cómo solicito acceso?',
    answer:
      'Desde la página de tu ciudad, dale a "Solicitar acceso" y completa tus datos (nombre, correo, teléfono, Instagram). Eso crea tu solicitud y queda en revisión — no es un pago ni una reserva, es tu postulación.',
  },
  {
    id: 'paso-2-aceptado',
    question: 'Paso 2 — Fui aceptado, ¿ahora qué?',
    answer:
      'Te llega un correo de confirmación con tus credenciales de acceso. Con eso inicias sesión en el sitio y se habilita tu panel de invitado, donde puedes comprar tu entrada y ver toda la información del evento.',
  },
  {
    id: 'paso-2-negado',
    question: 'Paso 2 — Fui negado, ¿qué significa?',
    answer:
      'Significa que esta vez tu solicitud no fue seleccionada. No se te cobra nada. Puedes volver a solicitar acceso en una próxima edición o ciudad.',
  },
  {
    id: 'como-acceder',
    question: 'Paso 3 — ¿Cómo accedo a mi cuenta?',
    answer:
      'Con el correo y la contraseña que recibiste al ser aceptado, inicia sesión desde el botón "Ingresar" en la página de tu ciudad. Ahí encuentras tu panel con tu estado, tu entrada y tu QR de acceso.',
  },
  {
    id: 'como-comprar',
    question: 'Paso 4 — ¿Cómo compro mi entrada?',
    answer:
      'Una vez dentro de tu panel de invitado, elige el tipo de pase, la cantidad, y sigue el flujo de pago. Al confirmarse tu pago, tu entrada queda activa y lista para mostrar el día del evento.',
  },
  {
    id: 'por-que-403',
    question: '¿Por qué se llama 403?',
    answer:
      'El nombre viene del código de error HTTP 403 "Forbidden" (acceso denegado). El acceso al evento se gana, no se compra, igual que un servidor niega acceso hasta que tienes autorización.',
  },
  {
    id: 'corte',
    question: '¿Qué es la Corte de Arcontes?',
    answer:
      'Es la comunidad de 403, dividida en tres niveles según cercanía y estatus: Reyes (mayor estatus e influencia), Arcontes (miembros ya validados o promotores) y Solicitantes (quienes aún deben demostrar que merecen entrar).',
  },
  {
    id: 'promotor',
    question: '¿Puedo ser promotor de 403?',
    answer:
      'Sí. Los promotores ("Arcontes") reciben un código único que da 10% de descuento a quien lo use y 10% de comisión por cada entrada vendida, además de 4 cortesías.',
  },
];

interface FaqModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FaqModal: React.FC<FaqModalProps> = ({ isOpen, onClose }) => {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  if (!isOpen) return null;

  const handleClose = () => {
    sound.playModalClose();
    onClose();
  };

  const toggleItem = (id: string) => {
    sound.playClick();
    setOpenId(prev => (prev === id ? null : id));
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-lg bg-gradient-to-b from-[#180307] via-[#0a0103] to-black border border-slate-700/80 rounded-2xl shadow-[0_0_60px_rgba(160,141,111,0.3)] max-h-[85vh] flex flex-col overflow-hidden"
        >
          <button
            onClick={handleClose}
            onMouseEnter={() => sound.playHover()}
            className="absolute top-4 right-4 z-20 p-2 rounded-full text-slate-300 hover:text-white bg-black/60 border border-slate-700/70 hover:border-slate-500 backdrop-blur-sm transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="overflow-y-auto p-6 sm:p-8">
            <div className="text-center mb-6">
              <span className="text-[10px] font-marcellus tracking-[0.3em] text-red-400 uppercase font-semibold block mb-1">
                // PROTOCOLO 403
              </span>
              <h2 className="font-marcellus text-2xl font-bold text-slate-100">
                ¿Cómo funciona?
              </h2>
            </div>

            <div className="space-y-2.5">
              {FAQ_ITEMS.map(item => {
                const isItemOpen = openId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-red-950/50 bg-black/40 overflow-hidden"
                  >
                    <button
                      onClick={() => toggleItem(item.id)}
                      onMouseEnter={() => sound.playHover()}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left"
                    >
                      <span className="font-marcellus text-sm text-slate-100">
                        {item.question}
                      </span>
                      <Plus
                        className={`w-4 h-4 flex-none text-red-400 transition-transform duration-200 ${
                          isItemOpen ? 'rotate-45' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isItemOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                        >
                          <p className="px-4 pb-4 text-xs text-slate-400 leading-relaxed">
                            {item.answer}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
