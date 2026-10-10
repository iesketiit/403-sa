import React, { useState } from 'react';
import { stripSpaces } from '../utils/sanitize';
import { motion } from 'motion/react';
import { ArrowLeft, Mail, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { ScreenView } from '../types';
import { sendPasswordResetEmail } from '../utils/api';
import { sound } from '../utils/soundEngine';

interface ForgotPasswordViewProps {
  onNavigate: (screen: ScreenView) => void;
}

// Paso 1 de la recuperación: el usuario pone su correo y le mandamos el
// link de Supabase para que ponga una contraseña nueva (ver
// ResetPasswordView, que es donde cae ese link).
export const ForgotPasswordView: React.FC<ForgotPasswordViewProps> = ({ onNavigate }) => {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim()) {
      setErrorMsg('Ingresa el correo con el que te registraste.');
      sound.playGlitch();
      return;
    }

    sound.playClick();
    setIsSubmitting(true);
    const { success, error } = await sendPasswordResetEmail(email);
    setIsSubmitting(false);

    if (success) {
      sound.playSuccess();
      setSent(true);
    } else {
      sound.playGlitch();
      setErrorMsg(error || 'No se pudo enviar el correo. Intenta de nuevo en un momento.');
    }
  };

  return (
    <div className="relative z-10 min-h-[calc(100vh-76px)] flex flex-col items-center justify-center px-4 sm:px-6 py-8 md:py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md"
      >
        <button
          id="forgot-password-back-btn"
          onClick={() => {
            sound.playClick();
            onNavigate('login');
          }}
          className="inline-flex items-center gap-2 text-xs font-mono-code text-slate-400 hover:text-slate-200 mb-6 transition-colors group cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          <span>VOLVER AL LOGIN</span>
        </button>

        <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#0a0203] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-slate-200 to-red-600" />

          <div className="text-center mb-6">
            <h2 className="font-marcellus text-2xl sm:text-3xl font-bold text-slate-100">
              Recuperar Acceso
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Te mandamos un link para poner una contraseña nueva
            </p>
          </div>

          {sent ? (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-lg bg-emerald-950/40 border border-emerald-600/40 flex items-start gap-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Si <strong className="text-emerald-100">{email.trim()}</strong> tiene una cuenta con nosotros, te va a llegar un correo con el link para poner tu contraseña nueva. Revisa también spam/promociones.
              </span>
            </motion.div>
          ) : (
            <>
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-5 p-3 rounded-lg bg-red-950/90 border border-red-500/60 flex items-center gap-2 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                    <Mail className="w-3.5 h-3.5 text-red-400" />
                    Correo Registrado
                  </label>
                  <input
                    id="forgot-password-input-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={e => setEmail(stripSpaces(e.target.value))}
                    onKeyDown={() => sound.playKeyType()}
                    placeholder="tu-correo@ejemplo.com"
                    className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                  />
                </div>

                <div className="pt-3">
                  <button
                    id="forgot-password-submit-btn"
                    type="submit"
                    disabled={isSubmitting}
                    onMouseEnter={() => sound.playButtonHover()}
                    className="w-full min-h-[48px] py-3.5 px-6 rounded-md bg-[#722F37] border border-[#d4af37]/50 hover:border-[#e8cf8f] text-[#fcf8f0] hover:text-white font-marcellus text-xs font-semibold tracking-[0.18em] sm:tracking-[0.25em] uppercase flex items-center justify-center gap-2 cursor-pointer transition-all duration-300 hover:bg-[#8a3942] hover:shadow-[0_0_24px_rgba(212,175,55,0.25)] disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                        <span>Enviando...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-3.5 h-3.5 text-red-400" />
                        <span>MANDAR LINK DE RECUPERACIÓN</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
