import { describe, expect, it } from 'vitest';
import { canAdvanceRevision, nextRevision } from './revision';

describe('safe file revision advance', () => {
  it('admits the last representable revision exactly once', () => {
    expect(nextRevision(0)).toBe(1);
    expect(nextRevision(2, 5)).toBe(6);
    expect(nextRevision(Number.MAX_SAFE_INTEGER - 1)).toBe(Number.MAX_SAFE_INTEGER);
    expect(canAdvanceRevision(Number.MAX_SAFE_INTEGER)).toBe(false);
    expect(nextRevision(Number.MAX_SAFE_INTEGER)).toBeNull();
  });
  it.each([-1, NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1])('fails closed for invalid revision %s', revision => {
    expect(canAdvanceRevision(revision)).toBe(false);
    expect(nextRevision(revision, 3)).toBeNull();
    expect(nextRevision(3, revision)).toBeNull();
  });
});
