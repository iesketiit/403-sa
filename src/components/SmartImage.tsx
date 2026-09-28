import React, { useState } from 'react';
import { optimizedImageUrl, ImageTransform } from '../utils/image';

type SmartImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  src?: string;
  /** Tamaño en el que Supabase entrega la imagen (ya pensado para pantallas retina). */
  transform: ImageTransform;
};

// <img> que pide a Supabase la imagen ya achicada (Image Transformations,
// incluido en el plan Pro). Si la versión optimizada falla por cualquier
// motivo, cae sola a la imagen original — nunca queda una imagen rota.
export const SmartImage: React.FC<SmartImageProps> = ({ src, transform, onError, loading, decoding, ...rest }) => {
  const [useOriginal, setUseOriginal] = useState(false);
  const finalSrc = src && !useOriginal ? optimizedImageUrl(src, transform) : src;
  return (
    <img
      {...rest}
      src={finalSrc}
      loading={loading ?? 'lazy'}
      decoding={decoding ?? 'async'}
      onError={e => {
        if (!useOriginal && finalSrc !== src) setUseOriginal(true);
        onError?.(e);
      }}
    />
  );
};
