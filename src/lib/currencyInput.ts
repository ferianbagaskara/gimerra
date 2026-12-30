import type { CurrencyCode } from '../types/game';
import { parseExactDecimal } from './decimalLexeme';

export interface CurrencySeparators {
  group: '.' | ',';
  decimal: ',' | '.';
}

export interface PriceInputOptions {
  /**
   * When true, a single group-style separator followed by 1-2 digits
   * (e.g. "28333.33" or "59.99" pasted into IDR) is treated as a decimal separator.
   */
  allowAlternateDecimal?: boolean;
}

export function getCurrencySeparators(currency: CurrencyCode): CurrencySeparators {
  if (currency === 'IDR' || currency === 'EUR') {
    return { group: '.', decimal: ',' };
  }
  return { group: ',', decimal: '.' };
}

function isNegativeInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return /^(?:(?:Rp|IDR|USD|EUR|GBP|JPY|\$|€|£|¥)\s*)?-/.test(trimmed);
}

interface AnalyzedParts {
  intDigits: string;
  decDigits: string;
  hasDecimal: boolean;
  decimalIndexInRaw: number;
}

function analyzeRawInput(
  raw: string,
  currency: CurrencyCode,
  options?: PriceInputOptions
): AnalyzedParts {
  const { group, decimal } = getCurrencySeparators(currency);
  const allowAlt = Boolean(options?.allowAlternateDecimal);

  // Build index map of cleaned characters (digits, '.', ',') back to raw string indices.
  let cleaned = '';
  const rawIndices: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if ((ch >= '0' && ch <= '9') || ch === '.' || ch === ',') {
      cleaned += ch;
      rawIndices.push(i);
    }
  }

  if (!cleaned) {
    return { intDigits: '', decDigits: '', hasDecimal: false, decimalIndexInRaw: -1 };
  }

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  let decimalIndexInCleaned = -1;

  if (hasDot && hasComma) {
    // Whichever separator appears last is the decimal separator; all others are group separators.
    decimalIndexInCleaned = Math.max(cleaned.lastIndexOf('.'), cleaned.lastIndexOf(','));
  } else if (cleaned.includes(decimal)) {
    decimalIndexInCleaned = cleaned.indexOf(decimal);
  } else if (cleaned.includes(group)) {
    const parts = cleaned.split(group);
    if (parts.length === 2) {
      const before = parts[0];
      const after = parts[1];
      const looksLikeDecimal =
        after.length >= 1 &&
        after.length <= 2 &&
        (before.length > 3 || before === '0' || allowAlt);
      if (looksLikeDecimal) {
        decimalIndexInCleaned = before.length;
      }
    }
  }

  if (decimalIndexInCleaned === -1) {
    const intDigits = cleaned.replace(/\D/g, '');
    return { intDigits, decDigits: '', hasDecimal: false, decimalIndexInRaw: -1 };
  }

  const intDigits = cleaned.slice(0, decimalIndexInCleaned).replace(/\D/g, '');
  const decDigits = cleaned.slice(decimalIndexInCleaned + 1).replace(/\D/g, '').slice(0, 2);

  return {
    intDigits,
    decDigits,
    hasDecimal: true,
    decimalIndexInRaw: rawIndices[decimalIndexInCleaned] ?? -1,
  };
}

function groupIntegerDigits(digits: string, group: '.' | ','): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, group);
}

export function formatPriceInput(
  raw: string,
  currency: CurrencyCode,
  options?: PriceInputOptions
): string {
  const { group, decimal } = getCurrencySeparators(currency);
  const { intDigits, decDigits, hasDecimal } = analyzeRawInput(raw, currency, options);

  if (!intDigits && !hasDecimal) {
    return '';
  }

  let normalizedInt = intDigits.replace(/^0+(?=\d)/, '');
  if (!normalizedInt) {
    normalizedInt = '0';
  }

  const groupedInt = groupIntegerDigits(normalizedInt, group);
  if (!hasDecimal) {
    return groupedInt;
  }
  return `${groupedInt}${decimal}${decDigits}`;
}

export function formatNumberForPriceInput(value: number, currency: CurrencyCode): string {
  if (!Number.isFinite(value) || value <= 0) {
    return '0';
  }
  // Intl avoids scientific-notation strings being stripped into different
  // digits by the live grouping formatter, and avoids value * 100 overflow.
  const { group } = getCurrencySeparators(currency);
  return new Intl.NumberFormat(group === '.' ? 'de-DE' : 'en-US', {
    useGrouping: true,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Legacy permissive formatting utility; never use for a file mutation.
 * Price editors must use parseStrictPriceInput to preserve exact intent. */
export function parsePriceInput(raw: string, currency: CurrencyCode): number {
  if (!raw || isNegativeInput(raw)) {
    return 0;
  }
  const { intDigits, decDigits, hasDecimal } = analyzeRawInput(raw, currency, {
    allowAlternateDecimal: true,
  });

  if (!intDigits && !decDigits) {
    return 0;
  }

  const canonical = `${intDigits || '0'}${hasDecimal && decDigits ? `.${decDigits}` : ''}`;
  const num = Number(canonical);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.round(num * 100) / 100;
}


interface StrictPriceOptions {
  allowCurrencyPrefix?: boolean;
  allowTrailingDecimal?: boolean;
  allowAlternateGrouping?: boolean;
}

const CURRENCY_PREFIX: Record<CurrencyCode, RegExp> = {
  IDR: /^(?:Rp|IDR)\s*/i,
  USD: /^(?:\$|USD)\s*/i,
  EUR: /^(?:€|EUR)\s*/i,
  GBP: /^(?:£|GBP)\s*/i,
  JPY: /^(?:¥|JPY)\s*/i,
};
const escapedSeparator = (separator: '.' | ',') => separator === '.' ? '\\.' : ',';

/** Parse only explicit monetary input. Compare the exact decimal requested to
 * its eventual JSON Number representation; no floating-point cent rounding,
 * permissive character stripping or silently turning a typo into zero. */
export function parseStrictPriceInput(raw: string, currency: CurrencyCode, options: StrictPriceOptions = {}): number | null {
  let text = raw.trim();
  if (!text) return 0;
  if (text.length > 128) return null;
  if (options.allowCurrencyPrefix) text = text.replace(CURRENCY_PREFIX[currency], '');
  if (!text) return null;
  const { group, decimal } = getCurrencySeparators(currency);
  const g = escapedSeparator(group), d = escapedSeparator(decimal);
  const frac = options.allowTrailingDecimal ? '[0-9]{0,2}' : '[0-9]{1,2}';
  const localized = new RegExp(`^(?:[0-9]+|[0-9]{1,3}(?:${g}[0-9]{3})+)(?:${d}${frac})?$`);
  const alternate = new RegExp(`^[0-9]+${g}[0-9]{1,2}$`);
  const alternateGrouped = new RegExp(`^[0-9]{1,3}(?:${d}[0-9]{3})+${g}[0-9]{1,2}$`);
  const leadingDecimal = new RegExp(`^${d}[0-9]{1,2}$`);
  let canonical: string;
  if (localized.test(text)) canonical = text.split(group).join('').replace(decimal, '.');
  else if (alternate.test(text)) canonical = text.replace(group, '.');
  else if (options.allowAlternateGrouping && alternateGrouped.test(text)) canonical = text.split(decimal).join('').replace(group, '.');
  else if (options.allowTrailingDecimal && leadingDecimal.test(text)) canonical = `0${text.replace(decimal, '.')}`;
  else return null;
  if (canonical.endsWith('.')) canonical = canonical.slice(0, -1);
  const [whole, fraction = ''] = canonical.split('.');
  // Bounded before BigInt. Compare integer cents explicitly, not rounded floats.
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0') || '0');
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return parseExactDecimal(canonical);
}

/** Keep Gimerra's live thousand grouping and caret behavior for digit edits,
 * but do not destroy invalid/ambiguous text before the user can correct it.
 * Regrouping malformed chunks is allowed only when a digit was inserted or
 * deleted in an already valid, grouped local value (not arbitrary pasted text). */
export function formatEditablePriceChange(raw: string, previous: string, currency: CurrencyCode, digitEdit = false): string {
  if (!raw || raw.length > 128 || !/^[0-9.,]+$/.test(raw)) return raw;
  const { group, decimal } = getCurrencySeparators(currency);
  const g = escapedSeparator(group), d = escapedSeparator(decimal);
  const grouped = new RegExp(`^[0-9]{1,3}(?:${g}[0-9]{3})+(?:${d}[0-9]{0,2})?$`);
  const local = new RegExp(`^(?:[0-9]+|[0-9]{1,3}(?:${g}[0-9]{3})+)(?:${d}[0-9]{0,2})?$|^${d}[0-9]{1,2}$`);
  if (local.test(raw)) return formatPriceInput(raw, currency);
  const regroupable = new RegExp(`^[0-9]+(?:${g}[0-9]+)*(?:${d}[0-9]{0,2})?$`);
  if (digitEdit && grouped.test(previous) && regroupable.test(raw)) return formatPriceInput(raw, currency);
  // An alternate decimal prefix may be incomplete; keep it exactly as typed
  // until blur/save rather than turning e.g. 59.9 IDR into 599.
  return raw;
}

export function computeCaretPosition(
  raw: string,
  rawCaret: number,
  formatted: string,
  currency: CurrencyCode,
  options?: PriceInputOptions
): number {
  const { decimal } = getCurrencySeparators(currency);
  const { decimalIndexInRaw } = analyzeRawInput(raw, currency, options);
  const clampedCaret = Math.max(0, Math.min(rawCaret, raw.length));

  let significantCount = 0;
  for (let i = 0; i < clampedCaret; i += 1) {
    const ch = raw[i];
    if ((ch >= '0' && ch <= '9') || i === decimalIndexInRaw) {
      significantCount += 1;
    }
  }

  if (significantCount === 0) {
    return 0;
  }

  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || ch === decimal) {
      seen += 1;
      if (seen === significantCount) {
        return i + 1;
      }
    }
  }

  return formatted.length;
}
