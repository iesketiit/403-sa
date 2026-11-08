import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { MASK_SHARDS } from './maskShards';

interface ShatteringMaskProps {
  /** 'idle' = quieta e intacta | 'shattering' = animando la explosión */
  phase: 'idle' | 'shattering' | 'revealed';
  onDone?: () => void;
  /** Duración total de la explosión en segundos (recomendado 3–5) */
  duration?: number;
  className?: string;
}

// Extrae el centro (centroide) de un clip-path tipo
// "polygon(x1% y1%, x2% y2%, x3% y3%)" para que cada fragmento rote
// alrededor de su propio centro — sin esto, todos giran alrededor del
// centro de la imagen completa y el quiebre se ve "orbitando" e irreal.
function centroidFromClipPath(clipPath: string): { x: number; y: number } {
  const nums = clipPath.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let i = 0; i < nums.length; i += 2) {
    sx += nums[i];
    sy += nums[i + 1];
    count++;
  }
  if (!count) return { x: 50, y: 50 };
  return { x: sx / count, y: sy / count };
}

// Liviana en celular y en compu: sin volteo 3D (obliga a repintar cada
// capa junto con clip-path) y sin desenfoque ni sombra por fragmento (de
// lo más caro que existe, multiplicado por decenas de capas).

// Partículas de polvo/escombro que acompañan la explosión — puramente
// decorativas, no usan la imagen, solo puntitos que estallan y caen.
const DUST_COUNT = 26;
const DUST = Array.from({ length: DUST_COUNT }).map((_, i) => {
  const angle = (i / DUST_COUNT) * Math.PI * 2 + Math.random() * 0.6;
  const power = 60 + Math.random() * 160;
  return {
    x: Math.cos(angle) * power,
    y: Math.sin(angle) * power * 0.7 - Math.random() * 40,
    fall: 80 + Math.random() * 140,
    size: 2 + Math.random() * 4,
    delay: Math.random() * 0.15,
    dur: 1.1 + Math.random() * 1.2,
  };
});

export const ShatteringMask: React.FC<ShatteringMaskProps> = ({
  phase,
  onDone,
  duration = 3.6,
  className = '',
}) => {
  const isShattering = phase === 'shattering';

  // En móvil usamos solo una parte de los fragmentos (los más grandes ya
  // cubren casi toda la máscara) para bajar la cantidad de capas animadas
  // a la vez, que es lo que trababa el teléfono.
  // Todos los fragmentos (cubren la máscara completa, sin huecos). Lo que
  // trababa la compu eran los filtros y el 3D por capa, no la cantidad.
  const shards = MASK_SHARDS;

  const centroids = useMemo(() => shards.map((s) => centroidFromClipPath(s.clipPath)), [shards]);
  const lastIndex = shards.length - 1;

  // Timings relativos a `duration`: estallido rápido (35%) + caída/dispersión (resto)
  const burstEnd = 0.3;

  return (
    <div
      className={`relative ${className}`}
      style={{ aspectRatio: '658 / 961' }}
    >
      {/* Destello + onda de impacto en el instante del golpe */}
      {isShattering && (
        <>
          <motion.div
            initial={{ opacity: 0.95, scale: 0.15 }}
            animate={{ opacity: 0, scale: 2.2 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="absolute inset-0 m-auto w-2/3 h-2/3 rounded-full bg-white blur-2xl pointer-events-none z-20"
          />
          <motion.div
            initial={{ opacity: 0.5 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-white pointer-events-none z-30 mix-blend-overlay"
          />
        </>
      )}

      {/* Polvo/escombro */}
      {isShattering &&
        DUST.map((d, i) => (
          <motion.span
            key={`dust-${i}`}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{
              x: [0, d.x],
              y: [0, d.y, d.y + d.fall],
              opacity: [1, 0.9, 0],
              scale: [1, 0.8, 0.4],
            }}
            transition={{ duration: d.dur, delay: d.delay, ease: 'easeOut', times: [0, 0.4, 1] }}
            className="absolute left-1/2 top-[44%] rounded-full bg-stone-200 pointer-events-none z-10"
            style={{ width: d.size, height: d.size }}
          />
        ))}

      {/* Entera: una sola imagen (más liviana y sin líneas entre fragmentos). */}
      {!isShattering && (
        <img
          src="/mascara-403.webp"
          alt=""
          draggable={false}
          className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none"
        />
      )}

      {/* Fragmentos de la máscara: solo mientras se rompe */}
      {isShattering && shards.map((shard, i) => {
        const dyBurst = shard.dy;
        const dyFinal = shard.dy + shard.fall;
        const origin = centroids[i];
        // En móvil aplanamos el volteo 3D: es lo que obligaba a compositing
        // por software junto con el clip-path y causaba el traqueteo.

        return (
          <motion.div
            key={i}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
            animate={
              isShattering
                ? {
                    x: [0, shard.dx, shard.dx * 1.06],
                    y: [0, dyBurst, dyFinal],
                    rotate: [0, shard.rot * 0.4, shard.rot],
                    opacity: [1, 1, 0],
                  }
                : { x: 0, y: 0, rotate: 0, opacity: 1 }
            }
            transition={
              isShattering
                ? {
                    duration: duration,
                    delay: shard.delay,
                    ease: 'easeIn',
                    times: [0, burstEnd, 1],
                  }
                : { duration: 0 }
            }
            onAnimationComplete={() => {
              if (isShattering && i === lastIndex) onDone?.();
            }}
            className="absolute inset-0"
            style={{
              clipPath: shard.clipPath,
              WebkitClipPath: shard.clipPath,
              transformOrigin: `${origin.x}% ${origin.y}%`,
              willChange: isShattering ? 'transform, opacity' : undefined,
            }}
          >
            <img
              src="/mascara-403.webp"
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none"
            />
          </motion.div>
        );
      })}
    </div>
  );
};
