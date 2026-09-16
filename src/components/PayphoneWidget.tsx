import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    PPaymentButtonBox?: new (config: Record<string, unknown>) => { render: (elementId: string) => void };
  }
}

const SCRIPT_URL = 'https://cdn.payphonetodoesposible.com/box/v2.0/payphone-payment-box.js';
const CSS_URL = 'https://cdn.payphonetodoesposible.com/box/v2.0/payphone-payment-box.css';

let scriptLoadPromise: Promise<void> | null = null;

// Carga el script/CSS de Payphone una sola vez, sin importar cuántas
// veces se monte este componente (varias compras en la misma sesión).
function loadPayphoneScript(): Promise<void> {
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${CSS_URL}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS_URL;
      document.head.appendChild(link);
    }

    if (window.PPaymentButtonBox) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.type = 'module';
    script.src = SCRIPT_URL;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar el widget de pago de Payphone.'));
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

interface PayphoneWidgetProps {
  token: string;
  storeId: string;
  clientTransactionId: string;
  /** Monto TOTAL en dólares (con decimales) — el componente lo convierte
   * a centavos, que es lo que exige la API de Payphone. */
  amountUsd: number;
  reference: string;
  buyerEmail: string;
  buyerPhone?: string;
}

// Monta el formulario de tarjeta real de Payphone, embebido en la
// página (no redirige a otro sitio para pagar — solo al terminar,
// para la confirmación).
export const PayphoneWidget: React.FC<PayphoneWidgetProps> = ({
  token,
  storeId,
  clientTransactionId,
  amountUsd,
  reference,
  buyerEmail,
  buyerPhone,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const mountedIdRef = useRef<string>('');

  useEffect(() => {
    let cancelled = false;

    loadPayphoneScript()
      .then(() => {
        if (cancelled || !window.PPaymentButtonBox) return;
        // Evita volver a montar el mismo botón 2 veces (ej. si el efecto
        // corre de nuevo en desarrollo) — cada clientTransactionId solo
        // se monta una vez.
        if (mountedIdRef.current === clientTransactionId) return;
        mountedIdRef.current = clientTransactionId;

        const amountCents = Math.round(amountUsd * 100);

        // Payphone no permite reusar el mismo clientTransactionId dos
        // veces, ni siquiera si el primer intento falló o se abandonó —
        // así que cada intento real necesita uno distinto. Le agregamos
        // un sufijo corto al azar, manteniendo los primeros 36
        // caracteres como el ID real de la compra pendiente (así, al
        // confirmar, sabemos a qué compra corresponde este intento).
        const attemptId = `${clientTransactionId}-${Math.random().toString(36).slice(2, 8)}`;

        new window.PPaymentButtonBox({
          token,
          storeId,
          clientTransactionId: attemptId,
          amount: amountCents,
          amountWithoutTax: amountCents,
          currency: 'USD',
          reference: reference.slice(0, 100),
          lang: 'es',
          defaultMethod: 'card',
          email: buyerEmail,
          phoneNumber: buyerPhone,
          // Color de marca de 403 (vino) — es la única personalización
          // visual que confirma la documentación oficial de Payphone. El
          // recuadro emergente en sí (para ingresar la tarjeta) lo
          // controla Payphone por seguridad, no se puede quitar.
          backgroundColor: '#722F37',
        }).render('pp-button-container');

        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientTransactionId]);

  return (
    <div>
      {status === 'loading' && (
        <div className="flex flex-col items-center gap-3 py-8">
          <div className="w-8 h-8 border-2 border-red-500/30 border-t-red-400 rounded-full animate-spin" />
          <p className="text-[11px] text-slate-400 font-mono-code text-center">
            Abriendo la Cámara de Pago Protegida de Payphone...
          </p>
        </div>
      )}
      {status === 'error' && (
        <p className="text-xs text-red-400 font-mono-code text-center py-6">
          No se pudo cargar el formulario de pago. Revisa tu conexión e intenta de nuevo.
        </p>
      )}
      <div ref={containerRef} id="pp-button-container" />
    </div>
  );
};
