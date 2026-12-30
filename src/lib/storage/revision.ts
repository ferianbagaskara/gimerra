/** JSON revisions must remain non-negative safe integers. A terminal revision
 * can still be opened, read, backed up and recovered, but never advanced. */
export function canAdvanceRevision(revision: number): boolean {
  return Number.isSafeInteger(revision) && revision >= 0 && revision < Number.MAX_SAFE_INTEGER;
}

export function nextRevision(current: number, proposed = current): number | null {
  if (!canAdvanceRevision(current) || !canAdvanceRevision(proposed)) return null;
  return Math.max(current, proposed) + 1;
}
