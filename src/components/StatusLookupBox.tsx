import React, { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { sound } from '../utils/soundEngine';

// "¿Ya me aprobaron?" sin iniciar sesión. Por privacidad la respuesta
// llega SOLO al correo de la solicitud (Edge Function status-lookup); en
// pantalla siempre se muestra el mismo mensaje.

export const StatusLookupBox: React.FC<{ defaultOpen?: boolean }> = ({ defaultOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    sound.playClick();
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase.functions.invoke('status-lookup', {
      body: { email: email.trim() },
    });
    setBusy(false);
    if (data?.ok) {
      setMsg({ ok: true, text: data.message });
      return;
    }
    let text = data?.error as string | undefined;
    if (!text) {
      try {
        text = (await (error as any)?.context?.json?.())?.error;
      } catch {
        /* sin cuerpo */
      }
    }
    setMsg({ ok: false, text: text || 'No se pudo consultar ahora. Intenta en unos minutos.' });
  };

  if (!open) {
    return (
      <button
        type="button"
        id="login-status-lookup-btn"
        onClick={() => {
          sound.playClick();
          setOpen(true);
        }}
        className="mt-3 text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-2 transition-colors cursor-pointer"
      >
        ¿Ya me aprobaron? Consulta tu estado
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 p-4 rounded-xl border border-slate-800 bg-black/50 text-left">
      <p className="flex items-center gap-2 font-marcellus text-xs text-slate-200 tracking-wider">
        <MailCheck className="w-3.5 h-3.5 text-gold" /> ¿Ya me aprobaron?
      </p>
      <p className="text-[11px] text-slate-500 mt-1 mb-3 leading-relaxed">
        Escribe el correo con el que pediste acceso. Te enviamos tu estado a ese correo.
      </p>
      <div className="flex gap-2">
        <input
          id="status-lookup-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value.replace(/\s/g, ''))}
          placeholder="tu@correo.com"
          className="flex-1 min-w-0 px-3 py-2.5 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-lg text-xs text-slate-100 placeholder-slate-600 outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 px-4 py-2.5 rounded-lg bg-[#1f0509] border border-red-900/80 hover:border-slate-300 text-slate-100 font-marcellus text-[11px] tracking-widest uppercase disabled:opacity-50"
        >
          {busy ? '...' : 'Consultar'}
        </button>
      </div>
      {msg && <p className={`mt-2 text-[11px] ${msg.ok ? 'text-gold-soft' : 'text-red-300'}`}>{msg.text}</p>}
    </form>
  );
};
