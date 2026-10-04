import { describe, expect, it } from 'vitest';
import { stripSpaces } from '../sanitize';

describe('stripSpaces', () => {
  it('quita espacios normales y saltos de línea', () => {
    expect(stripSpaces(' rey@403.vip \n')).toBe('rey@403.vip');
  });

  it('quita los caracteres invisibles que se cuelan al copiar desde WhatsApp', () => {
    const pasted = ' rey​@403‎.vip﻿⁠';
    expect(stripSpaces(pasted)).toBe('rey@403.vip');
  });

  it('no toca un texto ya limpio', () => {
    expect(stripSpaces('CODIGO-403')).toBe('CODIGO-403');
  });
});
