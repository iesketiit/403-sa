import { describe, expect, it } from 'vitest';
import { matchesSecretKnock } from '../../components/SecretDoor';
import { soulsAllowedAt } from '../souls';

// Arma una secuencia de golpes a partir de los intervalos entre ellos.
const taps = (gaps: number[]) => gaps.reduce<number[]>((acc, g) => [...acc, acc[acc.length - 1] + g], [1000]);

describe('toque secreto 4-0-3', () => {
  it('acepta 4 golpes, una pausa y 3 golpes', () => {
    expect(matchesSecretKnock(taps([200, 220, 210, 900, 200, 230]))).toBe(true);
  });

  it('rechaza 7 golpes seguidos sin pausa', () => {
    expect(matchesSecretKnock(taps([200, 200, 200, 200, 200, 200]))).toBe(false);
  });

  it('rechaza 3 golpes, pausa y 4 golpes (el orden importa)', () => {
    expect(matchesSecretKnock(taps([200, 200, 900, 200, 200, 200]))).toBe(false);
  });

  it('rechaza una pausa demasiado larga', () => {
    expect(matchesSecretKnock(taps([200, 200, 200, 4000, 200, 200]))).toBe(false);
  });

  it('solo mira los últimos 7 golpes', () => {
    expect(matchesSecretKnock(taps([3000, 150, 200, 220, 210, 900, 200, 230]))).toBe(true);
  });

  it('con menos de 7 golpes no abre', () => {
    expect(matchesSecretKnock(taps([200, 200, 200, 900, 200]))).toBe(false);
  });
});

describe('almas frente a esta puerta', () => {
  const event = '2026-10-31T21:00:00-05:00';
  const at = (iso: string) => new Date(iso).getTime();

  it('funciona días antes del evento', () => {
    expect(soulsAllowedAt(at('2026-10-20T12:00:00-05:00'), event)).toBe(true);
  });

  it('se apaga desde 12 h antes del evento', () => {
    expect(soulsAllowedAt(at('2026-10-31T10:00:00-05:00'), event)).toBe(false);
  });

  it('sigue apagada durante la noche y hasta 24 h después', () => {
    expect(soulsAllowedAt(at('2026-11-01T03:00:00-05:00'), event)).toBe(false);
  });

  it('vuelve a funcionar pasadas las 24 h', () => {
    expect(soulsAllowedAt(at('2026-11-02T00:00:00-05:00'), event)).toBe(true);
  });

  it('sin fecha del evento, funciona', () => {
    expect(soulsAllowedAt(Date.now(), undefined)).toBe(true);
  });
});
