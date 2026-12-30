/** Compare decimal *value*, not spelling or binary floating-point bits. Trailing
 * zeros, harmless exponent notation, leading zeros in legacy strings, and -0
 * are equivalent; a decimal silently rounded by Number/JSON.stringify is not. */
function canonicalDecimal(text: string): string | null {
  const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) return null;
  const fraction = match[3] ?? match[4] ?? '';
  const digits = `${match[2] ?? ''}${fraction}`.replace(/^0+/, '');
  if (!digits) return '0';
  const significant = digits.replace(/0+$/, '');
  const exponent = Number(match[5] ?? '0') - fraction.length + digits.length - significant.length;
  if (!Number.isSafeInteger(exponent)) return null;
  return `${match[1] === '-' ? '-' : ''}${significant}e${exponent}`;
}

/** Only admit a finite decimal that JSON Number storage can round-trip without
 * silently changing its mathematical decimal value. Handles legacy decimal
 * strings too, but never coerces hex, currency text, overflow or underflow. */
export function parseExactDecimal(text: string): number | null {
  const canonical = canonicalDecimal(text);
  if (canonical === null) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || canonicalDecimal(String(value)) !== canonical) return null;
  return value;
}
