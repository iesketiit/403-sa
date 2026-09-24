import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { CityBlogPost } from '../types';

interface CityBlogPostModalProps {
  post: CityBlogPost | null;
  onClose: () => void;
}

export const CityBlogPostModal: React.FC<CityBlogPostModalProps> = ({ post, onClose }) => {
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
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={e => e.stopPropagation()}
            className="relative w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl bg-gradient-to-b from-[#140407] to-black border border-slate-800 shadow-[0_0_40px_rgba(0,0,0,0.9)]"
          >
            <button
              onClick={onClose}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/60 border border-slate-700 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            {post.imageUrl && (
              <img
                src={post.imageUrl}
                alt={post.title}
                className="w-full h-48 sm:h-64 object-cover rounded-t-2xl"
              />
            )}

            <div className="p-6 sm:p-8">
              <h3 className="font-marcellus text-xl sm:text-2xl font-bold text-slate-100 mb-4">
                {post.title}
              </h3>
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
