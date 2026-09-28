import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../utils/supabaseClient';

declare global {
  interface Window {
    dlocalGo?: {
      initialize: (apiKey: string, checkoutToken: string) => Promise<void>;
      fields: () => {
        create: (type: string, options: Record<string, unknown>) => DLocalField;
      };
      createCardToken: (
        field: DLocalField,
        options: { name: string }
      ) => Promise<{ token: string }>;
      onInstallmentsChange?: (cb: (installments: InstallmentOption[]) => void) => void;
    };
  }
}

interface DLocalField {
  mount: (el: HTMLElement) => void;
}

interface InstallmentOption {
  id: string;
  currency: string;
  installments: number;
  installment_amount: number;
  total_amount: number;
}

const SANDBOX = (import.meta.env.VITE_DLOCALGO_SANDBOX as string | undefined) !== 'false';
const SCRIPT_URL = SANDBOX
  ? 'https://checkout-sbx.dlocalgo.com/js/dlocalgo-smartfields-bundled.js'
  : 'https://checkout.dlocalgo.com/js/dlocalgo-smartfields-bundled.js';

const SMARTFIELDS_API_KEY = import.meta.env.VITE_DLOCALGO_SMARTFIELDS_KEY as string;

let scriptLoadPromise: Promise<void> | null = null;

function loadDlocalGoScript(): Promise<void> {
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    if (window.dlocalGo) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar el formulario de pago de dLocal Go.'));
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}

export type DocumentType = 'CI' | 'PASSPORT' | 'RUC' | 'OTRO';

interface DlocalGoWidgetProps {
  /** Compra pendiente a cobrar… */
  pendingPurchaseId?: string;
  /** …o mejora de entrada a cobrar (una de las dos). */
  upgradeId?: string;
  buyerEmail: string;
  buyerFirstName: string;
  buyerLastName: string;
  documentType: DocumentType;
  documentNumber: string;
  /** Se llama cuando el pago quedó aprobado — ya se marcó 'valid' en la BD. */
  onApproved: () => void;
  /** Se llama cuando el pago fue rechazado por dLocal Go. */
  onRejected: (reason: string) => void;
  /** Error técnico (red, config, etc.) — no necesariamente pago rechazado. */
  onError: (message: string) => void;
}

// Monta el campo de tarjeta embebido de dLocal Go (SmartFields /
// Transparent Checkout) y maneja todo el flujo: crear el pago en el
// servidor, inicializar el SDK, tokenizar la tarjeta al enviar, y
// confirmar el cobro — siempre verificando el resultado real contra
// dLocal Go desde nuestro servidor, nunca confiando en el navegador.
export const DlocalGoWidget: React.FC<DlocalGoWidgetProps> = ({
  pendingPurchaseId,
  upgradeId,
  buyerEmail,
  buyerFirstName,
  buyerLastName,
  documentType,
  documentNumber,
  onApproved,
  onRejected,
  onError,
}) => {
  const cardContainerRef = useRef<HTMLDivElement>(null);
  const cardFieldRef = useRef<DLocalField | null>(null);
  const initedForRef = useRef<string>('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [submitting, setSubmitting] = useState(false);
  const [installments, setInstallments] = useState<InstallmentOption[]>([]);
  const [installmentsId, setInstallmentsId] = useState<string>('');
  // Cada intento de cobro usa un pago nuevo en dLocal Go: si la tarjeta es
  // rechazada, se sube este contador y el formulario se vuelve a preparar
  // para probar con otra tarjeta sin salir de la compra.
  const [attempt, setAttempt] = useState(0);
  const targetId = upgradeId ?? pendingPurchaseId ?? '';
  const targetBody = upgradeId ? { upgradeId } : { pendingPurchaseId };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const initKey = `${targetId}:${attempt}`;
      if (initedForRef.current === initKey) return;
      setStatus('loading');
      setInstallments([]);
      setInstallmentsId('');

      if (!SMARTFIELDS_API_KEY) {
        setStatus('error');
        onError('Falta configurar la llave pública de SmartFields (VITE_DLOCALGO_SMARTFIELDS_KEY).');
        return;
      }

      try {
        await loadDlocalGoScript();

        const { data, error } = await supabase.functions.invoke('dlocalgo-create-payment', {
          body: targetBody,
        });

        if (cancelled) return;

        if (error || !data?.merchantCheckoutToken) {
          // El mensaje real del servidor viene en el cuerpo de la respuesta.
          const ctxBody = error
            ? await (error as { context?: Response }).context?.json?.().catch(() => null)
            : null;
          setStatus('error');
          onError(ctxBody?.error || (data as any)?.error || error?.message || 'No se pudo iniciar el pago.');
          return;
        }

        if (!window.dlocalGo) {
          setStatus('error');
          onError('No se pudo cargar el SDK de dLocal Go.');
          return;
        }

        await window.dlocalGo.initialize(SMARTFIELDS_API_KEY, data.merchantCheckoutToken);

        if (cancelled || !cardContainerRef.current) return;

        const fields = window.dlocalGo.fields();
        const cardField = fields.create('card', {
          style: {
            base: {
              fontSize: '15px',
              fontFamily: "'Poppins', sans-serif",
              color: '#fcf8f0',
              '::placeholder': { color: '#857763' },
            },
            invalid: { color: '#f87171' },
          },
        });
        cardContainerRef.current.innerHTML = '';
        cardField.mount(cardContainerRef.current);
        cardFieldRef.current = cardField;

        window.dlocalGo.onInstallmentsChange?.(opts => {
          setInstallments(opts && opts.length > 1 ? opts : []);
          setInstallmentsId('');
        });

        initedForRef.current = initKey;
        setStatus('ready');
      } catch (e) {
        if (!cancelled) {
          setStatus('error');
          onError((e as Error).message || 'No se pudo cargar el formulario de pago.');
        }
      }
    }

    init();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, attempt]);

  const handlePay = async () => {
    if (!window.dlocalGo || !cardFieldRef.current || submitting) return;
    setSubmitting(true);

    try {
      const cardholderName = `${buyerFirstName} ${buyerLastName}`.trim();
      const tokenResp = await window.dlocalGo.createCardToken(cardFieldRef.current, {
        name: cardholderName,
      });

      const { data, error } = await supabase.functions.invoke('dlocalgo-confirm', {
        body: {
          ...targetBody,
          cardToken: tokenResp.token,
          clientFirstName: buyerFirstName,
          clientLastName: buyerLastName,
          clientDocumentType: documentType,
          clientDocument: documentNumber,
          clientEmail: buyerEmail,
          installmentsId: installmentsId || undefined,
        },
      });

      if (error) {
        // 409 = el pago de este intento ya no sirve: preparar uno nuevo.
        const ctxBody = await (error as { context?: Response }).context?.json?.().catch(() => null);
        if (ctxBody?.needsNewPayment) {
          onRejected(ctxBody.error || 'El pago expiró.');
          setAttempt(a => a + 1);
        } else {
          onError(ctxBody?.error || error.message || 'No se pudo confirmar el pago.');
        }
        setSubmitting(false);
        return;
      }

      if (data?.redirectUrl) {
        // Requiere autenticación 3DS — dLocal Go nos devuelve a
        // /pago-confirmado con el mismo pendingPurchaseId, donde se
        // vuelve a consultar el estado real antes de dar nada por bueno.
        window.location.href = data.redirectUrl;
        return;
      }

      if (data?.approved) {
        onApproved();
      } else if (data?.pending) {
        onError(
          data?.reason && data.reason.length > 20
            ? data.reason
            : 'El pago quedó pendiente de confirmación. Si se aprueba, tu entrada se activará sola y te llegará el aviso.'
        );
      } else {
        onRejected(data?.reason || 'No se pudo procesar el pago con esa tarjeta.');
        setAttempt(a => a + 1);
      }
    } catch (e) {
      onError((e as Error).message || 'No se pudo procesar el pago con esa tarjeta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {status === 'loading' && (
        <div className="flex flex-col items-center gap-3 py-8">
          <div className="w-8 h-8 border-2 border-red-500/30 border-t-red-400 rounded-full animate-spin" />
          <p className="text-[11px] text-slate-400 font-mono-code text-center">
            Abriendo la Cámara de Pago Protegida...
          </p>
        </div>
      )}
      {status === 'error' && (
        <p className="text-xs text-red-400 font-mono-code text-center py-6">
          No se pudo cargar el formulario de pago. Revisa tu conexión e intenta de nuevo.
        </p>
      )}

      <div className={status === 'ready' ? 'space-y-3' : 'hidden'}>
        <div
          ref={cardContainerRef}
          className="w-full min-h-[48px] px-3 py-3 rounded-lg bg-black/60 border border-slate-700"
        />

        {installments.length > 0 && (
          <select
            value={installmentsId}
            onChange={e => setInstallmentsId(e.target.value)}
            className="input-king w-full bg-black/60 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200"
          >
            <option value="">Pago en 1 solo cargo</option>
            {installments.map(opt => (
              <option key={opt.id} value={opt.id}>
                {opt.installments} cuotas de {opt.currency} {opt.installment_amount} = {opt.currency}{' '}
                {opt.total_amount}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={handlePay}
          disabled={submitting}
          className="w-full px-6 py-3 rounded-xl bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-extrabold uppercase tracking-widest transition-all disabled:opacity-50"
        >
          {submitting ? 'Procesando pago...' : 'Pagar con Tarjeta'}
        </button>
      </div>
    </div>
  );
};
