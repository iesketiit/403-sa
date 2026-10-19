// Patrocinadores de 403 (logos sin fondo, en /public/patrocinadores; casi todos en blanco).
// cities: vacío = aparece en todas las ciudades; si no, slugs de ciudad
// (ej. ['ibarra', 'tulcan']). url: opcional, a dónde lleva el logo.
export interface Sponsor {
  name: string;
  logo: string;
  /** ancho / alto del logo, para que todos se vean del mismo "peso" */
  aspect: number;
  cities?: string[];
  url?: string;
}

export const SPONSORS: Sponsor[] = [
  // Arriba: licores
  { name: 'Don Julio', logo: '/patrocinadores/don-julio.webp', aspect: 383 / 240 },
  { name: "Jack Daniel's", logo: '/patrocinadores/jack-daniels.webp', aspect: 696 / 240 },
  { name: 'Smirnoff', logo: '/patrocinadores/smirnoff.webp', aspect: 774 / 240 },
  { name: 'Arrecho', logo: '/patrocinadores/arrecho.webp', aspect: 198 / 240 },
  { name: 'MANIAK', logo: '/patrocinadores/maniak.webp', aspect: 700 / 240 },
  { name: 'Guacharaca Aguardiente', logo: '/patrocinadores/guacharaca.webp', aspect: 273 / 240 },
  // Abajo: otras marcas
  { name: 'deuna!', logo: '/patrocinadores/deuna.webp', aspect: 904 / 240 },
  { name: 'MIRR', logo: '/patrocinadores/mirr.webp', aspect: 637 / 240 },
  { name: 'be beauty', logo: '/patrocinadores/be-beauty.webp', aspect: 385 / 240 },
  { name: "D'VORA Burger", logo: '/patrocinadores/dvora-burger.webp', aspect: 296 / 240 },
];

export const sponsorsFor = (citySlug?: string): Sponsor[] =>
  SPONSORS.filter(s => !s.cities?.length || (citySlug ? s.cities.includes(citySlug) : false));
