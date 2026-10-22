import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../utils/supabaseClient';

// Acceso en vivo (el día del evento): la persona deja nombre, Instagram y
// número, acepta que es mayor de edad y manda la solicitud. El curador la ve
// al instante; si la acepta, su radicado aparece AQUÍ MISMO en la pantalla
// (la página revisa sola cada pocos segundos). Ya no se manda por WhatsApp.
// Página aparte y liviana (sin animaciones ni sonido) para que abra rápido
// con poca señal.


const BG = '#050203';
const WINE = '#722F37';
const GOLD = '#d8c7a3';
const CREAM = '#f6efe2';

interface OpenEvent {
  id: string;
  city: string;
  name: string;
}

const COUNTRIES: { code: string; label: string }[] = [
  { code: '593', label: '🇪🇨 +593' },
  { code: '57', label: '🇨🇴 +57' },
  { code: '55', label: '🇧🇷 +55' },
  { code: '51', label: '🇵🇪 +51' },
  { code: '1', label: '🇺🇸 +1' },
  { code: '52', label: '🇲🇽 +52' },
  { code: '58', label: '🇻🇪 +58' },
  { code: '56', label: '🇨🇱 +56' },
  { code: '54', label: '🇦🇷 +54' },
  { code: '34', label: '🇪🇸 +34' },
];

const ERRORS: Record<string, string> = {
  ENVIVO_CLOSED: 'El acceso en vivo de esta ciudad no está abierto en este momento.',
  ADULT_REQUIRED: 'Debes confirmar que eres mayor de edad.',
  INVALID_NAME: 'Escribe tu nombre completo.',
  INVALID_INSTAGRAM: 'Escribe tu usuario de Instagram (solo letras, números, punto y guion bajo).',
  INVALID_PHONE: 'Revisa tu número de celular.',
  BUSY: 'Hay muchas solicitudes en este momento. Intenta de nuevo en un minuto.',
};

const errorText = (e: unknown): string => {
  const msg = (e as { message?: string })?.message || String(e || '');
  for (const k of Object.keys(ERRORS)) if (msg.includes(k)) return ERRORS[k];
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Sin conexión. Revisa tu señal e intenta de nuevo.';
  return 'No pudimos enviar tu solicitud. Intenta de nuevo.';
};

const STORAGE_KEY = '403-envivo-solicitud';

interface Sent {
  id: string;
  status: 'pending' | 'accepted' | 'rejected' | 'paid';
  existing: boolean;
  /** Código secreto de esta solicitud: solo con él se ve el radicado. */
  token?: string;
  radicado?: string | null;
}

export const EnvivoView: React.FC = () => {
  const [events, setEvents] = useState<OpenEvent[] | null>(null);
  const [eventId, setEventId] = useState('');
  const [name, setName] = useState('');
  const [ig, setIg] = useState('');
  const [country, setCountry] = useState('593');
  const [phone, setPhone] = useState('');
  const [adult, setAdult] = useState(false);
  const [trap, setTrap] = useState(''); // campo trampa para bots
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<Sent | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Sent) : null;
    } catch {
      return null;
    }
  });
  const startedAt = useRef(Date.now());

  // Mientras espera, se revisa sola cada 8 s: al aceptarla aparece el
  // radicado en pantalla.
  useEffect(() => {
    if (!sent?.token || sent.status === 'rejected' || sent.status === 'paid') return;
    let alive = true;
    const check = async () => {
      const { data, error: err } = await supabase.rpc('envivo_my_status', { p_id: sent.id, p_token: sent.token });
      if (!alive || err || !data) return;
      const d = data as { status: Sent['status']; radicado: string | null };
      if (d.status === sent.status && (d.radicado ?? null) === (sent.radicado ?? null)) return;
      const next: Sent = { ...sent, status: d.status, radicado: d.radicado };
      setSent(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* sin almacenamiento */
      }
    };
    check();
    const t = setInterval(check, 8000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [sent]);

  useEffect(() => {
    document.title = 'Acceso en vivo · 403';
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

  // Ciudades con el acceso en vivo abierto. Se revisa cada 15 s por si el
  // curador lo abre mientras la persona ya está en la página.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error: err } = await supabase.rpc('envivo_open_events');
      if (!alive || err) return;
      const list = (data as OpenEvent[]) ?? [];
      setEvents(list);
      setEventId(prev => (list.some(e => e.id === prev) ? prev : list.length === 1 ? list[0].id : ''));
    };
    load();
    const t = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const label = (e: OpenEvent) => {
    const dup = (events ?? []).filter(x => x.city === e.city).length > 1;
    return dup ? `${e.city} · ${e.name}` : e.city;
  };

  const nationalNumber = useMemo(() => phone.replace(/\D/g, '').replace(/^0+/, ''), [phone]);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setError('');
    if (trap) return; // un bot llenó el campo oculto
    if (Date.now() - startedAt.current < 2500) {
      setError('Un momento… intenta de nuevo.');
      return;
    }
    if (!eventId) return setError('Elige la ciudad.');
    if (name.trim().length < 3) return setError(ERRORS.INVALID_NAME);
    if (!ig.trim()) return setError(ERRORS.INVALID_INSTAGRAM);
    if (nationalNumber.length < 6) return setError(ERRORS.INVALID_PHONE);
    if (!adult) return setError(ERRORS.ADULT_REQUIRED);

    setBusy(true);
    const { data, error: err } = await supabase.rpc('envivo_submit', {
      p_event_id: eventId,
      p_name: name.trim(),
      p_instagram: ig.trim(),
      p_phone: `${country}${nationalNumber}`,
      p_adult: adult,
    });
    setBusy(false);
    if (err || !data) return setError(errorText(err));

    const res = data as { id: string; status: Sent['status']; existing: boolean; token?: string };
    const next: Sent = { id: res.id, status: res.status, existing: res.existing, token: res.token, radicado: null };
    setSent(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* sin almacenamiento: no pasa nada */
    }
  };

  const startOver = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignorar */
    }
    setSent(null);
  };

  const input =
    'w-full rounded-lg bg-black/60 border px-4 py-3.5 text-[15px] outline-none transition-colors placeholder:text-[#f6efe2]/30';
  const inputStyle: React.CSSProperties = { borderColor: `${GOLD}33`, color: CREAM };

  return (
    <div
      className="envivo-root min-h-screen flex flex-col items-center px-5 py-10"
      style={{
        background: `radial-gradient(120% 70% at 50% -10%, ${WINE}55 0%, ${BG} 60%)`,
        color: CREAM,
        fontFamily: "'Poppins', system-ui, sans-serif",
      }}
    >
      {/* Esta página no carga el cursor decorativo del resto de la web, así que
          se devuelve el cursor normal del sistema (si no, en computadora no se
          ve dónde se hace clic). */}
      <style>{`
        .envivo-root, .envivo-root * { cursor: auto !important; }
        .envivo-root button, .envivo-root a, .envivo-root label, .envivo-root select,
        .envivo-root input[type='checkbox'], .envivo-root input[type='submit'] { cursor: pointer !important; }
        .envivo-root input:not([type='checkbox']), .envivo-root textarea { cursor: text !important; }
        .envivo-root button:disabled { cursor: not-allowed !important; }
      `}</style>
      <img src="/logo-403.png" alt="403" className="h-10 w-auto mb-8 opacity-95" />

      <div className="w-full max-w-md">
        <h1
          className="text-center text-3xl tracking-[0.12em] uppercase"
          style={{ fontFamily: "'Cinzel', serif", color: GOLD }}
        >
          Acceso en vivo
        </h1>
        <p className="text-center text-[11px] tracking-[0.4em] uppercase mt-3" style={{ color: `${CREAM}99` }}>
          No todos entran
        </p>

        {/* ------------------------------------------------------------ */}
        {sent ? (
          <div className="mt-10 rounded-2xl border p-6 text-center" style={{ borderColor: `${GOLD}33`, background: '#0b0406' }}>
            {sent.status === 'pending' && (
              <>
                <p className="text-lg" style={{ color: GOLD }}>
                  {sent.existing ? 'Tu solicitud ya está en revisión' : 'Solicitud enviada'}
                </p>
                {sent.token ? (
                  <>
                    <p className="text-sm mt-3 leading-relaxed" style={{ color: `${CREAM}b3` }}>
                      <strong style={{ color: CREAM }}>No cierres esta página.</strong> Si te aceptan, aquí mismo aparecerá tu{' '}
                      <strong style={{ color: CREAM }}>radicado</strong>: sin ese número no puedes comprar tu entrada.
                    </p>
                    <p className="text-[11px] mt-5 tracking-[0.3em] uppercase animate-pulse" style={{ color: `${GOLD}aa` }}>
                      Esperando respuesta…
                    </p>
                  </>
                ) : (
                  <p className="text-sm mt-3 leading-relaxed" style={{ color: `${CREAM}b3` }}>
                    Ya habías enviado tu solicitud desde otro celular o navegador. Tu radicado aparece solo en la pantalla
                    donde la enviaste: ábrela ahí.
                  </p>
                )}
              </>
            )}
            {sent.status === 'accepted' && (
              <>
                <p className="text-lg" style={{ color: GOLD }}>Fuiste aceptado</p>
                {sent.radicado ? (
                  <>
                    <p className="text-[11px] mt-5 tracking-[0.35em] uppercase" style={{ color: `${CREAM}99` }}>
                      Tu radicado
                    </p>
                    <p
                      className="mt-2 text-5xl tracking-[0.25em]"
                      style={{ fontFamily: "'Cinzel', serif", color: CREAM }}
                    >
                      {sent.radicado}
                    </p>
                    <p className="text-sm mt-5 leading-relaxed" style={{ color: `${CREAM}b3` }}>
                      Toma captura de esta pantalla. Acércate a caja, muestra tu radicado y compra tu entrada en efectivo.
                      No se lo compartas a nadie.
                    </p>
                  </>
                ) : (
                  <p className="text-sm mt-3 leading-relaxed" style={{ color: `${CREAM}b3` }}>
                    Tu radicado aparece solo en la pantalla donde enviaste la solicitud. Ábrela desde ese celular.
                  </p>
                )}
              </>
            )}
            {sent.status === 'paid' && (
              <>
                <p className="text-lg" style={{ color: GOLD }}>Tu entrada ya está pagada</p>
                <p className="text-sm mt-3" style={{ color: `${CREAM}b3` }}>Disfruta la noche. Código 403.</p>
              </>
            )}
            {sent.status === 'rejected' && (
              <>
                <p className="text-lg" style={{ color: GOLD }}>Tu solicitud ya fue revisada</p>
                <p className="text-sm mt-3" style={{ color: `${CREAM}b3` }}>Gracias por querer ser parte.</p>
              </>
            )}
            <button
              type="button"
              onClick={startOver}
              className="mt-6 text-[11px] tracking-[0.3em] uppercase underline underline-offset-4"
              style={{ color: `${CREAM}80` }}
            >
              Enviar otra solicitud
            </button>
          </div>
        ) : events === null ? (
          <p className="text-center text-sm mt-10" style={{ color: `${CREAM}80` }}>Cargando…</p>
        ) : events.length === 0 ? (
          <div className="mt-10 rounded-2xl border p-6 text-center" style={{ borderColor: `${GOLD}33`, background: '#0b0406' }}>
            <p className="text-lg" style={{ color: GOLD }}>Aún no está abierto</p>
            <p className="text-sm mt-3 leading-relaxed" style={{ color: `${CREAM}b3` }}>
              El acceso en vivo se abre el día del evento. Vuelve a esta página esa noche.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-10 space-y-4" noValidate>
            {events.length > 1 && (
              <div>
                <label className="block text-[11px] tracking-[0.25em] uppercase mb-2" style={{ color: `${CREAM}99` }}>
                  Ciudad
                </label>
                <div className="flex flex-wrap gap-2">
                  {events.map(e => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setEventId(e.id)}
                      className="rounded-full border px-4 py-2 text-sm"
                      style={{
                        borderColor: eventId === e.id ? GOLD : `${GOLD}33`,
                        background: eventId === e.id ? `${WINE}` : 'transparent',
                        color: CREAM,
                      }}
                    >
                      {label(e)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] tracking-[0.25em] uppercase mb-2" style={{ color: `${CREAM}99` }}>
                Nombre completo
              </label>
              <input
                className={input}
                style={inputStyle}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Como aparece en tu cédula"
                autoComplete="name"
                maxLength={80}
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.25em] uppercase mb-2" style={{ color: `${CREAM}99` }}>
                Usuario de Instagram
              </label>
              <input
                className={input}
                style={inputStyle}
                value={ig}
                onChange={e => setIg(e.target.value)}
                placeholder="@tuusuario"
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={60}
              />
            </div>

            <div>
              <label className="block text-[11px] tracking-[0.25em] uppercase mb-2" style={{ color: `${CREAM}99` }}>
                Tu celular
              </label>
              <div className="flex gap-2">
                <select
                  className="rounded-lg bg-black/60 border px-3 py-3.5 text-[15px] outline-none"
                  style={inputStyle}
                  value={country}
                  onChange={e => setCountry(e.target.value)}
                  aria-label="Código de país"
                >
                  {COUNTRIES.map(c => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  className={input}
                  style={inputStyle}
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="099 123 4567"
                  inputMode="tel"
                  autoComplete="tel-national"
                  maxLength={20}
                />
              </div>
            </div>

            {/* Campo trampa: las personas no lo ven, los bots sí lo llenan. */}
            <input
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={trap}
              onChange={e => setTrap(e.target.value)}
              style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
              name="website"
            />

            <label className="flex items-start gap-3 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={adult}
                onChange={e => setAdult(e.target.checked)}
                className="mt-1 h-5 w-5 shrink-0"
                style={{ accentColor: WINE }}
              />
              <span className="text-sm leading-snug" style={{ color: `${CREAM}cc` }}>
                Acepto que soy <strong style={{ color: CREAM }}>mayor de edad (18+)</strong> y que usen mis datos para
                revisar mi solicitud.{' '}
                <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: GOLD }}>
                  Privacidad
                </a>
              </span>
            </label>

            {error && (
              <p className="text-sm rounded-lg border px-4 py-3" style={{ borderColor: `${WINE}`, background: '#1c0a0c', color: '#f2c9ce' }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg py-4 text-sm font-semibold tracking-[0.3em] uppercase disabled:opacity-60"
              style={{ background: WINE, color: CREAM, border: `1px solid ${GOLD}55` }}
            >
              {busy ? 'Enviando…' : 'Enviar solicitud'}
            </button>
            <p className="text-center text-[11px] leading-relaxed pt-1" style={{ color: `${CREAM}66` }}>
              Después de enviar, deja esta página abierta: tu respuesta aparece aquí.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

export default EnvivoView;
