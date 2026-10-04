import { describe, expect, it } from 'vitest';
import { formatPhaseDate } from '../money';

describe('formatPhaseDate', () => {
  it('muestra el mismo día guardado, sin correrse por zona horaria', () => {
    expect(formatPhaseDate('2026-10-31')).toMatch(/^31/);
    expect(formatPhaseDate('2026-01-01')).toMatch(/^1 /);
  });

  it('devuelve el texto tal cual si no es una fecha válida', () => {
    expect(formatPhaseDate('pronto')).toBe('pronto');
  });
});
