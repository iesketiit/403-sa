import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { 
  X, 
  Download, 
  Share2, 
  Calendar, 
  ShieldCheck, 
  Sparkles, 
  QrCode as QrIcon, 
  Check, 
  ExternalLink,
  Lock,
  Instagram
} from 'lucide-react';
import QRCode from 'qrcode';
import { sound } from '../utils/soundEngine';
import { generateGoogleCalendarUrl, downloadIcsFile } from '../utils/calendar';
import { MaskReassemble } from './MaskReassemble';
import { EVENT_ICON_COMPONENTS } from '../utils/eventIcons';
import { EventIcon } from '../types';
import { renderPassStory } from '../utils/passStory';

export interface PassData {
  id: string;
  holderName: string;
  tierName: string;
  code: string;
  city: string;
  dateIso: string;
  companionName?: string;
  venueName?: string;
  isCourtesy?: boolean;
  icon?: EventIcon;
}

interface DigitalPassModalProps {
  isOpen: boolean;
  onClose: () => void;
  pass: PassData | null;
}

export const DigitalPassModal: React.FC<DigitalPassModalProps> = ({
  isOpen,
  onClose,
  pass,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [isGeneratingPng, setIsGeneratingPng] = useState(false);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Intro: la máscara rota se reconstruye antes de revelar el pase — cada
  // vez que el modal se abre de nuevo, se repite (se siente como si algo
  // "materializara" tu credencial en ese instante).
  const [showIntro, setShowIntro] = useState(true);

  useEffect(() => {
    if (isOpen) setShowIntro(true);
  }, [isOpen]);

  // Inclinación 3D tipo carta física: la tarjeta sigue el mouse (o el dedo
  // en celular) como si tuviera profundidad real. Vuelve a su posición
  // plana al soltar/salir.
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const cardRef = useRef<HTMLDivElement | null>(null);

  const updateTiltFromPoint = (clientX: number, clientY: number) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (clientX - rect.left) / rect.width; // 0..1
    const py = (clientY - rect.top) / rect.height; // 0..1
    const MAX_TILT = 9; // grados — sutil, no mareador
    setTilt({
      rx: (0.5 - py) * MAX_TILT * 2,
      ry: (px - 0.5) * MAX_TILT * 2,
    });
  };

  const resetTilt = () => {
    touchingRef.current = false;
    setTilt({ rx: 0, ry: 0 });
  };

  // Giroscopio: en celular la carta brilla al mover el teléfono, sin tocar
  // la pantalla, como una invitación con lámina metálica bajo la luz. En
  // iPhone el navegador pide permiso la primera vez que se toca la carta.
  const reduceMotion = useReducedMotion();
  const touchingRef = useRef(false);
  const [gyroAllowed, setGyroAllowed] = useState(false);

  const askGyroPermission = () => {
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceOrientationEvent;
    if (gyroAllowed || !DOE?.requestPermission) return;
    DOE.requestPermission()
      .then(res => setGyroAllowed(res === 'granted'))
      .catch(() => undefined);
  };

  useEffect(() => {
    if (!isOpen || reduceMotion || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return;
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceOrientationEvent;
    // iOS: hasta que no haya permiso, no se escucha nada.
    if (DOE?.requestPermission && !gyroAllowed) return;

    const MAX_TILT = 9;
    const clamp = (v: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, v));
    let base: { beta: number; gamma: number } | null = null;
    let frame = 0;
    let pending: { rx: number; ry: number } | null = null;
    let last = { rx: 0, ry: 0 };

    const onOrient = (e: DeviceOrientationEvent) => {
      if (touchingRef.current || e.beta == null || e.gamma == null) return;
      if (!base) base = { beta: e.beta, gamma: e.gamma };
      pending = { rx: clamp((base.beta - e.beta) * 0.5), ry: clamp((e.gamma - base.gamma) * 0.5) };
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          // Solo se vuelve a pintar si la carta se movió de verdad (ahorra
          // batería en celulares de gama baja).
          if (pending && !touchingRef.current && (Math.abs(pending.rx - last.rx) > 0.25 || Math.abs(pending.ry - last.ry) > 0.25)) {
            last = pending;
            setTilt(pending);
          }
        });
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isOpen, gyroAllowed, reduceMotion]);

  useEffect(() => {
    if (isOpen) {
      sound.playModalOpen();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!pass) return;

    // Generate QR code data URL
    //
    // IMPORTANTE: el QR debe contener SOLO el código (pass.code), tal cual
    // está guardado en la base de datos (qr_payload / invitation_code /
    // courtesy_code, según el caso). Antes se envolvía en un JSON con
    // campos extra (org, id, holder, tier, sig) — pero check_in_code
    // compara el texto escaneado TAL CUAL contra esas columnas, así que un
    // JSON envuelto nunca iba a coincidir con el código plano guardado.
    // Resultado: "código no encontrado" siempre, incluso con un pase válido
    // recién generado. El QR debe ser negro sobre fondo BLANCO (estándar) y
    // con suficiente margen (zona tranquila) para que cualquier cámara lo
    // reconozca sin problema.
    const qrPayload = pass.code;

    QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 3,
      color: {
        dark: '#0a0a0a',
        light: '#ffffff',
      },
    })
      .then(url => setQrDataUrl(url))
      .catch(err => console.error('QR generation error:', err));
  }, [pass]);

  if (!isOpen || !pass) return null;

  const handleCopyPassCode = () => {
    sound.playCopySuccess();
    navigator.clipboard.writeText(`PASE 403: ${pass.code} - Titular: ${pass.holderName} (${pass.tierName})`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Comparte que ya tiene acceso — NUNCA el código real del pase (eso
  // podría dejar que alguien más lo use). Usa la función nativa del
  // navegador (funciona con WhatsApp, Instagram, lo que tenga instalado),
  // y si el navegador no la soporta (típico en escritorio), cae a un
  // link directo de WhatsApp como respaldo.
  const handleShareBragging = async () => {
    sound.playClick();
    const shareText = `Ya tengo mi acceso a 403 🖤👑 — no todos entran.`;
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({ text: shareText, url: shareUrl });
      } catch {
        // El usuario cerró el panel nativo de compartir sin elegir nada
        // — no es un error real, no hace falta avisar nada.
      }
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`, '_blank');
    }
  };

  const handleClose = () => {
    sound.playModalClose();
    onClose();
  };

  // Historia 1080×1920 para Instagram — SIN QR ni código: se puede
  // publicar sin que nadie pueda usar la entrada. En celular abre el panel
  // de compartir (directo a Instagram); en computadora se descarga.
  const handleStory = async () => {
    sound.playClick();
    setIsGeneratingStory(true);
    try {
      const blob = await renderPassStory({
        city: pass.city,
        tierName: pass.tierName,
        dateIso: pass.dateIso,
        firstName: pass.holderName.trim().split(/\s+/)[0],
      });
      if (!blob) return;
      const file = new File([blob], `403-${pass.city}-historia.png`, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file], text: 'NO TODOS ENTRAN. #Código403' });
          return;
        } catch {
          // canceló el panel de compartir: se descarga igual abajo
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
    } catch (err) {
      console.error('Error generando la historia:', err);
    } finally {
      setIsGeneratingStory(false);
    }
  };

  const handleDownloadPng = async () => {
    sound.playClick();
    setIsGeneratingPng(true);

    try {
      // Carga una imagen y espera a que esté lista antes de dibujarla en el
      // canvas (necesario para el fondo de pergamino, el logo y el QR).
      const loadImage = (src: string): Promise<HTMLImageElement> =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      const [background, logo, qrImage] = await Promise.all([
        loadImage('/pase-fondo-pergamino.jpg'),
        loadImage('/logo-403.png'),
        loadImage(qrDataUrl),
      ]);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // El canvas final tiene el mismo tamaño y proporción que tu imagen de
      // fondo (pergamino + sello de cera), a resolución x2 para que se vea
      // nítida al compartir.
      const width = background.width;
      const height = background.height;
      canvas.width = width * 2;
      canvas.height = height * 2;
      ctx.scale(2, 2);

      // 1) Fondo: tu imagen tal cual (pergamino + sello de cera + marco rojo)
      ctx.drawImage(background, 0, 0, width, height);

      // 2) Logo 403 — centrado, debajo del sello de cera (bajado un poco
      // para que no se vea montado sobre el sello).
      const logoWidth = width * 0.26;
      const logoHeight = logoWidth * (logo.height / logo.width);
      const logoX = (width - logoWidth) / 2;
      const logoY = height * 0.335;
      ctx.drawImage(logo, logoX, logoY, logoWidth, logoHeight);

      // 3) QR — centrado, debajo del logo
      const qrSize = width * 0.36;
      const qrX = (width - qrSize) / 2;
      const qrY = logoY + logoHeight + height * 0.05;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
      ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize);

      // 4) Detalles: nombre del titular (para verificar identidad en la
      // puerta), ciudad, localidad y fecha, debajo del QR.
      const formattedDate = new Date(pass.dateIso)
        .toLocaleDateString('es-EC', { day: '2-digit', month: 'long', year: 'numeric' })
        .toUpperCase();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#2a0a0f';
      ctx.font = 'bold 24px serif';
      ctx.fillText(pass.holderName.toUpperCase(), width / 2, qrY + qrSize + 40);

      ctx.fillStyle = '#3a0d13';
      ctx.font = 'bold 19px serif';
      ctx.fillText(pass.city.toUpperCase(), width / 2, qrY + qrSize + 68);

      ctx.fillStyle = '#7f1d2e';
      ctx.font = 'bold 14px serif';
      ctx.fillText(pass.tierName.toUpperCase(), width / 2, qrY + qrSize + 90);

      ctx.fillStyle = '#5a2028';
      ctx.font = '12px sans-serif';
      ctx.fillText(formattedDate, width / 2, qrY + qrSize + 110);

      // Download file
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Pase-Oficial-403-${pass.code}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error generating pass image:', err);
    } finally {
      setIsGeneratingPng(false);
    }
  };

  const calendarData = {
    title: `403 // RITUAL CLANDESTINO — ${pass.tierName}`,
    description: `Tu credencial oficial 403: ${pass.code}\nTitular: ${pass.holderName}\nDress Code: Total Black & Platinum.\nUbicación secreta revelada a los miembros confirmados.`,
    location: pass.venueName || 'Lugar Secreto',
    startDateIso: pass.dateIso,
    durationHours: 8,
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          className="relative w-full max-w-lg bg-gradient-to-b from-[#180307] via-[#0a0103] to-black border border-slate-700/80 rounded-2xl shadow-[0_0_60px_rgba(160,141,111,0.3)] max-h-[90vh] flex flex-col overflow-hidden"
        >
          {/* Close button — fijo, siempre visible aunque el contenido haga scroll */}
          <button
            onClick={handleClose}
            onMouseEnter={() => sound.playHover()}
            className="absolute top-4 right-4 z-20 p-2 rounded-full text-slate-300 hover:text-white bg-black/60 border border-slate-700/70 hover:border-slate-500 backdrop-blur-sm shadow-[0_0_10px_rgba(0,0,0,0.5)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="overflow-y-auto p-6 sm:p-8">
          {/* Header Title */}
          <div className="text-center mb-6">
            <span className="text-[10px] font-marcellus tracking-[0.3em] text-red-400 uppercase font-semibold block mb-1">
              // PASE DIGITAL OFICIAL
            </span>
            <h2 className="font-marcellus text-2xl font-bold text-slate-100">
              Credencial Ritual 403
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Descarga tu pase en alta resolución o sincroniza tu calendario
            </p>
          </div>

          {/* Pass Card Preview with Holographic Titanium Edge */}
          <div className="relative mb-6">
            {/* Sello de cera oficial 403 — sobresale del borde superior de
                la credencial, como un sello de lacre real sobre un
                pergamino. El emblema grabado adentro es el ícono de la
                ciudad (o la corona, por defecto). */}
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
              <div
                className="relative w-16 h-16 flex items-center justify-center"
                style={{
                  borderRadius: '46% 54% 41% 59% / 57% 44% 56% 43%',
                  background:
                    'radial-gradient(circle at 35% 30%, #5c2624 0%, #3f1615 38%, #2a0e0d 70%, #180908 100%)',
                  boxShadow:
                    'inset -3px -4px 8px rgba(0,0,0,0.55), inset 3px 3px 6px rgba(255,120,120,0.25), 0 4px 10px rgba(0,0,0,0.6)',
                }}
              >
                {/* "Goterones" de cera alrededor del borde */}
                <span className="absolute -bottom-1 left-2 w-3 h-3 rounded-full bg-[#3f1615] shadow-[inset_-1px_-1px_3px_rgba(0,0,0,0.5)]" />
                <span className="absolute -bottom-1.5 right-3 w-2.5 h-2.5 rounded-full bg-[#2a0e0d] shadow-[inset_-1px_-1px_2px_rgba(0,0,0,0.5)]" />
                <span className="absolute -right-1 top-3 w-2 h-2 rounded-full bg-[#3f1615]" />

                {/* Emblema grabado */}
                <div className="flex flex-col items-center justify-center text-amber-100/90">
                  {pass.icon && EVENT_ICON_COMPONENTS[pass.icon] ? (
                    React.createElement(EVENT_ICON_COMPONENTS[pass.icon], {
                      className: 'w-6 h-6 opacity-90 drop-shadow-[0_1px_0_rgba(0,0,0,0.6)]',
                    })
                  ) : (
                    <span className="font-marcellus text-lg font-black drop-shadow-[0_1px_0_rgba(0,0,0,0.6)]">
                      403
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div
              ref={cardRef}
              onMouseMove={e => updateTiltFromPoint(e.clientX, e.clientY)}
              onMouseLeave={resetTilt}
              onTouchStart={() => {
                touchingRef.current = true;
                askGyroPermission();
              }}
              onTouchMove={e => {
                const t = e.touches[0];
                if (t) updateTiltFromPoint(t.clientX, t.clientY);
              }}
              onTouchEnd={resetTilt}
              className="holographic-card p-5 pt-8 rounded-2xl bg-gradient-to-b from-[#1c0408] via-[#0c0204] to-black border border-slate-600/80 shadow-[0_0_30px_rgba(232,207,143,0.12)] relative overflow-hidden"
              style={{
                transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transformStyle: 'preserve-3d',
                transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 0.4s ease-out' : 'transform 0.05s linear',
              }}
            >
            {showIntro && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black">
                <MaskReassemble
                  className="w-40 sm:w-48"
                  duration={1.1}
                  onDone={() => setTimeout(() => setShowIntro(false), 250)}
                />
              </div>
            )}

            {/* Textura de fondo tipo papel de seguridad (guilloché) — el
                patrón fino que llevan billetes y credenciales premium para
                que no se vea "plano". Muy sutil, casi imperceptible. */}
            <div
              className="absolute inset-0 pointer-events-none opacity-[0.06]"
              style={{
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cg fill='none' stroke='%23e2e8f0' stroke-width='0.6'%3E%3Ccircle cx='0' cy='0' r='40'/%3E%3Ccircle cx='0' cy='0' r='60'/%3E%3Ccircle cx='0' cy='0' r='80'/%3E%3Ccircle cx='120' cy='120' r='40'/%3E%3Ccircle cx='120' cy='120' r='60'/%3E%3Ccircle cx='120' cy='120' r='80'/%3E%3C/g%3E%3C/svg%3E\")",
                backgroundSize: '120px 120px',
              }}
            />

            {/* Lámina holográfica: una franja de brillo que se desplaza con
                la inclinación de la carta, como el reflejo metálico real de
                una tarjeta de crédito o una credencial oficial bajo la luz. */}
            <div
              className="absolute inset-0 pointer-events-none mix-blend-screen"
              style={{
                background: `linear-gradient(${105 + tilt.ry * 2}deg, transparent 30%, rgba(232,207,143,${0.05 + Math.abs(tilt.rx + tilt.ry) / 220}) 45%, rgba(160,141,111,${0.08 + Math.abs(tilt.rx) / 180}) 50%, rgba(232,207,143,${0.05 + Math.abs(tilt.rx + tilt.ry) / 220}) 55%, transparent 70%)`,
                transition: tilt.rx === 0 && tilt.ry === 0 ? 'background 0.4s ease-out' : 'none',
              }}
            />

            {/* Lámina dorada: reflejo en los colores de la marca (oro, vinotinto,
                crema) que gira con la inclinación — se nota más cuanto más se
                inclina la carta. */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `conic-gradient(from ${200 + tilt.ry * 8 + tilt.rx * 4}deg at ${50 + tilt.ry * 3}% ${50 - tilt.rx * 3}%, rgba(232,207,143,0) 0deg, rgba(232,207,143,0.22) 60deg, rgba(114,47,55,0.18) 120deg, rgba(252,248,240,0.16) 200deg, rgba(232,207,143,0.2) 280deg, rgba(232,207,143,0) 360deg)`,
                mixBlendMode: 'color-dodge',
                opacity: Math.min(0.85, 0.12 + (Math.abs(tilt.rx) + Math.abs(tilt.ry)) / 14),
                transition: tilt.rx === 0 && tilt.ry === 0 ? 'opacity 0.4s ease-out' : 'none',
              }}
            />

            {/* Top Accent */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4 relative">
              <div className="flex items-center gap-2">
                {pass.icon && EVENT_ICON_COMPONENTS[pass.icon] && (
                  <span className="text-amber-300">
                    {React.createElement(EVENT_ICON_COMPONENTS[pass.icon], { className: 'w-4 h-4' })}
                  </span>
                )}
                <span className="font-marcellus text-xl font-black text-slate-100">403</span>
                <span className="text-[9px] font-mono-code text-slate-400 uppercase tracking-widest">
                  • {pass.city}
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded bg-red-950 border border-red-800 text-slate-200 text-[10px] font-marcellus font-bold uppercase">
                {pass.tierName}
              </span>
            </div>

            {/* Holder & Code */}
            <div className="grid grid-cols-2 gap-3 text-xs mb-4 relative">
              <div>
                <span className="text-[9px] font-mono-code text-slate-400 block uppercase">TITULAR</span>
                <span className="font-marcellus text-sm font-bold text-slate-100">{pass.holderName}</span>
              </div>
              <div className="text-right">
                <span className="text-[9px] font-mono-code text-slate-400 block uppercase">CREDENCIAL</span>
                <span className="font-mono-code text-xs font-bold text-slate-200">{pass.code}</span>
              </div>
              {pass.companionName && (
                <div className="col-span-2 pt-1 border-t border-slate-900">
                  <span className="text-[9px] font-mono-code text-slate-400 block uppercase">ACOMPAÑANTE</span>
                  <span className="text-slate-300 font-semibold">{pass.companionName}</span>
                </div>
              )}
            </div>

            {/* Scannable QR Code with Holographic Scan Beam */}
            <div className="relative flex flex-col items-center justify-center p-4 rounded-xl bg-black/80 border border-slate-800 my-2 overflow-hidden">
              <div className="scanner-beam" />
              {qrDataUrl ? (
                // El QR "se revela" como una foto al abrir el pase. Siempre queda
                // completo y escaneable: la animación dura poco más de un segundo.
                <motion.img
                  key={showIntro ? 'qr-hidden' : 'qr-shown'}
                  src={qrDataUrl}
                  alt="QR Pase 403"
                  className="w-44 h-44 rounded-lg p-1 bg-[#090204] border border-slate-700/80 relative z-10"
                  initial={reduceMotion ? false : { opacity: 0.15, filter: 'blur(10px) brightness(1.8)' }}
                  animate={{ opacity: 1, filter: 'blur(0px) brightness(1)' }}
                  transition={{ duration: 1.2, ease: 'easeOut', delay: 0.15 }}
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center bg-black">
                  <div className="w-6 h-6 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              <span className="text-[10px] font-mono-code text-[#e8cf8f] font-bold mt-2.5 flex items-center gap-1.5 relative z-10">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>CRIPTOGRAMA VÁLIDO • PROTOCOLO 403</span>
              </span>
            </div>

            <div className="text-center mt-3 relative">
              <span className="block font-marcellus text-[11px] tracking-[0.45em] text-[#d4af37] mb-1">NO TODOS ENTRAN</span>
              <span className="text-[10px] font-code text-slate-500">
                Pase ID: {pass.id} • Prohibida su duplicación
              </span>
            </div>

            {/* Sello holográfico de autenticidad — esquina inferior, como el
                holograma de seguridad en una credencial física real. */}
            <div
              className="absolute bottom-3 right-3 w-9 h-9 rounded-full border border-slate-500/50 flex items-center justify-center text-[7px] font-mono-code text-slate-300/70 pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 45deg, rgba(232,207,143,0.15), rgba(160,141,111,0.2), rgba(232,207,143,0.15), rgba(148,163,184,0.15), rgba(232,207,143,0.15))',
              }}
            >
              403
            </div>
            </div>
          </div>

          {/* Action Buttons Grid */}
          <div className="space-y-3">
            {/* Primary Action: Download High-Res PNG */}
            <button
              onClick={handleDownloadPng}
              disabled={isGeneratingPng || !qrDataUrl}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-red-950 via-[#26050c] to-black hover:from-red-900 hover:to-[#350711] border border-slate-600 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-bold tracking-widest uppercase flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_0_20px_rgba(232,207,143,0.1)]"
            >
              {isGeneratingPng ? (
                <>
                  <div className="w-4 h-4 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
                  <span>GENERANDO IMAGEN HD...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-slate-200" />
                  <span>DESCARGAR PASE DIGITAL (PNG HD)</span>
                </>
              )}
            </button>

            {/* Historia para Instagram (sin QR) */}
            <button
              onClick={handleStory}
              disabled={isGeneratingStory}
              className="w-full py-3 px-4 rounded-xl border border-[#d4af37]/50 hover:border-[#d4af37] bg-black/60 text-[#e8cf8f] font-marcellus text-xs font-bold tracking-widest uppercase flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              {isGeneratingStory ? (
                <>
                  <div className="w-4 h-4 border-2 border-[#e8cf8f] border-t-transparent rounded-full animate-spin" />
                  <span>Creando tu historia...</span>
                </>
              ) : (
                <>
                  <Instagram className="w-4 h-4" />
                  <span>Historia para Instagram (sin QR)</span>
                </>
              )}
            </button>

            {/* Secondary Actions Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Compartir que ya tengo acceso (nunca el código real) */}
              <button
                onClick={handleShareBragging}
                className="py-2.5 px-3 rounded-lg bg-black/60 border border-slate-800 hover:border-red-500/60 text-slate-300 hover:text-white font-marcellus text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-red-400" />
                <span>Compartir</span>
              </button>

              {/* Copy Code */}
              <button
                onClick={handleCopyPassCode}
                className="py-2.5 px-3 rounded-lg bg-black/60 border border-slate-800 hover:border-slate-500 text-slate-300 hover:text-white font-marcellus text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-400" />
                    <span>¡Copiado!</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 text-red-400" />
                    <span>Copiar Datos</span>
                  </>
                )}
              </button>

              {/* Google Calendar */}
              <a
                href={generateGoogleCalendarUrl(calendarData)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => sound.playClick()}
                className="py-2.5 px-3 rounded-lg bg-black/60 border border-slate-800 hover:border-slate-500 text-slate-300 hover:text-white font-marcellus text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-red-400" />
                <span>Calendar</span>
              </a>
            </div>

            {/* Apple / Outlook iCal Download */}
            <button
              onClick={() => {
                sound.playClick();
                downloadIcsFile(calendarData, `Evento-403-${pass.code}.ics`);
              }}
              className="w-full py-2 text-center text-[10px] font-mono-code text-slate-400 hover:text-slate-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>📅 Descargar archivo de calendario (.ICS para Apple / Outlook)</span>
            </button>
          </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
