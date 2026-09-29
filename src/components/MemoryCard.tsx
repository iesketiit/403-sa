import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Download, Share2 } from 'lucide-react';
import { renderMemory, MemoryFormat } from '../utils/memoryStory';
import { sound } from '../utils/soundEngine';

interface MemoryCardProps {
  /** Nombres de quienes entraron con esta cuenta (el titular primero). */
  names: string[];
  ownerName: string;
  characterName?: string;
  city: string;
  dateIso: string;
}

// "Tu recuerdo de la noche": aparece el día después del evento para quien
// entró. La imagen se genera en el teléfono, sin subir nada.
export const MemoryCard: React.FC<MemoryCardProps> = ({ names, ownerName, characterName, city, dateIso }) => {
  const [who, setWho] = useState(names[0] ?? ownerName);
  const [busy, setBusy] = useState<MemoryFormat | null>(null);
  const [error, setError] = useState('');

  const isOwner = who === ownerName;

  const generate = async (format: MemoryFormat) => {
    sound.playClick();
    setBusy(format);
    setError('');
    try {
      const blob = await renderMemory(
        { fullName: who, characterName: isOwner ? characterName : undefined, city, dateIso },
        format
      );
      if (!blob) throw new Error('canvas');
      const file = new File([blob], `403-${city}-recuerdo-${format === 'story' ? 'historia' : 'post'}.png`, {
        type: 'image/png',
      });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file], text: 'Estuviste dentro. NO TODOS ENTRAN. #Código403' });
          return;
        } catch {
          // Canceló el panel: se descarga abajo.
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError('No se pudo generar la imagen. Intenta de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden p-6 sm:p-8 rounded-2xl border border-gold/40 bg-gradient-to-br from-[#1a0a0c] via-black to-[#120406] shadow-[0_0_50px_rgba(212,175,55,0.12)]"
    >
      <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-wine/30 blur-3xl pointer-events-none" />
      <div className="relative">
        <span className="flex items-center gap-2 text-[10px] font-marcellus tracking-[0.3em] uppercase text-gold/90">
          <Sparkles className="w-3.5 h-3.5" /> Tu recuerdo de la noche
        </span>
        <h3 className="font-marcellus text-2xl sm:text-3xl text-cream mt-2">
          Estuviste <span className="text-gold">dentro.</span>
        </h3>
        <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-md leading-relaxed">
          No todos entran. Llévate la prueba: una pieza con tu nombre{characterName ? ', tu personaje' : ''} y la noche en{' '}
          {city}, lista para tus historias.
        </p>

        {names.length > 1 && (
          <div className="mt-5">
            <span className="block text-[10px] tracking-widest uppercase text-slate-400 mb-2">¿Para quién?</span>
            <div className="flex flex-wrap gap-2">
              {names.map(n => (
                <button
                  key={n}
                  onClick={() => setWho(n)}
                  className={`px-3 py-1.5 rounded-full text-xs border transition-all ${
                    who === n ? 'border-gold/70 bg-gold/10 text-gold-soft' : 'border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-6">
          <button
            onClick={() => generate('story')}
            disabled={busy !== null}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-wine hover:bg-wine-bright border border-gold/40 text-cream font-marcellus text-xs tracking-widest uppercase transition-all disabled:opacity-60"
          >
            <Share2 className="w-4 h-4" />
            {busy === 'story' ? 'Creando...' : 'Historia 1080×1920'}
          </button>
          <button
            onClick={() => generate('post')}
            disabled={busy !== null}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-black/60 hover:bg-black border border-gold/40 text-gold-soft font-marcellus text-xs tracking-widest uppercase transition-all disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            {busy === 'post' ? 'Creando...' : 'Post 1080×1350'}
          </button>
        </div>
        {error && <p className="text-xs text-red-400 mt-3">{error}</p>}
      </div>
    </motion.div>
  );
};
