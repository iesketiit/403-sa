import React, { useState } from 'react';
import { stripSpaces } from '../utils/sanitize';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  Send, 
  CheckCircle, 
  AlertCircle, 
  Lock, 
  Sparkles, 
  ShieldAlert, 
  Mail, 
  Phone, 
  Instagram, 
  MapPin, 
  User, 
  Video,
  KeyRound,
  Search,
  Clock,
  CheckCircle2,
  ArrowRight,
  Flame
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ScreenView, AccessRequest } from '../types';
import { saveAccessRequest, lookupAccessRequest, validateAccessCode } from '../utils/api';
import { sound } from '../utils/soundEngine';
import { WhatsAppOptIn } from '../components/WhatsAppOptIn';

interface RequestAccessViewProps {
  onNavigate: (screen: ScreenView) => void;
  defaultCity?: string;
  eventId?: string;
  minAge?: number;
  isUncensored?: boolean;
  soldOutPercent?: number;
}

export const RequestAccessView: React.FC<RequestAccessViewProps> = ({
  onNavigate,
  defaultCity = '',
  eventId,
  minAge = 18,
  isUncensored = false,
  soldOutPercent,
}) => {
  const [activeTab, setActiveTab] = useState<'new' | 'lookup'>('new');
  const [formData, setFormData] = useState({
    fullName: '',
    city: defaultCity,
    email: '',
    phone: '',
    instagram: '',
    tiktok: '',
    birthdate: '',
    accessCode: '',
    website: '', // honeypot: campo invisible para humanos, los bots sí lo llenan
  });

  // Código de Arconte O de Referido — un solo campo, se valida en tiempo
  // real y el servidor detecta cuál de los dos tipos es.
  const [accessCodeStatus, setAccessCodeStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [accessCodeType, setAccessCodeType] = useState<'promoter' | 'referral' | null>(null);

  // Consentimientos — las dos primeras son obligatorias, la de marketing
  // es independiente y nunca bloquea el envío si queda desmarcada.
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [socialReviewConsent, setSocialReviewConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<AccessRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Sello de cera que se "rompe" justo al enviar la solicitud — dura lo
  // que tarda la animación y luego se limpia solo, revelando la
  // confirmación como si se abriera un sobre oficial de la Corte.
  const [sealBreaking, setSealBreaking] = useState(false);

  // Lookup state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState<AccessRequest | null | 'not_found'>(null);

  const handleCheckAccessCode = async () => {
    const code = formData.accessCode.trim();
    if (!code) {
      setAccessCodeStatus('idle');
      setAccessCodeType(null);
      return;
    }
    setAccessCodeStatus('checking');
    const result = await validateAccessCode(code);
    setAccessCodeStatus(result.valid ? 'valid' : 'invalid');
    setAccessCodeType(result.type);
    sound.playClick();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // Honeypot: si esto tiene algo, es un bot. Fingimos éxito sin escribir
    // nada en la base de datos, para no darle pistas de que fue detectado.
    if (formData.website.trim()) {
      sound.playClick();
      setIsSubmitting(true);
      setTimeout(() => {
        setIsSubmitting(false);
        setSubmittedRequest({
          id: 'noop',
          fullName: formData.fullName.trim() || 'invitado',
          city: formData.city.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          instagram: formData.instagram.trim(),
          status: 'pending',
          createdAt: new Date().toISOString(),
        } as AccessRequest);
      }, 900);
      return;
    }

    // Strict validation: Everything required except TikTok
    if (!formData.fullName.trim()) {
      setErrorMsg('El campo "Nombre" es estrictamente obligatorio.');
      sound.playGlitch();
      return;
    }
    if (!formData.city.trim()) {
      setErrorMsg('El campo "Ciudad" es estrictamente obligatorio.');
      sound.playGlitch();
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      setErrorMsg('Ingresa un correo electrónico válido para recibir tu invitación.');
      sound.playGlitch();
      return;
    }
    if (!formData.phone.trim()) {
      setErrorMsg('El "Número de teléfono" es estrictamente obligatorio.');
      sound.playGlitch();
      return;
    }
    if (!formData.instagram.trim()) {
      setErrorMsg('El "Instagram" es obligatorio para la curaduría del evento.');
      sound.playGlitch();
      return;
    }
    if (!formData.birthdate) {
      setErrorMsg('Tu fecha de nacimiento es obligatoria.');
      sound.playGlitch();
      return;
    }

    // Verifica la edad exacta (no solo el año) a partir de la fecha de
    // nacimiento — 403 es un evento estrictamente para mayores de edad.
    const birth = new Date(formData.birthdate);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const hasHadBirthdayThisYear =
      today.getMonth() > birth.getMonth() ||
      (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate());
    if (!hasHadBirthdayThisYear) age -= 1;

    if (age < minAge) {
      setErrorMsg(`403 es una experiencia exclusiva para mayores de ${minAge} años. No podemos procesar tu solicitud.`);
      sound.playGlitch();
      return;
    }

    if (!privacyConsent || !socialReviewConsent) {
      setErrorMsg('Debes aceptar la Política de Privacidad y autorizar la revisión de tus redes para continuar.');
      sound.playGlitch();
      return;
    }

    if (accessCodeStatus === 'invalid') {
      setErrorMsg('El código de Arconte o Referido que ingresaste no es válido. Corrígelo o bórralo para continuar.');
      sound.playGlitch();
      return;
    }

    // Si escribió un código pero nunca presionó "Validar", lo verificamos
    // ahora mismo antes de enviar — nunca se envía un código sin confirmar.
    let finalCodeType = accessCodeType;
    if (formData.accessCode.trim() && accessCodeStatus === 'idle') {
      const result = await validateAccessCode(formData.accessCode.trim());
      if (!result.valid) {
        setErrorMsg('El código de Arconte o Referido que ingresaste no es válido. Corrígelo o bórralo para continuar.');
        setAccessCodeStatus('invalid');
        sound.playGlitch();
        return;
      }
      finalCodeType = result.type;
      setAccessCodeStatus('valid');
      setAccessCodeType(result.type);
    }

    sound.playClick();
    setIsSubmitting(true);

    const trimmedCode = formData.accessCode.trim();
    const { data: newRequest, error } = await saveAccessRequest({
      fullName: formData.fullName.trim(),
      city: formData.city.trim(),
      email: formData.email.trim().toLowerCase(),
      phone: formData.phone.trim(),
      instagram: formData.instagram.trim().startsWith('@')
        ? formData.instagram.trim()
        : `@${formData.instagram.trim()}`,
      tiktok: formData.tiktok.trim() ? formData.tiktok.trim() : undefined,
      promoterCodeUsed: trimmedCode && finalCodeType === 'promoter' ? trimmedCode : undefined,
      referralCodeUsed: trimmedCode && finalCodeType === 'referral' ? trimmedCode : undefined,
    }, eventId, {
      birthdate: formData.birthdate,
      privacyConsent,
      socialReviewConsent,
      marketingConsent,
    });

    setIsSubmitting(false);

    if (!newRequest) {
      sound.playGlitch();
      setErrorMsg(error || 'No se pudo enviar tu solicitud. Intenta de nuevo.');
      return;
    }

    sound.playSuccess();
    sound.playNoTodosEntranVoice();
    setSubmittedRequest(newRequest);
    setSealBreaking(true);
    setTimeout(() => setSealBreaking(false), 1100);

    try {
      confetti({
        particleCount: 60,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#f3e7cf', '#a08d6f', '#331413'],
      });
    } catch {
      // Fallback
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    sound.playClick();
    if (!searchQuery.trim()) return;

    const found = await lookupAccessRequest(searchQuery.trim());

    if (found) {
      sound.playSuccess();
      setSearchResult(found);
    } else {
      sound.playGlitch();
      setSearchResult('not_found');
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
        <div className="w-full max-w-xl mb-4 text-center">
          <span className="text-[11px] font-bold tracking-[0.3em] text-[#DC3A16] uppercase">
            403 × DVOID — UNCENSORED
          </span>
        </div>
      )}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-xl"
      >
        {/* Back navigation button */}
        <div className="flex items-center justify-between mb-6">
          <button
            id="request-back-btn"
            onClick={() => {
              sound.playClick();
              onNavigate('home');
            }}
            className="inline-flex items-center gap-2 text-xs font-mono-code text-slate-400 hover:text-slate-200 transition-colors group cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            <span>VOLVER AL INICIO</span>
          </button>

          {/* Mode Switcher */}
          <div className="flex items-center p-1 rounded-lg bg-black/60 border border-slate-800 text-xs font-marcellus">
            <button
              onClick={() => {
                sound.playClick();
                setActiveTab('new');
              }}
              className={`px-3 py-1 rounded-md transition-all ${
                activeTab === 'new'
                  ? 'bg-red-950/80 text-slate-100 border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Nueva Solicitud
            </button>
            <button
              onClick={() => {
                sound.playClick();
                setActiveTab('lookup');
              }}
              className={`px-3 py-1 rounded-md transition-all flex items-center gap-1.5 ${
                activeTab === 'lookup'
                  ? 'bg-red-950/80 text-slate-100 border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Search className="w-3 h-3 text-red-400" />
              <span>Consultar Estado</span>
            </button>
          </div>
        </div>

        {activeTab === 'lookup' ? (
          /* STATUS LOOKUP CONTAINER */
          <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#0a0203] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)] relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-slate-200 to-red-600" />

            <div className="text-center mb-6">
              <h2 className="font-marcellus text-2xl sm:text-3xl font-bold text-slate-100">
                Estado de tu Solicitud
              </h2>
              <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
                Ingresa el correo, número telefónico o código de radicado con el que solicitaste tu acceso.
              </p>
            </div>

            <form onSubmit={handleLookup} className="space-y-4 mb-6">
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="tu-correo@ejemplo.com o ID de radicado"
                  className="flex-1 px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all"
                />
                <button
                  type="submit"
                  className="px-5 py-3 bg-red-950 border border-slate-700 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>BUSCAR</span>
                </button>
              </div>
            </form>

            {searchResult === 'not_found' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-5 rounded-xl bg-black/60 border border-red-900/60 text-center space-y-2"
              >
                <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
                <h4 className="font-marcellus text-sm font-bold text-slate-200">No encontramos registros coincidentes</h4>
                <p className="text-xs text-slate-400">
                  Verifica que el correo o número coincida exactamente con el ingresado en tu solicitud.
                </p>
              </motion.div>
            )}

            {searchResult && searchResult !== 'not_found' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-5 rounded-xl bg-gradient-to-b from-[#1c0408] to-black border border-slate-700 shadow-[0_0_25px_rgba(160,141,111,0.2)] space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-[10px] font-mono-code text-slate-400">EXPEDIENTE 403</span>
                    <h3 className="font-marcellus text-base font-bold text-slate-100">{searchResult.fullName}</h3>
                  </div>
                  <span className={`px-2.5 py-1 rounded text-[10px] font-mono-code font-bold uppercase ${
                    searchResult.status === 'approved' 
                      ? 'bg-green-950 border border-green-700 text-green-300' 
                      : searchResult.status === 'rejected'
                      ? 'bg-red-950 border border-red-800 text-red-300'
                      : 'bg-slate-900 border border-slate-700 text-slate-300'
                  }`}>
                    {searchResult.status === 'approved' 
                      ? '✓ APROBADA // ACCESO CONCEDIDO' 
                      : searchResult.status === 'rejected'
                      ? '✕ NO AUTORIZADO'
                      : '⏳ EN REVISIÓN DE ARCONTES'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs font-mono-code">
                  <div>
                    <span className="text-slate-500 block text-[9px]">RADICADO ID:</span>
                    <span className="text-slate-300">{searchResult.id}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">CIUDAD:</span>
                    <span className="text-slate-300">{searchResult.city}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">CORREO:</span>
                    <span className="text-slate-300 truncate block">{searchResult.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[9px]">INSTAGRAM:</span>
                    <span className="text-slate-300">{searchResult.instagram}</span>
                  </div>
                </div>

                {searchResult.status === 'approved' && (
                  <div className="p-3 rounded-lg bg-green-950/40 border border-green-800/60 text-xs text-green-200 flex items-center justify-between">
                    <div>
                      <p className="font-semibold">Credencial Asignada:</p>
                      <p className="font-mono-code text-sm font-bold text-white">{searchResult.invitationCode || 'INV-403-VIP'}</p>
                    </div>
                    <button
                      onClick={() => {
                        sound.playClick();
                        onNavigate('login');
                      }}
                      className="px-4 py-2 rounded bg-green-900 hover:bg-green-800 text-white font-marcellus text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <span>Ingresar al Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        ) : !submittedRequest ? (
          /* Form container */
          <div className="p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#140407] via-[#0a0203] to-[#040102] border border-slate-800 shadow-[0_0_50px_rgba(160,141,111,0.2)] relative overflow-hidden">
            {/* Top accent bar */}
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-red-600 via-slate-200 to-red-600" />

            <div className="text-center mb-6">
              <h2 className="font-marcellus text-2xl sm:text-3xl font-bold text-slate-100">
                Solicitud de Invitación
              </h2>
              {soldOutPercent != null && (
                <div className="flex justify-center mt-3">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5, delay: 0.05 }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-700/50 bg-red-950/30 text-red-200 shadow-[0_0_15px_rgba(225,29,72,0.2)]"
                  >
                    <Flame className="w-3.5 h-3.5 text-red-400" />
                    <span className="font-marcellus text-[11px] font-semibold tracking-[0.2em] uppercase">{soldOutPercent}% AGOTADO</span>
                  </motion.div>
                </div>
              )}
              <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto leading-relaxed font-sans">
                El evento cuenta con cupos estrictamente limitados. Rellena todos los campos requeridos para someter tu perfil a curaduría.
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

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Honeypot anti-bots: invisible para humanos, los bots lo autorellenan */}
              <div
                style={{
                  position: 'absolute',
                  left: '-9999px',
                  width: '1px',
                  height: '1px',
                  overflow: 'hidden',
                }}
                aria-hidden="true"
              >
                <label htmlFor="req-input-website">Sitio web</label>
                <input
                  id="req-input-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={formData.website}
                  onChange={e => setFormData({ ...formData, website: e.target.value })}
                />
              </div>

              {/* 1. Nombre Completo */}
              <div>
                <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                  <User className="w-3.5 h-3.5 text-red-400" />
                  Nombre Completo *
                </label>
                <input
                  id="req-input-name"
                  type="text"
                  required
                  autoComplete="off"
                  value={formData.fullName}
                  onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="Tu nombre y apellido oficial"
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                />
              </div>

              {/* 2. Ciudad */}
              <div>
                <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                  <MapPin className="w-3.5 h-3.5 text-red-400" />
                  Tu Reino *
                </label>
                <input
                  id="req-input-city"
                  type="text"
                  required
                  autoComplete="off"
                  value={formData.city}
                  onChange={e => setFormData({ ...formData, city: e.target.value })}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="El territorio desde donde llegas"
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                />
              </div>

              {/* 3. Correo Electrónico */}
              <div>
                <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                  <Mail className="w-3.5 h-3.5 text-red-400" />
                  Correo Electrónico *
                </label>
                <input
                  id="req-input-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: stripSpaces(e.target.value) })}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="correo@ejemplo.com"
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                />
              </div>

              {/* 4. Número de Teléfono */}
              <div>
                <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                  <Phone className="w-3.5 h-3.5 text-red-400" />
                  Número de Teléfono / WhatsApp *
                </label>
                <input
                  id="req-input-phone"
                  type="tel"
                  required
                  autoComplete="off"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="123456789"
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                />
              </div>

              {/* 5. Instagram */}
              <div>
                <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                  <Instagram className="w-3.5 h-3.5 text-red-400" />
                  Instagram *
                </label>
                <input
                  id="req-input-instagram"
                  type="text"
                  required
                  autoComplete="off"
                  value={formData.instagram}
                  onChange={e => setFormData({ ...formData, instagram: e.target.value })}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="@usuario"
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all focus:shadow-[0_0_15px_rgba(232,207,143,0.15)]"
                />
              </div>

              {/* 6. TikTok (Opcional) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-marcellus font-semibold text-slate-300 uppercase flex items-center gap-1.5 tracking-wider">
                    <Video className="w-3.5 h-3.5 text-slate-400" />
                    TikTok
                  </label>
                  <span className="text-[10px] font-mono-code text-slate-500 uppercase">
                    (OPCIONAL)
                  </span>
                </div>
                <input
                  id="req-input-tiktok"
                  type="text"
                  autoComplete="off"
                  value={formData.tiktok}
                  onChange={e => setFormData({ ...formData, tiktok: e.target.value })}
                  onKeyDown={() => sound.playKeyType()}
                  placeholder="@usuario (opcional)"
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all"
                />
              </div>

              {/* Código de Arconte o Referido — opcional, aumenta las probabilidades de ser aceptado */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <label className="text-xs font-marcellus font-semibold text-slate-300 uppercase flex items-center gap-1.5 tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Código de Arconte o Referido
                  </label>
                  <span className="text-[10px] font-mono-code text-slate-500 uppercase">
                    (OPCIONAL)
                  </span>
                </div>
                <p className="text-[11px] text-amber-200/60 mb-2">
                  Esto te da más posibilidades de ser aceptado — un Arconte o un miembro de la
                  comunidad respalda tu solicitud.
                </p>
                <div className="flex gap-2">
                  <input
                    id="req-input-access-code"
                    type="text"
                    autoComplete="off"
                    value={formData.accessCode}
                    onChange={e => {
                      setFormData({ ...formData, accessCode: stripSpaces(e.target.value) });
                      setAccessCodeStatus('idle');
                      setAccessCodeType(null);
                    }}
                    onKeyDown={() => sound.playKeyType()}
                    placeholder="Código de Arconte o de Referido (opcional)"
                    className={`flex-1 px-4 py-3 bg-black/70 border rounded-xl text-xs sm:text-sm text-slate-100 placeholder-slate-600 outline-none transition-all ${
                      accessCodeStatus === 'valid'
                        ? 'border-green-600/60'
                        : accessCodeStatus === 'invalid'
                        ? 'border-red-600/60'
                        : 'border-slate-800 focus:border-slate-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleCheckAccessCode}
                    disabled={accessCodeStatus === 'checking' || !formData.accessCode.trim()}
                    className="px-4 py-3 rounded-xl border border-amber-700/50 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40 text-xs font-marcellus tracking-wide transition-all disabled:opacity-40 shrink-0"
                  >
                    {accessCodeStatus === 'checking' ? '...' : 'Validar'}
                  </button>
                </div>
                {accessCodeStatus === 'valid' && (
                  <p className="text-[11px] text-green-400 mt-1.5 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {accessCodeType === 'promoter' ? 'Código de Arconte válido.' : 'Código de Referido válido.'}
                  </p>
                )}
                {accessCodeStatus === 'invalid' && (
                  <p className="text-[11px] text-red-400 mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Código no reconocido — corrígelo o déjalo vacío.
                  </p>
                )}
              </div>

              {/* 7. Fecha de nacimiento — 403 es estrictamente 18+ */}
              <div>
                <label className="block text-xs font-marcellus font-semibold text-slate-300 uppercase mb-1.5 flex items-center gap-1.5 tracking-wider">
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                  Fecha de nacimiento *
                </label>
                <input
                  id="req-input-birthdate"
                  type="date"
                  required
                  value={formData.birthdate}
                  onChange={e => setFormData({ ...formData, birthdate: e.target.value })}
                  onKeyDown={e => e.preventDefault()}
                  onClick={e => (e.currentTarget as any).showPicker?.()}
                  onFocus={e => (e.currentTarget as any).showPicker?.()}
                  className="w-full px-4 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm text-slate-100 outline-none transition-all cursor-pointer"
                />
                <p className="text-[10px] font-mono-code text-slate-500 mt-1">
                  Deberás presentar un documento de identidad válido al ingresar. Si la edad
                  declarada es falsa o no presentas el documento, se negará el acceso sin reembolso.
                </p>
              </div>

              {/* Consentimientos — las dos primeras son obligatorias */}
              <div className="space-y-3 pt-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    id="req-consent-privacy"
                    checked={privacyConsent}
                    onChange={e => setPrivacyConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-400 leading-relaxed">
                    He leído y acepto la{' '}
                    <a
                      href="/privacidad"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-slate-200 underline hover:text-white"
                    >
                      Política de Privacidad
                    </a>{' '}
                    y autorizo a 403 Events LLC a recopilar y tratar los datos proporcionados para
                    gestionar mi solicitud de acceso. *
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    id="req-consent-social"
                    checked={socialReviewConsent}
                    onChange={e => setSocialReviewConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-400 leading-relaxed">
                    Autorizo a 403 Events LLC a revisar los perfiles públicos de Instagram y TikTok
                    indicados en esta solicitud exclusivamente para evaluar mi acceso a la comunidad
                    y a los eventos de 403. *
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    id="req-consent-marketing"
                    checked={marketingConsent}
                    onChange={e => setMarketingConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-500 leading-relaxed">
                    Quiero recibir novedades, invitaciones y anuncios de futuras experiencias de 403.
                    (Opcional)
                  </span>
                </label>
              </div>

              {/* Submit Button */}
              <div className="pt-4">
                <button
                  id="req-submit-btn"
                  type="submit"
                  disabled={isSubmitting}
                  onMouseEnter={() => sound.playButtonHover()}
                  className="w-full py-3.5 px-6 rounded-md bg-[#1f0509] border border-red-900/80 hover:border-slate-300 text-slate-100 hover:text-white font-marcellus text-xs font-semibold tracking-[0.25em] uppercase flex items-center justify-center gap-2 cursor-pointer transition-all duration-300 hover:bg-[#320810] hover:shadow-[0_0_20px_rgba(225,29,72,0.3)] disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                      <span>Transmitiendo...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 text-red-400" />
                      <span>ENVIAR SOLICITUD DE ACCESO</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* Confirmation card after submission */
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative overflow-hidden p-6 sm:p-8 rounded-2xl bg-gradient-to-b from-[#180407] via-[#0d0204] to-[#040102] border border-slate-700 shadow-[0_0_50px_rgba(225,29,72,0.25)] text-center space-y-5"
          >
            {/* Sello de cera roto — se ve un instante justo al enviar la
               solicitud, como si se abriera un sobre oficial de la Corte,
               y luego se desvanece solo revelando la confirmación. */}
            <AnimatePresence>
              {sealBreaking && (
                <motion.div
                  key="seal-break-overlay"
                  className="absolute inset-0 z-30 flex items-center justify-center bg-black/80"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.5 } }}
                >
                  {/* Flash dorado en el instante de la ruptura */}
                  <motion.div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 0.85, 0] }}
                    transition={{ duration: 0.55, times: [0, 0.2, 1], delay: 0.35 }}
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,200,120,0.85) 0%, rgba(216,25,32,0.35) 45%, transparent 75%)',
                    }}
                  />

                  {/* Sello completo, aparece y se estampa */}
                  <motion.div
                    aria-hidden="true"
                    className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center font-marcellus font-black text-base sm:text-lg text-[#1a0304]"
                    style={{
                      background: 'radial-gradient(circle at 35% 30%, #d1c5af, #7a1a1e 55%, #2b0507 100%)',
                      boxShadow: '0 0 25px rgba(209,197,175,0.6), inset 0 1px 2px rgba(255,255,255,0.3)',
                      border: '1px solid rgba(209,197,175,0.6)',
                    }}
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: [0.3, 1.15, 1, 1], opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 0.65, times: [0, 0.35, 0.5, 1] }}
                  >
                    403
                  </motion.div>

                  {/* Mitad izquierda — se rompe y sale volando */}
                  <motion.div
                    aria-hidden="true"
                    className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full"
                    style={{
                      background: 'radial-gradient(circle at 35% 30%, #d1c5af, #7a1a1e 55%, #2b0507 100%)',
                      clipPath: 'polygon(0 0, 50% 0, 50% 100%, 0 100%)',
                      boxShadow: '0 0 25px rgba(209,197,175,0.5)',
                    }}
                    initial={{ x: 0, y: 0, rotate: 0, opacity: 0 }}
                    animate={{ x: -60, y: 25, rotate: -35, opacity: [0, 1, 0] }}
                    transition={{ delay: 0.35, duration: 0.65, ease: 'easeIn' }}
                  />

                  {/* Mitad derecha — se rompe y sale volando */}
                  <motion.div
                    aria-hidden="true"
                    className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full"
                    style={{
                      background: 'radial-gradient(circle at 65% 30%, #d1c5af, #7a1a1e 55%, #2b0507 100%)',
                      clipPath: 'polygon(50% 0, 100% 0, 100% 100%, 50% 100%)',
                      boxShadow: '0 0 25px rgba(209,197,175,0.5)',
                    }}
                    initial={{ x: 0, y: 0, rotate: 0, opacity: 0 }}
                    animate={{ x: 60, y: 25, rotate: 35, opacity: [0, 1, 0] }}
                    transition={{ delay: 0.35, duration: 0.65, ease: 'easeIn' }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-red-950 to-black border border-slate-600 mx-auto flex items-center justify-center shadow-[0_0_25px_rgba(225,29,72,0.3)]">
              <CheckCircle className="w-8 h-8 text-red-400" />
            </div>

            <div>
              <span className="text-xs font-marcellus text-slate-400 uppercase tracking-widest block mb-1">
                // SOLICITUD REGISTRADA CON ÉXITO
              </span>
              <h2 className="font-marcellus text-2xl sm:text-3xl font-bold text-slate-100">
                Tu perfil está en evaluación
              </h2>
              <p className="text-xs text-slate-300 max-w-md mx-auto mt-2 leading-relaxed">
                Tu solicitud será revisada por 403 Global y el equipo local de tu ciudad. Enviar una
                solicitud no garantiza aprobación ni reserva una entrada. Si eres aprobado, tendrás
                <strong className="text-white"> 5 días para comprar tu entrada</strong> (o hasta las 23:59 del
                día anterior al evento, lo que llegue primero). Si no compras a tiempo, tu cupo pasa a otra persona.
              </p>
              <p className="text-[11px] text-amber-200/70 max-w-md mx-auto mt-3 leading-relaxed flex items-start gap-1.5 justify-center">
                <span aria-hidden="true">⚠️</span>
                <span>Revisa también tu carpeta de <strong className="text-amber-100">Spam / No deseado</strong> — a veces el correo con tu contraseña llega ahí primero.</span>
              </p>
            </div>

            {/* Request Summary Badge */}
            <div className="p-4 rounded-xl bg-black/60 border border-slate-900 max-w-md mx-auto text-left font-mono-code text-xs space-y-1.5">
              <div className="flex justify-between text-slate-400">
                <span>RADICADO:</span>
                <span className="text-red-400 font-bold">{submittedRequest.id}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>CIUDAD:</span>
                <span className="text-slate-200">{submittedRequest.city}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>ESTADO:</span>
                <span className="text-slate-300 font-bold">EN REVISIÓN // PENDIENTE</span>
              </div>
            </div>

            {/* Que escriba primero al número de avisos (protege el número). */}
            <WhatsAppOptIn variant="inline" firstName={(submittedRequest.fullName || '').trim().split(/\s+/)[0]} />

            {/* Instant Demo Shortcut to proceed */}
            <div className="pt-2 space-y-3">
              <button
                id="req-login-redirect-btn"
                onClick={() => {
                  sound.playClick();
                  onNavigate('login');
                }}
                className="w-full sm:w-auto px-8 py-3.5 rounded-md bg-[#25060b] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-semibold uppercase tracking-widest transition-all duration-300 hover:bg-[#350910] hover:shadow-[0_0_20px_rgba(225,29,72,0.3)]"
              >
                Ir a Pantalla de Acceso (Fase 2)
              </button>

              <p className="text-[11px] font-mono-code text-slate-500">
                * Puedes usar las credenciales de prueba en el login para experimentar el portal de inmediato.
              </p>
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
};
