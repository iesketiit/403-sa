import { describe, expect, it } from 'vitest';
import { formatMoney } from '../money';

describe('formatMoney', () => {
  it('siempre agrega el código de moneda para no confundir pesos con dólares', () => {
    expect(formatMoney(25, 'USD')).toMatch(/ USD$/);
    expect(formatMoney(80000, 'COP')).toMatch(/ COP$/);
  });

  it('usa el formato local de cada país', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.5 USD');
    // es-CO usa punto para miles.
    expect(formatMoney(80000, 'COP')).toContain('80.000');
  });

  it('trata montos vacíos como 0', () => {
    expect(formatMoney(undefined as unknown as number, 'USD')).toBe('$0 USD');
    expect(formatMoney(NaN, 'USD')).toBe('$0 USD');
  });

  it('una moneda desconocida no rompe la página', () => {
    expect(formatMoney(10, 'XXX_INVALIDA')).toBe('10 XXX_INVALIDA');
  });
});
