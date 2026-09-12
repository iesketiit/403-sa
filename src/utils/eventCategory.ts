export type EventCategory = 'main_event' | 'secret_sessions' | undefined;

// Etiqueta corta junto al nombre de la ciudad — ej. "Ibarra (Main Event)"
export function categoryLabel(category: EventCategory): string | null {
  if (category === 'main_event') return 'Main Event';
  if (category === 'secret_sessions') return 'Secret Sessions';
  return null;
}

// Descripción fija que aparece en la parte superior de la página de esa
// ciudad — el texto es siempre el mismo por categoría (no se edita por
// evento), así que vive aquí en vez de en la base de datos.
export function categoryDescription(category: EventCategory): string | null {
  if (category === 'main_event') {
    return 'Gran producción y experiencia principal de 403.';
  }
  if (category === 'secret_sessions') {
    return 'Edición secreta de capacidad limitada. Pocas personas, espacio inesperado y una experiencia que no volverá a repetirse de la misma manera.';
  }
  return null;
}

// Clase CSS que envuelve un botón/tarjeta con el efecto visual de esa
// categoría — Main Event: neón color vino girando alrededor del botón.
// Secret Sessions: sin ningún efecto (a propósito).
export function categoryEffectClass(category: EventCategory): string {
  if (category === 'main_event') return 'neon-effect';
  return '';
}
