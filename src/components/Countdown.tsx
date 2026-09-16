import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { FractureDigit } from './FractureDigit';

interface CountdownProps {
  targetDateIso: string;
  className?: string;
  compact?: boolean;
}

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
}

export function Countdown({ targetDateIso, className = '', compact = false }: CountdownProps) {
  const [timeLeft, setTimeLeft] = useState<TimeRemaining>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    isExpired: false,
  });

  useEffect(() => {
    const calculate = () => {
      const target = new Date(targetDateIso).getTime();
      const now = new Date().getTime();
      const difference = target - now;

      if (difference <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, isExpired: true });
        return;
      }

      const days = Math.floor(difference / (1000 * 60 * 60 * 24));
      const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds, isExpired: false });
    };

    calculate();
    const interval = setInterval(calculate, 1000);
    return () => clearInterval(interval);
  }, [targetDateIso]);

  const units = [
    { label: 'D', value: timeLeft.days },
    { label: 'H', value: timeLeft.hours },
    { label: 'M', value: timeLeft.minutes },
    { label: 'S', value: timeLeft.seconds },
  ];

  // Último día — el conteo "reacciona": glow dorado detrás y sombra más
  // intensa en los dígitos, para transmitir urgencia sin agregar texto.
  const isUrgent = !timeLeft.isExpired && timeLeft.days === 0;

  if (compact) {
    return (
      <div className={`flex items-center justify-center gap-2 font-cormorant text-base sm:text-lg ${className}`}>
        <span className="text-[#f1f5f9] font-medium tracking-wider">{String(timeLeft.days).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-400 ml-0.5">D</span></span>
        <span className="text-red-800/80 font-mono">:</span>
        <span className="text-[#f1f5f9] font-medium tracking-wider">{String(timeLeft.hours).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-400 ml-0.5">H</span></span>
        <span className="text-red-800/80 font-mono">:</span>
        <span className="text-[#f1f5f9] font-medium tracking-wider">{String(timeLeft.minutes).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-400 ml-0.5">M</span></span>
        <span className="text-red-800/80 font-mono">:</span>
        <span className="text-[#ff383f] font-semibold tracking-wider drop-shadow-[0_0_10px_rgba(255,56,63,0.8)]">{String(timeLeft.seconds).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-300 ml-0.5">S</span></span>
      </div>
    );
  }

  return (
    <div className={`wax-seal-frame ${timeLeft.isExpired ? 'is-burning' : ''} ${className}`}>
      {/* Emblema tipo sello estampado en el borde superior del marco. */}
      <span className="wax-seal-crest" aria-hidden="true">403</span>

      {/* Al llegar a cero, el sello "se quema": resplandor de fuego +
         brasas subiendo, en vez de quedarse plano en 00:00:00:00. */}
      {timeLeft.isExpired && (
        <>
          <div className="wax-burn-glow" aria-hidden="true" />
          {[0, 1, 2, 3, 4, 5].map(i => (
            <span
              key={i}
              className="wax-ember"
              aria-hidden="true"
              style={{ left: `${12 + i * 14}%`, animationDelay: `${i * 0.4}s` }}
            />
          ))}
        </>
      )}

      <div className="relative z-10 flex items-baseline justify-center gap-5 sm:gap-10 md:gap-14 select-none">
        {/* Glow dorado pulsante detrás de todo el conteo — solo aparece en el
           último día, como si el "ritual" se acercara. */}
        {isUrgent && (
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.2, 0.55, 0.2], scale: [0.97, 1.05, 0.97] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 -z-10 rounded-full blur-3xl pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(209,197,175,0.4) 0%, rgba(216,25,32,0.18) 55%, transparent 75%)',
            }}
          />
        )}
        {units.map((unit, idx) => (
        <motion.div
          key={unit.label}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: idx * 0.08, duration: 0.6 }}
          className="flex items-baseline group"
        >
          {/* Elegant Cormorant Garamond / Marcellus Numeral — se fracciona en
             mini "403" al pasar el cursor. En el último día, la sombra se
             vuelve dorada y más intensa (en vez del carmesí de siempre). */}
          <FractureDigit
            value={String(unit.value).padStart(2, '0')}
            textClassName={`font-cormorant text-6xl sm:text-8xl md:text-9xl lg:text-[10.5rem] font-light leading-none tracking-tight text-[#e2e8f0] group-hover:text-white transition-all duration-500 ${
              timeLeft.isExpired
                ? 'drop-shadow-[0_0_35px_rgba(255,140,40,0.9)]'
                : isUrgent
                  ? 'drop-shadow-[0_0_35px_rgba(209,197,175,0.85)]'
                  : 'drop-shadow-[0_0_25px_rgba(216,25,32,0.6)]'
            }`}
          />

          {/* Unit letter subscript — dorado y con pulso propio en el último día */}
          <span
            className={`font-marcellus text-xs sm:text-sm md:text-base font-normal ml-1 sm:ml-2 self-end mb-3 sm:mb-5 md:mb-7 tracking-[0.2em] transition-colors ${
              timeLeft.isExpired
                ? 'text-[#ffb35c] animate-pulse'
                : isUrgent
                  ? 'text-[#d1c5af] group-hover:text-[#eae1ce] animate-pulse'
                  : 'text-[#e11d48] group-hover:text-[#ff4d5a]'
            }`}
          >
            {unit.label}
          </span>
        </motion.div>
      ))}
      </div>

      {timeLeft.isExpired && (
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6 }}
          className="relative z-10 mt-4 text-center font-marcellus text-[11px] sm:text-sm tracking-[0.3em] uppercase text-[#ffb35c] drop-shadow-[0_0_15px_rgba(255,140,60,0.6)]"
        >
          El Ritual Ha Comenzado
        </motion.p>
      )}
    </div>
  );
}
