// Regla de horario de "almas frente a esta puerta" (ver SoulsAtTheDoor):
// apagada desde 12 h antes del evento hasta 24 h después, para dejar libres
// las conexiones en vivo de Supabase a Puerta y King esa noche.
export const soulsAllowedAt = (now: number, targetDate?: string): boolean => {
  if ((import.meta.env.VITE_DISABLE_SOULS as string | undefined) === 'true') return false;
  if (!targetDate) return true;
  const event = new Date(targetDate).getTime();
  if (Number.isNaN(event)) return true;
  return now < event - 12 * 3600 * 1000 || now > event + 24 * 3600 * 1000;
};
