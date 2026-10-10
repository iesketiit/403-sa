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
        <span className="text-[#fcf8f0] font-medium tracking-wider">{String(timeLeft.days).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-400 ml-0.5">D</span></span>
        <span className="text-red-800/80 font-mono">:</span>
        <span className="text-[#fcf8f0] font-medium tracking-wider">{String(timeLeft.hours).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-400 ml-0.5">H</span></span>
        <span className="text-red-800/80 font-mono">:</span>
        <span className="text-[#fcf8f0] font-medium tracking-wider">{String(timeLeft.minutes).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-400 ml-0.5">M</span></span>
        <span className="text-red-800/80 font-mono">:</span>
        <span className="text-[#e8cf8f] font-semibold tracking-wider drop-shadow-[0_0_10px_rgba(212,175,55,0.55)]">{String(timeLeft.seconds).padStart(2, '0')}<span className="text-[10px] font-marcellus text-red-300 ml-0.5">S</span></span>
      </div>
    );
  }

  return (
    <div className={`relative flex items-baseline justify-center gap-5 sm:gap-10 md:gap-14 select-none ${className}`}>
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
              'radial-gradient(circle, rgba(209,197,175,0.4) 0%, rgba(155,59,70,0.18) 55%, transparent 75%)',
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
            textClassName={`font-cormorant text-6xl sm:text-8xl md:text-9xl lg:text-[10.5rem] font-light leading-none tracking-tight text-[#f3e7cf] group-hover:text-white transition-all duration-500 ${
              isUrgent
                ? 'drop-shadow-[0_0_35px_rgba(209,197,175,0.85)]'
                : 'drop-shadow-[0_0_25px_rgba(155,59,70,0.6)]'
            }`}
          />

          {/* Unit letter subscript — dorado y con pulso propio en el último día */}
          <span
            className={`font-marcellus text-xs sm:text-sm md:text-base font-normal ml-1 sm:ml-2 self-end mb-3 sm:mb-5 md:mb-7 tracking-[0.2em] transition-colors ${
              isUrgent
                ? 'text-[#d1c5af] group-hover:text-[#eae1ce] animate-pulse'
                : 'text-[#d4af37]/80 group-hover:text-[#e8cf8f]'
            }`}
          >
            {unit.label}
          </span>
        </motion.div>
      ))}
    </div>
  );
}
