import { describe, expect, it } from 'vitest';
import { parseDecimal } from './i18n';

describe('parseDecimal', () => {
  it('accepts comma and point', () => {
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal(' 1.5 ')).toBe(1.5);
    expect(parseDecimal('-0,3')).toBe(-0.3);
    expect(parseDecimal('\u22122')).toBe(-2); // typographic minus
    expect(parseDecimal('+2')).toBe(2);
  });

  it('rejects anything else', () => {
    for (const s of ['', 'abc', '1,2,3', '1.5 mm', '-']) expect(parseDecimal(s)).toBeNaN();
  });
});
