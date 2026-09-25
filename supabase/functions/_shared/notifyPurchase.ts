// Avisos al comprador cuando un pago con TARJETA queda aprobado: el correo
// "Tu pase ha sido activado" (send-status-email) y el WhatsApp de compra
// confirmada (notify-purchase-whatsapp). Ambas funciones viven en el repo
// de King pero en el MISMO proyecto de Supabase, así que se llaman por URL
// con la clave de servicio. Nunca lanza error: si algo falla, solo queda
// en los logs — el pago ya está aprobado y eso no debe revertirse.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
// send-status-email valida contra SB_SERVICE_ROLE_KEY; si no existe, se usa
// la estándar (en este proyecto ambas tienen el mismo valor).
const SERVICE_KEY = Deno.env.get('SB_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// deno-lint-ignore no-explicit-any
export async function notifyCardPurchaseApproved(admin: any, purchaseId: string): Promise<void> {
  try {
    const { data: p } = await admin
      .from('purchased_tickets')
      .select('id, buyer_email, buyer_name, tier_name, quantity, total_price, currency, event_id')
      .eq('id', purchaseId)
      .single();
    if (!p) return;

    const headers = { Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

    const emailResp = await fetch(`${SUPABASE_URL}/functions/v1/send-status-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: p.buyer_email,
        name: p.buyer_name,
        type: 'purchase-approved',
        tierName: p.tier_name,
        quantity: p.quantity,
        totalPrice: p.total_price,
        currency: p.currency,
        eventId: p.event_id ?? null,
      }),
    });
    if (!emailResp.ok) console.error('⚠️ Correo de compra con tarjeta falló:', await emailResp.text());

    const waResp = await fetch(`${SUPABASE_URL}/functions/v1/notify-purchase-whatsapp`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ purchaseId, type: 'approved' }),
    });
    if (!waResp.ok) console.error('⚠️ WhatsApp de compra con tarjeta falló:', await waResp.text());
  } catch (err) {
    console.error('⚠️ Error avisando compra con tarjeta:', err);
  }
}
