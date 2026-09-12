// Reparte las 4 cortesías totales de un Arconte entre las localidades
// REALES del evento (no un "vip"/"general" fijo) — cada ciudad puede
// tener un número distinto de localidades.
//
// Regla (confirmada con ejemplos concretos):
//   1 localidad   -> las 4 para esa
//   2 localidades -> 2 y 2
//   3 localidades -> 2 para la más barata, 1 para la intermedia, 1 para la más cara
//   4 localidades -> 1 para cada una
//   5+ localidades -> lo más parejo posible; si sobran, las más baratas
//                     reciben la extra primero
//
// Verificado que esta única fórmula (repartir en partes iguales y darle
// el sobrante a las más baratas primero) reproduce EXACTAMENTE los 3
// ejemplos de arriba.
export function computeCourtesyTierCaps(
  tiers: { name: string; price: number }[],
  totalCourtesies = 4
): Record<string, number> {
  if (tiers.length === 0) return {};

  // Más barata primero — el sobrante se reparte empezando por aquí.
  const sorted = [...tiers].sort((a, b) => a.price - b.price);
  const base = Math.floor(totalCourtesies / sorted.length);
  const remainder = totalCourtesies % sorted.length;

  const caps: Record<string, number> = {};
  sorted.forEach((tier, idx) => {
    caps[tier.name] = base + (idx < remainder ? 1 : 0);
  });
  return caps;
}
