import { describe, expect, it } from 'vitest';
import { computeCourtesyTierCaps } from '../courtesyTiers';

// Los casos salen de la regla documentada en courtesyTiers.ts.
describe('computeCourtesyTierCaps', () => {
  it('sin localidades no reparte nada', () => {
    expect(computeCourtesyTierCaps([])).toEqual({});
  });

  it('1 localidad -> las 4 para esa', () => {
    expect(computeCourtesyTierCaps([{ name: 'General', price: 20 }])).toEqual({ General: 4 });
  });

  it('2 localidades -> 2 y 2', () => {
    expect(
      computeCourtesyTierCaps([
        { name: 'VIP', price: 50 },
        { name: 'General', price: 20 },
      ])
    ).toEqual({ General: 2, VIP: 2 });
  });

  it('3 localidades -> 2 para la más barata, 1 y 1 para las demás', () => {
    expect(
      computeCourtesyTierCaps([
        { name: 'Trono', price: 100 },
        { name: 'General', price: 20 },
        { name: 'VIP', price: 50 },
      ])
    ).toEqual({ General: 2, VIP: 1, Trono: 1 });
  });

  it('4 localidades -> 1 para cada una', () => {
    const caps = computeCourtesyTierCaps([
      { name: 'A', price: 10 },
      { name: 'B', price: 20 },
      { name: 'C', price: 30 },
      { name: 'D', price: 40 },
    ]);
    expect(caps).toEqual({ A: 1, B: 1, C: 1, D: 1 });
  });

  it('5+ localidades -> el total nunca pasa de 4 y las más baratas van primero', () => {
    const caps = computeCourtesyTierCaps([
      { name: 'E', price: 50 },
      { name: 'A', price: 10 },
      { name: 'C', price: 30 },
      { name: 'B', price: 20 },
      { name: 'D', price: 40 },
    ]);
    expect(caps).toEqual({ A: 1, B: 1, C: 1, D: 1, E: 0 });
    expect(Object.values(caps).reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('no modifica el arreglo original', () => {
    const tiers = [
      { name: 'VIP', price: 50 },
      { name: 'General', price: 20 },
    ];
    computeCourtesyTierCaps(tiers);
    expect(tiers.map(t => t.name)).toEqual(['VIP', 'General']);
  });
});
