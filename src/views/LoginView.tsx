import React, { useState } from 'react';
import { stripSpaces } from '../utils/sanitize';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Key,
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { ScreenView, UserAccount } from '../types';
import { signIn, requestMagicLogin } from '../utils/api';
import { sound } from '../utils/soundEngine';
import { StatusLookupBox } from '../components/StatusLookupBox';

interface LoginViewProps {
  onNavigate: (screen: ScreenView) => void;
  onLoginSuccess: (user: UserAccount) => void;
  eventId?: string;
  isUncensored?: boolean;
  onSwitchEvent?: () => void;
  /** Ciudad SOLD OUT: no se ofrece "Solicitar acceso". */
  soldOut?: boolean;
}

// Login simplificado: solo correo + contraseña. Ya no existe la pestaña de
// "Activar Invitación" — tanto las solicitudes de acceso aprobadas como las
// cortesías de promotor generan la cuenta automáticamente (con contraseña
// ya asignada) y se la envían por correo. El invitado entra directo aquí.
export const LoginView: React.FC<LoginViewProps> = ({ onNavigate, onLoginSuccess, eventId, isUncensored = false, onSwitchEvent, soldOut = false }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [magicBusy, setMagicBusy] = useState(false);
  const [magicMsg, setMagicMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleMagicLink = async () => {
    setErrorMsg('');
    setMagicMsg(null);
    const clean = stripSpaces(email).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      setMagicMsg({ ok: false, text: 'Escribe arriba el correo con el que te registraste.' });
      sound.playGlitch();
      return;
    }
    sound.playClick();
    setMagicBusy(true);
    const res = await requestMagicLogin(clean);
    setMagicBusy(false);
    setMagicMsg(res.error ? { ok: false, text: res.error } : { ok: true, text: res.message ?? 'Revisa tu correo.' });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Por favor ingresa tu correo y contraseña asignada.');
      sound.playGlitch();
      return;
    }

    sound.playClick();
    setIsSubmitting(true);

    const { user, error, redirectSlug } = await signIn(email.trim(), password, eventId);

    if (redirectSlug) {
      // Su cuenta es de otra ciudad: la sesión ya quedó iniciada, se le lleva allá.
      sound.playSuccess();
      window.location.assign(`/${redirectSlug}`);
      return;
    }
    setIsSubmitting(false);

    if (user) {
      sound.playSuccess();
      onLoginSuccess(user);
    } else {
      sound.playGlitch();
      setErrorMsg(error || 'Credenciales no autorizadas en el sistema 403.');
    }
  };

  return (
    <div
      className={`relative z-10 min-h-[calc(100vh-76px)] flex flex-col items-center justify-center px-4 sm:px-6 py-8 md:py-12 ${
        isUncensored ? 'bg-black' : ''
      }`}
      style={isUncensored ? { filter: 'hue-rotate(18deg) saturate(1.2) brightness(0.96)' } : undefined}
    >
      {isUncensored && (
        <div className="w-full max-w-md mb-4 flex items-center justify-center gap-3">
          <span className="text-[11px] font-bold tracking-[0.3em] text-[#9b3b46] uppercase">
            403 × DVOID — UNCENSORED
          </span>
          {onSwitchEvent && (
            <button
              onClick={onSwitchEvent}
              className="text-[10px] tracking-[0.2em] text-slate-400 hover:text-slate-200 underline underline-offset-4 transition-colors"
            >
              Salir
            </button>
          )}
        </div>
      )}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md"
      >
        {/* Back navigation button */}
        <button
          id="login-back-btn"
          onClick={() => {
            sound.playClick();
            onNavigate('home');
          }}
          className="inline-flex items-center gap-2 text-xs font-mono-code text-slate-400 hover:text-slate-200 mb-6 transition-colors group cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          <span>VOLVER AL INICIO</span>
        </button>

        {/* Login Container */}
        <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#0a0203] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)] relative overflow-hidden">
          {/* Top glowing bar */}
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-slate-200 to-red-600" />

          <div className="text-center mb-6">
            <h2 className="font-marcellus text-2xl sm:text-3xl font-bold text-slate-100">
              Autenticación
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-sans">
              Ingresa tus credenciales autorizadas
            </p>
          </div>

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

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                <Mail className="w-3.5 h-3.5 text-red-400" />
                Correo / Usuario Aprobado
              </label>
              <input
                id="login-input-email"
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

            <div>
              <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                <Lock className="w-3.5 h-3.5 text-red-400" />
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="login-input-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(stripSpaces(e.target.value))}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="••••••••••••"
                  className="w-full px-4 py-3 pr-11 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                />
                <button
                  type="button"
                  id="login-toggle-password-visibility-btn"
                  onClick={() => {
                    sound.playClick();
                    setShowPassword(!showPassword);
                  }}
                  onMouseEnter={() => sound.playHover()}
                  title={showPassword ? 'Ocultar contraseña' : 'Ver caracteres de contraseña'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 transition-colors focus:outline-none cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 text-red-400" />
                  ) : (
                    <Eye className="w-4 h-4 text-slate-500" />
                  )}
                </button>
              </div>
              <div className="text-right mt-1.5">
                <button
                  type="button"
                  id="login-goto-forgot-password-btn"
                  onClick={() => {
                    sound.playClick();
                    onNavigate('forgot-password');
                  }}
                  className="text-[11px] text-slate-500 hover:text-slate-300 underline underline-offset-2 transition-colors cursor-pointer"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            </div>

            <div className="pt-3">
              <button
                id="login-submit-btn"
                type="submit"
                disabled={isSubmitting}
                onMouseEnter={() => sound.playButtonHover()}
                className="w-full py-3.5 px-6 rounded-md bg-[#1f0509] border border-red-900/80 hover:border-slate-300 text-slate-100 hover:text-white font-marcellus text-xs font-semibold tracking-[0.25em] uppercase flex items-center justify-center gap-2 cursor-pointer transition-all duration-300 hover:bg-[#320810] hover:shadow-[0_0_20px_rgba(225,29,72,0.3)] disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                    <span>Verificando...</span>
                  </>
                ) : (
                  <>
                    <Key className="w-3.5 h-3.5 text-red-400" />
                    <span>DESBLOQUEAR Y ENTRAR</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Entrar sin contraseña: enlace de un solo uso al correo. */}
          <div className="mt-4 pt-4 border-t border-slate-800/70">
            <button
              type="button"
              id="login-magic-link-btn"
              onClick={handleMagicLink}
              disabled={magicBusy}
              onMouseEnter={() => sound.playButtonHover()}
              className="w-full py-3 px-6 rounded-md bg-black/40 border border-[#a08d6f]/50 hover:border-[#d8c7a3] text-[#d8c7a3] hover:text-[#f3e7cf] font-marcellus text-[11px] font-semibold tracking-[0.2em] uppercase flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" />
              {magicBusy ? 'Enviando…' : 'Entrar con enlace a mi correo'}
            </button>
            <p className="mt-2 text-[11px] text-slate-500 text-center">
              ¿No recuerdas tu contraseña? Escribe tu correo arriba y te mandamos un botón para entrar sin ella.
            </p>
            {magicMsg && (
              <p className={`mt-2 text-[11px] text-center ${magicMsg.ok ? 'text-green-300' : 'text-red-300'}`}>{magicMsg.text}</p>
            )}
          </div>

          {/* Prompt to request access if not registered */}
          <div className="mt-6 text-center">
            {soldOut ? (
              <p className="text-xs text-slate-400">
                <span className="font-marcellus tracking-[0.25em] text-[#c9a96e]">SOLD OUT</span> · ya no se reciben
                solicitudes. Si ya tienes tu entrada, entra con tu correo y contraseña.
              </p>
            ) : (
            <p className="text-xs text-slate-400">
              ¿Aún no tienes acceso?{' '}
              <button
                type="button"
                id="login-goto-request-btn"
                onClick={() => {
                  sound.playClick();
                  onNavigate('request-access');
                }}
                className="text-slate-200 hover:text-white underline font-marcellus tracking-wider cursor-pointer"
              >
                Solicitar Acceso
              </button>
            </p>
            )}
            <p className="text-[11px] text-slate-500 mt-2">
              Si tu solicitud fue aprobada o recibiste una cortesía, revisa tu correo — ya tienes usuario y contraseña listos para entrar aquí.
            </p>
            <StatusLookupBox />
          </div>
        </div>
      </motion.div>
    </div>
  );
};
