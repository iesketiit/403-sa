import React from 'react';
import { motion } from 'motion/react';
import { ScreenView } from '../types';
import { sound } from '../utils/soundEngine';
import { MailLink } from './MailLink';

interface LegalLayoutProps {
  title: string;
  lastUpdated: string;
  onNavigate: (screen: ScreenView) => void;
  children: React.ReactNode;
}

// Layout compartido por /privacidad, /terminos y /reembolsos — mismo
// fondo, tipografía y ancho de lectura en las tres.
export const LegalLayout: React.FC<LegalLayoutProps> = ({ title, lastUpdated, onNavigate, children }) => {
  return (
    <div className="relative z-10 min-h-screen px-4 sm:px-8 py-16 sm:py-24 max-w-2xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <button
          onClick={() => {
            sound.playClick();
            onNavigate('about');
          }}
          className="text-[11px] font-mono-code text-slate-500 hover:text-slate-300 tracking-widest uppercase mb-8 transition-colors"
        >
          ← Volver
        </button>

        <h1 className="font-marcellus text-2xl sm:text-3xl font-black text-slate-100 mb-2">{title}</h1>
        <p className="text-[11px] font-mono-code text-slate-600 uppercase tracking-widest mb-10">
          Última actualización: {lastUpdated}
        </p>

        <div className="legal-content space-y-6 text-slate-300 text-sm leading-relaxed">{children}</div>

        <div className="mt-14 pt-6 border-t border-slate-800 text-[11px] text-slate-500 space-y-1">
          <p className="font-marcellus text-slate-400">
            CUATROCIENTOSTRES 403 EVENTS S.A.S. (RUC 0491535057001) · 403 Events LLC — New York City, New York,
            United States
          </p>
          <p className="flex flex-wrap items-center gap-x-1">
            <MailLink email="info@403events.com" className="hover:text-slate-300" />
            <span>·</span>
            <MailLink email="support@403events.com" className="hover:text-slate-300" />
            <span>·</span>
            <MailLink email="privacy@403events.com" className="hover:text-slate-300" />
            <span>·</span>
            <MailLink email="legal@403events.com" className="hover:text-slate-300" />
          </p>
          <p>
            <a href="tel:+17073806872" className="hover:text-slate-300">+1 (707) 380-6872</a>
          </p>
        </div>
      </motion.div>
    </div>
  );
};
