import React, { useRef, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import { uploadTransferReceipt } from '../utils/api';
import { sound } from '../utils/soundEngine';

interface TransferReceiptUploaderProps {
  ticketId: string;
  receiptPath?: string;
  onUploaded: (receiptPath: string, receiptUploadedAt: string) => void;
  className?: string;
  /** 'upgrade' = comprobante de una mejora de entrada (ticketId es el id de la mejora). */
  kind?: 'ticket' | 'upgrade';
}

// Subir el comprobante de la transferencia directo a la compra — el equipo
// lo ve junto a la compra en King (ya no hay que emparejar capturas de
// WhatsApp a mano). El archivo va a un bucket PRIVADO: solo lo ven el
// comprador y el admin.
export const TransferReceiptUploader: React.FC<TransferReceiptUploaderProps> = ({
  ticketId,
  receiptPath,
  onUploaded,
  className = '',
  kind = 'ticket',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setUploading(true);
    const res = await uploadTransferReceipt(ticketId, file, kind === 'upgrade' ? 'upgrade' : 'ticket');
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
    if (res.error || !res.receiptPath) {
      sound.playGlitch();
      setError(res.error || 'No se pudo subir el comprobante.');
      return;
    }
    sound.playSuccess();
    onUploaded(res.receiptPath, res.receiptUploadedAt || new Date().toISOString());
  };

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={e => handleFile(e.target.files?.[0])}
      />

      {receiptPath ? (
        <div className="p-3 rounded-lg bg-green-950/30 border border-green-700/40 text-left">
          <p className="flex items-center gap-2 text-xs text-green-300 font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Comprobante recibido
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {kind === 'upgrade'
              ? 'El equipo de 403 lo revisará y cambiará tu localidad. Tu solicitud ya no vence mientras la revisamos.'
              : 'El equipo de 403 lo revisará y activará tu pase. Tu compra ya no vence mientras la revisamos.'}
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => {
              sound.playClick();
              inputRef.current?.click();
            }}
            className="mt-2 text-[11px] text-slate-400 underline underline-offset-2 hover:text-slate-200 disabled:opacity-50"
          >
            {uploading ? 'Subiendo...' : '¿Subiste el archivo equivocado? Cambiar comprobante'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => {
            sound.playClick();
            inputRef.current?.click();
          }}
          className="w-full py-3 px-4 rounded-lg bg-[#1f0509] hover:bg-[#320810] border border-red-900 hover:border-slate-300 text-slate-100 font-marcellus text-xs font-bold tracking-wide uppercase transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {uploading ? (
            <>
              <div className="w-4 h-4 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
              Subiendo comprobante...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" />
              Subir comprobante de transferencia
            </>
          )}
        </button>
      )}

      {!receiptPath && !error && (
        <p className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500 font-mono-code mt-1.5">
          <FileText className="w-3 h-3" />
          Captura o PDF · máx. 8 MB
        </p>
      )}

      {error && (
        <p className="flex items-start gap-1.5 text-[11px] text-red-400 mt-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          {error}
        </p>
      )}
    </div>
  );
};
