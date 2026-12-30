import { formatNumberForPriceInput, parseStrictPriceInput } from './currencyInput';
import type { CurrencyCode } from '../types/game';

/** Use the exact editable-price contract; never silently turn a typo into free. */
export function parseInlinePrice(raw: string, original: number, currency: CurrencyCode, edited = false): number | null {
  const text = raw.trim();
  // Opening and saving an imported higher-precision price must be an exact no-op.
  if (!edited && text === formatNumberForPriceInput(original, currency)) return original;
  return parseStrictPriceInput(text, currency);
}
