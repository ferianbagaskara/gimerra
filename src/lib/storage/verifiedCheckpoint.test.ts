import { describe, expect, it } from 'vitest';
import { hasVerifiedFileCheckpoint, parseDraftMeta } from './fileStorage';
import { createEmptyDataFile } from '../defaults';
import type { DraftMeta } from '../../types/game';

describe('saved checkpoint admission', () => {
  const data = createEmptyDataFile();
  const meta: DraftMeta = { fileName: 'saved.json', updatedAt: '2026-12-31', hasDiskTarget: true,
    hasUnsavedDiskChanges: false, lastDiskModified: 12, lastDiskSize: 500, lastDiskContentHash: 'deadbeef',
    datasetId: data.datasetId, revision: data.revision };
  it('accepts a complete previously verified file checkpoint without demanding new flags', () => {
    expect(hasVerifiedFileCheckpoint(meta, data)).toBe(true);
  });
  for (const patch of [{ hasUnsavedDiskChanges: undefined }, { hasUnsavedDiskChanges: 'false' },
    { hasDiskTarget: 'yes' }, { lastDiskContentHash: null }, { lastDiskSize: null },
    { datasetId: undefined }, { revision: -1 }, { migratedFromLocalStorage: true }]) {
    it(`protects unknown checkpoint ${JSON.stringify(patch)}`, () => {
      expect(hasVerifiedFileCheckpoint({ ...meta, ...patch } as DraftMeta, data)).toBe(false);
    });
  }
  it('does not coerce legacy missing or string flags into a verified clean copy', () => {
    expect(parseDraftMeta(JSON.stringify({hasDiskTarget:true}), 'old.json').hasUnsavedDiskChanges).toBe(true);
    expect(parseDraftMeta(JSON.stringify({hasDiskTarget:'yes',hasUnsavedDiskChanges:false}), 'old.json').hasDiskTarget).toBe(false);
  });
});
