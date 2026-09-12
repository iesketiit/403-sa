import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { ScreenView } from '../types';
import { confirmPayphonePayment } from '../utils/api';
import { sound } from '../utils/soundEngine';

interface PayphoneConfirmViewProps {
  onNavigate: (screen: ScreenView) => void;
}

// A esta pantalla te manda Payphone de vuelta después de pagar con
// tarjeta (la "URL de Respuesta" que configuramos en su plataforma).
// Nunca confía en los parámetros de la URL por sí solos — le pregunta
// a NUESTRO servidor, que a su vez le pregunta a Payphone directamente,
// si el pago de verdad se aprobó.
export const PayphoneConfirmView: React.FC<PayphoneConfirmViewProps> = ({ onNavigate }) => {
  const [state, setState] = useState<'checking' | 'approved' | 'rejected' | 'error'>('checking');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const rawClientTransactionId = params.get('clientTransactionId');

    if (!id || !rawClientTransactionId) {
      setState('error');
      return;
    }

    // Los primeros 36 caracteres son siempre el ID real de la compra
    // pendiente (un UUID) — el resto es el sufijo al azar que se le
    // agregó para que Payphone no rechazara un identificador repetido
    // en reintentos.
    const pendingPurchaseId = rawClientTransactionId.slice(0, 36);

    confirmPayphonePayment(id, rawClientTransactionId, pendingPurchaseId).then(res => {
      if (res.error) {
        setState('error');
      } else if (res.approved) {
        sound.playSuccess();
        setState('approved');
      } else {
        sound.playGlitch();
        setState('rejected');
      }
    });
  }, []);

  return (
    <div className="relative z-10 min-h-[calc(100vh-76px)] flex flex-col items-center justify-center px-4 text-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full p-8 rounded-2xl bg-black/60 border border-slate-800"
      >
        {state === 'checking' && (
          <>
            <Loader2 className="w-10 h-10 text-slate-400 animate-spin mx-auto mb-4" />
            <h2 className="font-marcellus text-lg text-slate-100 mb-2">Confirmando tu pago...</h2>
            <p className="text-sm text-slate-400">Esto toma solo un momento, no cierres esta página.</p>
          </>
        )}
        {state === 'approved' && (
          <>
            <CheckCircle2 className="w-12 h-12 text-green-400 mx-auto mb-4" />
            <h2 className="font-marcellus text-lg text-slate-100 mb-2">¡Pago confirmado!</h2>
            <p className="text-sm text-slate-400 mb-6">Tu entrada ya está lista en tu panel.</p>
            <button
              onClick={() => onNavigate('guest-dashboard')}
              className="px-6 py-3 rounded-lg bg-red-950/50 border border-red-600/40 text-red-100 font-marcellus text-sm hover:bg-red-900/50 transition-all"
            >
              Ver mi entrada
            </button>
          </>
        )}
        {state === 'rejected' && (
          <>
            <XCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
            <h2 className="font-marcellus text-lg text-slate-100 mb-2">El pago no se completó</h2>
            <p className="text-sm text-slate-400 mb-6">
              Payphone no aprobó esta transacción. Puedes intentar de nuevo desde tu panel.
            </p>
            <button
              onClick={() => onNavigate('guest-dashboard')}
              className="px-6 py-3 rounded-lg bg-slate-800/50 border border-slate-600/40 text-slate-100 font-marcellus text-sm hover:bg-slate-700/50 transition-all"
            >
              Volver a mi panel
            </button>
          </>
        )}
        {state === 'error' && (
          <>
            <XCircle className="w-12 h-12 text-amber-400 mx-auto mb-4" />
            <h2 className="font-marcellus text-lg text-slate-100 mb-2">No pudimos confirmar el pago</h2>
            <p className="text-sm text-slate-400 mb-6">
              Si el cargo sí se hizo en tu tarjeta, escríbenos por WhatsApp con tu comprobante y lo
              resolvemos manualmente.
            </p>
            <button
              onClick={() => onNavigate('guest-dashboard')}
              className="px-6 py-3 rounded-lg bg-slate-800/50 border border-slate-600/40 text-slate-100 font-marcellus text-sm hover:bg-slate-700/50 transition-all"
            >
              Volver a mi panel
            </button>
          </>
        )}
      </motion.div>
    </div>
  );
};
