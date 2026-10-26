/**
 * Utilidad compartida para que el comprador envíe la captura de su
 * comprobante de transferencia directamente por WhatsApp, y así el equipo
 * pueda verificar y aprobar la compra más rápido.
 */

import { PurchasedTicket } from '../types';

// Número de WhatsApp del equipo 403 donde se reciben los comprobantes
// (formato internacional, sin "+" ni espacios ni guiones).
const PAYMENT_PROOF_WHATSAPP_NUMBER = '593997378787';

// Arma el link de wa.me con un mensaje pre-escrito con los datos de la
// compra, para que el comprador solo tenga que adjuntar la foto/captura
// del comprobante y enviar. `bankName` es opcional porque ahora cada
// evento puede tener varias cuentas — pásalo si ya lo tienes a mano.
export const buildWhatsAppProofLink = (ticket: PurchasedTicket, bankName?: string): string => {
  const message =
    `Hola! Les envío el comprobante de mi transferencia para el evento 403.\n` +
    `Nombre: ${ticket.buyerName}\n` +
    (ticket.paymentReference ? `Referencia: ${ticket.paymentReference}\n` : '') +
    `Código de compra: ${ticket.id}\n` +
    `Pase: ${ticket.tierName} (${ticket.quantity} ${ticket.quantity === 1 ? 'entrada' : 'entradas'})\n` +
    `Monto: $${ticket.totalPrice.toFixed(0)} ${ticket.currency}\n` +
    (bankName ? `Banco: ${bankName}\n\n` : '\n') +
    `(Adjunto la captura del comprobante a continuación)`;

  return `https://wa.me/${PAYMENT_PROOF_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
};
