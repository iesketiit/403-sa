import React from 'react';
import { motion } from 'motion/react';
import { blogPosts } from '../data/blogPosts';
import { ScreenView } from '../types';
import { sound } from '../utils/soundEngine';

interface BlogPostViewProps {
  slug: string;
  onNavigate: (screen: ScreenView) => void;
  onOpenPost: (slug: string) => void;
}

export const BlogPostView: React.FC<BlogPostViewProps> = ({ slug, onNavigate, onOpenPost }) => {
  const post = blogPosts.find(p => p.slug === slug);
  const otherPosts = blogPosts.filter(p => p.slug !== slug).slice(0, 3);

  if (!post) {
    return (
      <div className="relative z-10 min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <p className="text-slate-400 mb-6">No encontramos ese artículo.</p>
        <button
          onClick={() => onNavigate('blog')}
          className="text-xs font-mono-code text-red-400 uppercase tracking-widest"
        >
          ← Volver al blog
        </button>
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-screen px-4 sm:px-8 py-16 sm:py-24 max-w-2xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <button
          onClick={() => {
            sound.playClick();
            onNavigate('blog');
          }}
          className="text-[11px] font-mono-code text-slate-500 hover:text-slate-300 tracking-widest uppercase mb-8 transition-colors"
        >
          ← Todos los artículos
        </button>

        <div className="rounded-xl overflow-hidden border border-slate-800 mb-8">
          <img
            src={post.image}
            alt={post.title}
            width={post.imageWidth}
            height={post.imageHeight}
            className="w-full object-cover"
          />
        </div>

        <h1 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100 mb-3">
          {post.title}
        </h1>
        <p className="text-[11px] font-mono-code text-slate-600 uppercase tracking-widest mb-8">
          {new Date(post.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>

        <div className="space-y-5 text-slate-300 text-sm sm:text-base leading-relaxed mb-16">
          {post.content.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>

        {otherPosts.length > 0 && (
          <div>
            <h2 className="font-marcellus text-xs font-bold tracking-widest uppercase text-slate-500 mb-4">
              Sigue leyendo
            </h2>
            <div className="grid gap-3">
              {otherPosts.map(p => (
                <a
                  key={p.slug}
                  href={`/blog/${p.slug}`}
                  onClick={e => {
                    e.preventDefault();
                    sound.playClick();
                    onOpenPost(p.slug);
                  }}
                  className="flex items-center gap-3 p-3 rounded-lg border border-slate-800 hover:border-red-900/60 transition-all"
                >
                  <img
                    src={p.image}
                    alt=""
                    width={p.imageWidth}
                    height={p.imageHeight}
                    loading="lazy"
                    className="w-12 h-12 rounded-lg object-cover shrink-0"
                  />
                  <span className="font-marcellus text-xs text-slate-200">{p.title}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
