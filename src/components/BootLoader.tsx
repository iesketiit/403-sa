import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { TerminalTypewriter } from './TerminalTypewriter';

interface BootLoaderProps {
  show: boolean;
}

// Pantalla de carga inicial: el logo 403 dorado (modelo 3D real, ya
// pre-renderizado en un video liviano de 2 vueltas) mientras la app
// carga la sesión y la configuración del evento. Es un video en vez del
// modelo 3D interactivo a propósito — el modelo + su librería pesan
// ~2MB, demasiado para lo que debería ser la pantalla MÁS rápida del
// sitio; este video pesa ~280KB y da el mismo resultado visual.
export const BootLoader: React.FC<BootLoaderProps> = ({ show }) => {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="boot-loader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeInOut' }}
          className="fixed inset-0 z-[999] flex flex-col items-center justify-center bg-[#050203]"
        >
          {/* Halo de brillo pulsante detrás del logo */}
          <div className="relative">
            <div className="boot-loader-glow absolute inset-0 m-auto w-40 h-40 sm:w-52 sm:h-52 rounded-full bg-amber-500/25 blur-3xl" />

            <video
              src="/logo-403-spin.mp4"
              autoPlay
              loop
              muted
              playsInline
              className="relative w-40 h-40 sm:w-56 sm:h-56 object-contain"
              style={{
                WebkitMaskImage: 'radial-gradient(circle, black 50%, transparent 72%)',
                maskImage: 'radial-gradient(circle, black 50%, transparent 72%)',
              }}
            />
          </div>

          <div className="mt-4 flex flex-col items-center gap-3">
            <span className="font-mono-code text-[10px] tracking-[0.3em] text-slate-500 uppercase">
              <TerminalTypewriter
                phrases={['ABRIENDO EL UMBRAL', 'NO TODOS ENTRAN', 'CÓDIGO 403']}
              />
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
