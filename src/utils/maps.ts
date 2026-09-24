// Links para abrir la ubicación revelada del evento directamente en Google
// Maps o Apple Maps, usando las coordenadas reales (lat/lng) configuradas
// en King — separadas del texto de "Coordenadas" (que es solo ambientación).

export const buildGoogleMapsUrl = (lat: number, lng: number): string =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

export const buildAppleMapsUrl = (lat: number, lng: number, label?: string): string => {
  const q = label ? `&q=${encodeURIComponent(label)}` : '';
  return `https://maps.apple.com/?ll=${lat},${lng}${q}`;
};
