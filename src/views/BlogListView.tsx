import React from 'react';
import { motion } from 'motion/react';
import { blogPosts } from '../data/blogPosts';
import { ScreenView } from '../types';
import { sound } from '../utils/soundEngine';

interface BlogListViewProps {
  onNavigate: (screen: ScreenView) => void;
  onOpenPost: (slug: string) => void;
}

export const BlogListView: React.FC<BlogListViewProps> = ({ onNavigate, onOpenPost }) => {
  return (
    <div className="relative z-10 min-h-screen px-4 sm:px-8 py-16 sm:py-24 max-w-4xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <button
          onClick={() => {
            sound.playClick();
            onNavigate('about');
          }}
          className="text-[11px] font-mono-code text-slate-500 hover:text-slate-300 tracking-widest uppercase mb-10 transition-colors"
        >
          ← Conócenos
        </button>

        <h1 className="font-marcellus text-3xl sm:text-4xl font-black text-slate-100 mb-2">
          Datos curiosos de 403
        </h1>
        <p className="text-sm text-slate-500 mb-12 max-w-lg">
          La historia y los símbolos detrás de la marca — un poco de lo que hay detrás de cada
          máscara, sello y velo.
        </p>

        <div className="grid sm:grid-cols-2 gap-5">
          {blogPosts.map((post, i) => (
            <motion.a
              key={post.slug}
              href={`/blog/${post.slug}`}
              onClick={e => {
                e.preventDefault();
                sound.playClick();
                onOpenPost(post.slug);
              }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.04 }}
              className="group rounded-xl overflow-hidden border border-slate-800 bg-black/40 hover:border-red-900/60 transition-all"
            >
              <div className="aspect-[4/3] overflow-hidden bg-black">
                <img
                  src={post.image}
                  alt={post.title}
                  loading="lazy"
                  width={post.imageWidth}
                  height={post.imageHeight}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-4">
                <h2 className="font-marcellus text-sm font-bold text-slate-100 mb-1.5">
                  {post.title}
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{post.excerpt}</p>
              </div>
            </motion.a>
          ))}
        </div>
      </motion.div>
    </div>
  );
};
