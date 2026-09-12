import React, { useMemo, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { MASK_SHARDS } from './maskShards';

interface MaskReassembleProps {
  onDone?: () => void;
  duration?: number;
  className?: string;
}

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

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

// Lo inverso de <ShatteringMask />: los mismos fragmentos rotos, pero en vez
// de estallar, empiezan dispersos y vuelan hacia su lugar hasta formar la
// máscara completa. Se usa al abrir el pase digital — como si algo oscuro
// estuviera "materializando" tu credencial en ese instante.
export const MaskReassemble: React.FC<MaskReassembleProps> = ({
  onDone,
  duration = 1.3,
  className = '',
}) => {
  const isMobile = useIsMobile();

  const shards = useMemo(() => {
    if (!isMobile) return MASK_SHARDS;
    return MASK_SHARDS.filter((_, i) => i % 2 === 0);
  }, [isMobile]);

  const centroids = useMemo(() => shards.map(s => centroidFromClipPath(s.clipPath)), [shards]);
  const lastIndex = shards.length - 1;

  return (
    <div
      className={`relative ${className}`}
      style={{ aspectRatio: '658 / 961', perspective: '900px' }}
    >
      {/* Destello final al completarse el ensamblaje */}
      <motion.div
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: [0, 0, 0.9, 0], scale: [0.5, 0.5, 1.6, 2] }}
        transition={{ duration: duration + 0.3, times: [0, 0.75, 0.85, 1], ease: 'easeOut' }}
        className="absolute inset-0 m-auto w-2/3 h-2/3 rounded-full bg-red-400 blur-2xl pointer-events-none z-20"
      />

      {shards.map((shard, i) => {
        const origin = centroids[i];
        const rotXStart = isMobile ? 0 : shard.rotX;
        const rotYStart = isMobile ? 0 : shard.rotY;

        return (
          <motion.div
            key={i}
            initial={{
              x: shard.dx * 1.06,
              y: shard.dy + shard.fall,
              rotate: shard.rot,
              rotateX: rotXStart,
              rotateY: rotYStart,
              opacity: 0,
            }}
            animate={{
              x: 0,
              y: 0,
              rotate: 0,
              rotateX: 0,
              rotateY: 0,
              opacity: 1,
            }}
            transition={{
              duration,
              delay: (shard.delay ?? 0) * 0.6,
              ease: [0.16, 1, 0.3, 1], // easeOutExpo — llegada con "golpe seco"
            }}
            onAnimationComplete={() => {
              if (i === lastIndex) onDone?.();
            }}
            className="absolute inset-0"
            style={{
              clipPath: shard.clipPath,
              WebkitClipPath: shard.clipPath,
              transformOrigin: `${origin.x}% ${origin.y}%`,
              transformStyle: isMobile ? 'flat' : 'preserve-3d',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              willChange: 'transform, opacity',
              filter: `blur(${Math.min(shard.blur, 3)}px)`,
            }}
          >
            <img
              src="/mascara-403.webp"
              alt=""
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain select-none pointer-events-none"
              style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.45))' }}
            />
          </motion.div>
        );
      })}
    </div>
  );
};
