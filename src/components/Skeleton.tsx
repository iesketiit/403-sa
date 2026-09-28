import React from 'react';

// Silueta de carga con brillo dorado (clase .skeleton-gold en index.css).
export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`skeleton-gold rounded-lg ${className}`} aria-hidden="true" />
);

// Tarjeta de pase "fantasma" mientras cargan las entradas.
export const TicketCardSkeleton: React.FC = () => (
  <div className="p-5 rounded-2xl border border-slate-800 bg-black/40 space-y-4" aria-hidden="true">
    <div className="flex justify-between items-start">
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-44" />
      </div>
      <Skeleton className="h-5 w-24 rounded" />
    </div>
    <div className="flex items-center gap-4">
      <Skeleton className="w-20 h-20" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
    <Skeleton className="h-10 w-full" />
  </div>
);

// Fila tipo botón de ciudad.
export const RowSkeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center gap-4 p-4 rounded-xl border border-slate-800 bg-black/40 ${className}`} aria-hidden="true">
    <Skeleton className="w-10 h-10 rounded-full" />
    <div className="flex-1 space-y-2">
      <Skeleton className="h-3.5 w-1/3" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  </div>
);
