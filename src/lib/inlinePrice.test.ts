import { describe, expect, it } from 'vitest';
import { parseInlinePrice } from './inlinePrice';

describe('inline price validation', () => {
  it.each([
    ['1.234,50', 'IDR', 1234.5], ['1,234.50', 'USD', 1234.5],
    ['59.99', 'IDR', 59.99], ['59,99', 'USD', 59.99], ['1.234', 'IDR', 1234],
    ['', 'IDR', 0], ['0', 'USD', 0], [' 12,50 ', 'EUR', 12.5],
  ] as const)('parses %s in %s without denomination conversion', (raw, currency, expected) => {
    expect(parseInlinePrice(raw, 400, currency)).toBe(expected);
  });
  it.each(['-12', 'NaN', 'Infinity', 'abc', '12x', '1e4', '12,345', '1.2.3', '1,2,3', '9007199254740992', '90071992547409,92', '9'.repeat(400)])('rejects invalid %s instead of silently storing zero or truncating', raw => {
    expect(parseInlinePrice(raw, 400, 'IDR')).toBeNull();
  });
  it('preserves unchanged imported precision', () => {
    expect(parseInlinePrice('12,35', 12.34567, 'IDR')).toBe(12.34567);
    expect(parseInlinePrice('0', 0, 'IDR')).toBe(0);
    expect(parseInlinePrice('12,35', 12.34567, 'IDR', true)).toBe(12.35);
  });
});

it.each(['70368744177664,01', '90071992547409,91'])('rejects %s when a Number would alter its requested cent', raw => {
  expect(parseInlinePrice(raw, 400, 'IDR', true)).toBeNull();
});
