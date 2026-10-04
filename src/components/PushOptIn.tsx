import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Share, X } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { sound } from '../utils/soundEngine';

// Notificaciones al celular (Web Push): pago aprobado, plazo por vencer,
// niveles del mapa secreto y campañas de 403. Solo se guarda la
// suscripción del navegador (no es secreta); la clave privada para enviar
// vive en Supabase.

const HIDE_KEY = '403_push_optin_hidden';

type State = 'loading' | 'hidden' | 'ios-install' | 'off' | 'on' | 'denied' | 'working';

const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const b64ToBytes = (b64: string) => {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(s);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

const saveSubscription = async (sub: PushSubscription, eventId?: string) => {
  const j = sub.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: j.endpoint,
    p_p256dh: j.keys?.p256dh,
    p_auth: j.keys?.auth,
    p_event_id: eventId || null,
    p_user_agent: navigator.userAgent,
  });
  if (error) throw new Error(error.message);
};

const readHidden = () => {
  try {
    return localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
};

export const PushOptIn: React.FC<{ eventId?: string }> = ({ eventId }) => {
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!pushSupported()) {
        // iPhone: solo funciona con 403 agregado a la pantalla de inicio.
        if (!cancelled) setState(isIOS() && !isStandalone() && !readHidden() ? 'ios-install' : 'hidden');
        return;
      }
      if (Notification.permission === 'denied') {
        if (!cancelled) setState(readHidden() ? 'hidden' : 'denied');
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          // Se vuelve a guardar por si cambió de ciudad o el navegador la renovó.
          saveSubscription(sub, eventId).catch(() => {});
          if (!cancelled) setState('on');
          return;
        }
      } catch {
        /* sin service worker todavía */
      }
      if (!cancelled) setState(readHidden() ? 'hidden' : 'off');
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const hide = () => {
    try {
      localStorage.setItem(HIDE_KEY, '1');
    } catch {
      /* se volverá a mostrar, no pasa nada */
    }
    setState('hidden');
  };

  const enable = async () => {
    sound.playClick();
    setError('');
    setState('working');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-push`);
      const { publicKey } = await res.json();
      if (!publicKey) throw new Error('Las notificaciones todavía no están disponibles.');
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }));
      await saveSubscription(sub, eventId);
      setState('on');
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No se pudo activar. Intenta de nuevo.');
      setState('off');
    }
  };

  const disable = async () => {
    sound.playClick();
    setState('working');
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
    } catch {
      /* si falla, al menos se apaga en este celular */
    }
    setState('off');
  };

  if (state === 'loading' || state === 'hidden') return null;

  if (state === 'on') {
    return (
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-gold/25 bg-black/40 text-[11px] text-slate-400">
        <span className="flex items-center gap-2">
          <Bell className="w-3.5 h-3.5 text-gold" /> Notificaciones activas en este celular
        </span>
        <button onClick={disable} className="text-slate-500 hover:text-slate-200 underline underline-offset-2">
          Desactivar
        </button>
      </div>
    );
  }

  return (
    <div className="relative p-4 sm:p-5 rounded-2xl border border-gold/30 bg-gradient-to-r from-red-950 via-[#0a0606] to-black">
      <button
        onClick={hide}
        aria-label="Ocultar"
        className="absolute top-2.5 right-2.5 p-1.5 rounded-full text-slate-500 hover:text-slate-200"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      {state === 'ios-install' ? (
        <div className="pr-6">
          <p className="flex items-center gap-2 font-marcellus text-sm text-cream">
            <Bell className="w-4 h-4 text-gold" /> Recibe tus avisos en el iPhone
          </p>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Toca <Share className="inline w-3 h-3 -mt-0.5" /> <strong className="text-slate-200">Compartir</strong> →{' '}
            <strong className="text-slate-200">Agregar a pantalla de inicio</strong>. Abre 403 desde ese ícono, inicia
            sesión y activa las notificaciones aquí.
          </p>
        </div>
      ) : state === 'denied' ? (
        <div className="pr-6">
          <p className="flex items-center gap-2 font-marcellus text-sm text-cream">
            <BellOff className="w-4 h-4 text-slate-500" /> Notificaciones bloqueadas
          </p>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Las bloqueaste en este navegador. Para activarlas, permite las notificaciones de 403events.com en los ajustes
            del navegador y vuelve a esta pantalla.
          </p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pr-6">
          <div className="flex-1">
            <p className="flex items-center gap-2 font-marcellus text-sm text-cream">
              <Bell className="w-4 h-4 text-gold" /> Activa las notificaciones
            </p>
            <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
              Te avisamos al instante cuando se apruebe tu pago, cuando tu plazo esté por vencer y cuando se abra un nivel
              del mapa secreto.
            </p>
            {error && <p className="text-[11px] text-red-300 mt-1">{error}</p>}
          </div>
          <button
            onClick={enable}
            disabled={state === 'working'}
            className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-wine/30 hover:bg-wine/50 border border-gold/40 text-gold-soft text-xs font-marcellus tracking-widest uppercase transition-all disabled:opacity-50"
          >
            <Bell className="w-3.5 h-3.5" />
            {state === 'working' ? 'Activando…' : 'Activar'}
          </button>
        </div>
      )}
    </div>
  );
};
