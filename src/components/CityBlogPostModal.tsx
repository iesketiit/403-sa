import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { CityBlogPost } from '../types';
import { useUncensoredFont, UncensoredStyles } from '../utils/uncensoredEffects';
import { SmartImage } from './SmartImage';

interface CityBlogPostModalProps {
  post: CityBlogPost | null;
  onClose: () => void;
}

// Post del blog de ciudad, con el mismo look cinematográfico de la página
// Uncensored: tipografía Bebas Neue, título con efecto glitch, imagen de
// portada grande a pantalla completa con degradado.
export const CityBlogPostModal: React.FC<CityBlogPostModalProps> = ({ post, onClose }) => {
  useUncensoredFont();
  const cover = post?.coverImageUrl || post?.imageUrl;

  return (
    <AnimatePresence>
      {post && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <UncensoredStyles />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={e => e.stopPropagation()}
            className="relative w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-[#722F37]/40 shadow-[0_0_40px_rgba(0,0,0,0.9)]"
          >
            <button
              onClick={onClose}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/60 border border-[#722F37]/50 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            {cover ? (
              <div className="relative w-full h-56 sm:h-72">
                <SmartImage src={cover} transform={{ width: 1100, height: 600 }} alt={post.title} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/10" />
                <div className="absolute bottom-4 left-6 right-6">
                  {post.subtitle && (
                    <span className="uncensored-headline text-[11px] sm:text-xs tracking-[0.3em] text-[#DC3A16]">
                      {post.subtitle}
                    </span>
                  )}
                  <h3
                    className="uncensored-headline uncensored-glitch text-3xl sm:text-4xl leading-none text-[#FCF8F0] block"
                    data-text={post.title}
                  >
                    {post.title}
                  </h3>
                </div>
              </div>
            ) : (
              <div className="p-6 sm:p-8 pb-0">
                {post.subtitle && (
                  <span className="uncensored-headline text-[11px] sm:text-xs tracking-[0.3em] text-[#DC3A16] block mb-1">
                    {post.subtitle}
                  </span>
                )}
                <h3
                  className="uncensored-headline uncensored-glitch text-3xl sm:text-4xl leading-none text-[#FCF8F0]"
                  data-text={post.title}
                >
                  {post.title}
                </h3>
              </div>
            )}

            <div className="p-6 sm:p-8 pt-5">
              <div className="space-y-3.5 text-sm text-slate-300 leading-relaxed">
                {post.content.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
