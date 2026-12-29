import { formatNumberForPriceInput, getCurrencySeparators, parsePriceInput } from './currencyInput';
import type { CurrencyCode } from '../types/game';

/** Validate before the permissive legacy parser, never silently turn a typo into free. */
export function parseInlinePrice(raw: string, original: number, currency: CurrencyCode, edited = false): number | null {
  const text = raw.trim();
  // Opening and saving an imported higher-precision price must be an exact no-op.
  if (!edited && text === formatNumberForPriceInput(original, currency)) return original;
  if (!text) return 0; // Same free/unrecorded convention as the full editor.
  const { group, decimal } = getCurrencySeparators(currency);
  const g = group === '.' ? '\\.' : ',';
  const d = decimal === '.' ? '\\.' : ',';
  const localized = new RegExp(`^(?:[0-9]+|[0-9]{1,3}(?:${g}[0-9]{3})+)(?:${d}[0-9]{1,2})?$`);
  const alternate = /^[0-9]+[.,][0-9]{1,2}$/;
  if ((!localized.test(text) && !alternate.test(text)) || !Number.isFinite(Number(text.replace(/[.,]/g, '')))) return null;
  const value = parsePriceInput(text, currency);
  return Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 100)) ? value : null;
}
