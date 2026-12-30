import { describe, expect, it } from 'vitest';
import {
  computeCaretPosition,
  formatNumberForPriceInput,
  formatPriceInput,
  getCurrencySeparators,
  parseStrictPriceInput,
  formatEditablePriceChange,
  parsePriceInput,
} from './currencyInput';

describe('getCurrencySeparators', () => {
  it('maps IDR and EUR to dot-thousands / comma-decimal', () => {
    expect(getCurrencySeparators('IDR')).toEqual({ group: '.', decimal: ',' });
    expect(getCurrencySeparators('EUR')).toEqual({ group: '.', decimal: ',' });
  });

  it('maps USD, GBP, and JPY to comma-thousands / dot-decimal', () => {
    expect(getCurrencySeparators('USD')).toEqual({ group: ',', decimal: '.' });
    expect(getCurrencySeparators('GBP')).toEqual({ group: ',', decimal: '.' });
    expect(getCurrencySeparators('JPY')).toEqual({ group: ',', decimal: '.' });
  });
});

describe('formatPriceInput', () => {
  it('formats integers with locale-aware thousand separators', () => {
    expect(formatPriceInput('699999', 'IDR')).toBe('699.999');
    expect(formatPriceInput('129750', 'IDR')).toBe('129.750');
    expect(formatPriceInput('1234567', 'EUR')).toBe('1.234.567');
    expect(formatPriceInput('59999', 'USD')).toBe('59,999');
    expect(formatPriceInput('1000000', 'GBP')).toBe('1,000,000');
    expect(formatPriceInput('8800', 'JPY')).toBe('8,800');
  });

  it('formats decimals, preserves trailing separator, and caps at 2 decimal places', () => {
    expect(formatPriceInput('14999,5', 'IDR')).toBe('14.999,5');
    expect(formatPriceInput('14999,', 'IDR')).toBe('14.999,');
    expect(formatPriceInput('14999,50', 'IDR')).toBe('14.999,50');
    expect(formatPriceInput('14999,567', 'IDR')).toBe('14.999,56');
    expect(formatPriceInput(',5', 'IDR')).toBe('0,5');

    expect(formatPriceInput('59999.99', 'USD')).toBe('59,999.99');
    expect(formatPriceInput('59999.', 'USD')).toBe('59,999.');
    expect(formatPriceInput('59999.5', 'USD')).toBe('59,999.5');
    expect(formatPriceInput('59999.999', 'USD')).toBe('59,999.99');
    expect(formatPriceInput('.5', 'USD')).toBe('0.5');
  });

  it('handles backspace safely without flipping group separator to decimal', () => {
    // Backspacing last digit of "699.999" yields "699.99", which must re-group to "69.999".
    expect(formatPriceInput('699.99', 'IDR')).toBe('69.999');
    // Backspacing last digit of "59,999" yields "59,99", which must re-group to "5,999".
    expect(formatPriceInput('59,99', 'USD')).toBe('5,999');
  });

  it('cleans up pasted values including currency symbols and alternate decimal format', () => {
    expect(formatPriceInput('Rp 699.999,00', 'IDR', { allowAlternateDecimal: true })).toBe(
      '699.999,00'
    );
    expect(formatPriceInput('28333.33', 'IDR', { allowAlternateDecimal: true })).toBe(
      '28.333,33'
    );
    expect(formatPriceInput('59.99', 'IDR', { allowAlternateDecimal: true })).toBe('59,99');
    expect(formatPriceInput('129750', 'IDR', { allowAlternateDecimal: true })).toBe('129.750');
    expect(formatPriceInput('$1,234.56', 'USD', { allowAlternateDecimal: true })).toBe('1,234.56');
  });

  it('handles empty, zero, and non-numeric inputs', () => {
    expect(formatPriceInput('', 'IDR')).toBe('');
    expect(formatPriceInput('0', 'IDR')).toBe('0');
    expect(formatPriceInput('000', 'IDR')).toBe('0');
    expect(formatPriceInput('00123', 'IDR')).toBe('123');
    expect(formatPriceInput('abc', 'USD')).toBe('');
    expect(formatPriceInput('', 'USD')).toBe('');
  });
});

describe('formatNumberForPriceInput', () => {
  it('formats numeric values for edit initialization and blur normalization', () => {
    expect(formatNumberForPriceInput(0, 'IDR')).toBe('0');
    expect(formatNumberForPriceInput(-10, 'USD')).toBe('0');
    expect(formatNumberForPriceInput(699999, 'IDR')).toBe('699.999');
    expect(formatNumberForPriceInput(14999.5, 'IDR')).toBe('14.999,5');
    expect(formatNumberForPriceInput(59999.99, 'USD')).toBe('59,999.99');
  });
});

describe('parsePriceInput', () => {
  it('parses IDR and USD formatted integers and decimals', () => {
    expect(parsePriceInput('699.999', 'IDR')).toBe(699999);
    expect(parsePriceInput('14.999,5', 'IDR')).toBe(14999.5);
    expect(parsePriceInput('14.999,567', 'IDR')).toBe(14999.56);
    expect(parsePriceInput('59,999.99', 'USD')).toBe(59999.99);
    expect(parsePriceInput('1,234,567.5', 'USD')).toBe(1234567.5);
  });

  it('normalizes pasted raw and currency-prefixed strings', () => {
    expect(parsePriceInput('129750', 'IDR')).toBe(129750);
    expect(parsePriceInput('28333.33', 'IDR')).toBe(28333.33);
    expect(parsePriceInput('59.99', 'IDR')).toBe(59.99);
    expect(parsePriceInput('Rp 699.999,00', 'IDR')).toBe(699999);
    expect(parsePriceInput('$59,999.99', 'USD')).toBe(59999.99);
    expect(parsePriceInput('€ 1.499,50', 'EUR')).toBe(1499.5);
  });

  it('defaults empty, zero, negative, and invalid inputs to 0', () => {
    expect(parsePriceInput('', 'IDR')).toBe(0);
    expect(parsePriceInput('   ', 'USD')).toBe(0);
    expect(parsePriceInput('0', 'IDR')).toBe(0);
    expect(parsePriceInput('0,00', 'IDR')).toBe(0);
    expect(parsePriceInput('-50', 'USD')).toBe(0);
    expect(parsePriceInput('-$50.00', 'USD')).toBe(0);
    expect(parsePriceInput('-Rp 5000', 'IDR')).toBe(0);
    expect(parsePriceInput('abc', 'USD')).toBe(0);
  });
});

describe('computeCaretPosition', () => {
  it('preserves caret position when inserting digits in the middle of a grouped number', () => {
    // "69.999" -> insert '5' after '6' -> raw "659.999" (caret 2), formatted "659.999"
    expect(computeCaretPosition('659.999', 2, '659.999', 'IDR')).toBe(2);
    // "699.999" -> insert '1' at start -> raw "1699.999" (caret 1), formatted "1.699.999"
    expect(computeCaretPosition('1699.999', 1, '1.699.999', 'IDR')).toBe(1);
    // "699.999" -> insert '0' after '69' -> raw "6909.999" (caret 3), formatted "6.909.999"
    expect(computeCaretPosition('6909.999', 3, '6.909.999', 'IDR')).toBe(4);
  });

  it('preserves caret position when deleting digits in the middle of a grouped number', () => {
    // "1.234.567" -> delete '2' -> raw "1.34.567" (caret 2), formatted "134.567"
    expect(computeCaretPosition('1.34.567', 2, '134.567', 'IDR')).toBe(1);
    // "59,999.99" -> delete first '9' -> raw "5,999.99" (caret 1), formatted "5,999.99"
    expect(computeCaretPosition('5,999.99', 1, '5,999.99', 'USD')).toBe(1);
  });

  it('tracks caret past decimal separator cleanly', () => {
    // "14999,5" with caret after ',' (index 6) -> "14.999,5" caret at 7
    expect(computeCaretPosition('14999,5', 6, '14.999,5', 'IDR')).toBe(7);
  });
});


describe('strict editable price', () => {
  const options = { allowCurrencyPrefix: true, allowTrailingDecimal: true, allowAlternateGrouping: true };
  it.each(['-50', 'abc', '1e4', '12,345', ',', '1.2.3', 'USD 50', 'Rp -50', 'Rp ', '70368744177664,01', '90071992547409,91'])('rejects %s without silently changing it', raw => {
    expect(parseStrictPriceInput(raw, 'IDR', options)).toBeNull();
  });
  it.each([['Rp 1.234,50', 1234.5], ['1,234.50', 1234.5], ['59.99', 59.99], ['12,', 12], [',5', 0.5], ['', 0], ['12.345', 12345], ['70368744177664,02', 70368744177664.02]] as const)('accepts exact %s', (raw, expected) => {
    expect(parseStrictPriceInput(raw, 'IDR', options)).toBe(expected);
  });
  it('does not destroy invalid user text or infer decimal from an ordinary grouped digit edit', () => {
    for (const raw of ['-50', 'abc', '1e4', '12,345', ',', '59.9']) expect(formatEditablePriceChange(raw, '', 'IDR')).toBe(raw);
    expect(formatEditablePriceChange('699999', '', 'IDR')).toBe('699.999');
    expect(formatEditablePriceChange('699.99', '699.999', 'IDR', true)).toBe('69.999');
    expect(formatEditablePriceChange('1.000,', '1.000', 'IDR', true)).toBe('1.000,');
    expect(formatNumberForPriceInput(1e22, 'USD')).toBe('10,000,000,000,000,000,000,000');
  });
});
