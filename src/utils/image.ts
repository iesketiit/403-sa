// Image Transformations de Supabase (plan Pro): en vez de bajar la foto
// original (a veces de varios MB), se pide ya redimensionada y comprimida
// (WebP automático). Solo aplica a imágenes del Storage PÚBLICO de este
// proyecto; cualquier otra URL se devuelve igual.

export interface ImageTransform {
  width?: number;
  height?: number;
  quality?: number;
  resize?: 'cover' | 'contain' | 'fill';
}

const PUBLIC_OBJECT = '/storage/v1/object/public/';
const PUBLIC_RENDER = '/storage/v1/render/image/public/';

export const optimizedImageUrl = (url: string | undefined, t: ImageTransform): string | undefined => {
  if (!url || !url.includes('.supabase.co') || !url.includes(PUBLIC_OBJECT)) return url;
  // Los SVG y GIF no se transforman: se dejan tal cual.
  const path = url.split('?')[0].toLowerCase();
  if (path.endsWith('.svg') || path.endsWith('.gif')) return url;

  const params = new URLSearchParams();
  if (t.width) params.set('width', String(Math.round(t.width)));
  if (t.height) params.set('height', String(Math.round(t.height)));
  params.set('quality', String(t.quality ?? 72));
  params.set('resize', t.resize ?? 'cover');
  return `${url.split('?')[0].replace(PUBLIC_OBJECT, PUBLIC_RENDER)}?${params.toString()}`;
};
