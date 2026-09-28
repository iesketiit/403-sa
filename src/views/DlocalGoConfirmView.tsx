import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { ScreenView } from '../types';
import { verifyDlocalGoPayment, verifyDlocalGoUpgrade } from '../utils/api';
import { sound } from '../utils/soundEngine';

interface DlocalGoConfirmViewProps {
  onNavigate: (screen: ScreenView) => void;
}

// A esta pantalla vuelve el comprador después de completar la
// autenticación 3DS de su banco (la "success_url" que configuramos al
// crear el pago en dLocal Go). Nunca confía en los parámetros de la URL
// por sí solos — le pregunta a NUESTRO servidor, que a su vez le
// pregunta a dLocal Go directamente, si el pago de verdad se aprobó.
export const DlocalGoConfirmView: React.FC<DlocalGoConfirmViewProps> = ({ onNavigate }) => {
  const [state, setState] = useState<'checking' | 'approved' | 'rejected' | 'error'>('checking');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const purchaseId = params.get('purchaseId');
    const upgradeId = params.get('upgradeId');
    const cancelado = params.get('cancelado');

    if (!purchaseId && !upgradeId) {
      setState('error');
      return;
    }

    if (cancelado) {
      setState('rejected');
      return;
    }

    // Después del 3D Secure, dLocal Go puede tardar unos segundos en marcar
    // el pago: se vuelve a preguntar hasta ~30 s antes de rendirse. (Si se
    // aprueba más tarde, el aviso automático de dLocal Go activa la entrada
    // igual.)
    let cancelledPoll = false;
    const MAX_TRIES = 10;
    const check = async (tryNo: number) => {
      const res = upgradeId ? await verifyDlocalGoUpgrade(upgradeId) : await verifyDlocalGoPayment(purchaseId!);
      if (cancelledPoll) return;
      if (res.approved) {
        sound.playSuccess();
        setState('approved');
      } else if (res.pending && tryNo < MAX_TRIES) {
        setTimeout(() => check(tryNo + 1), 3000);
      } else if (res.pending || res.error) {
        setState('error');
      } else {
        sound.playGlitch();
        setState('rejected');
      }
    };
    check(1);
    return () => {
      cancelledPoll = true;
    };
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
              dLocal Go no aprobó esta transacción. Puedes intentar de nuevo desde tu panel.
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
              Si el cargo sí se hizo en tu tarjeta, tu entrada se activará sola en unos minutos y te
              llegará el aviso. Si no pasa, escríbenos por WhatsApp con tu comprobante.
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
