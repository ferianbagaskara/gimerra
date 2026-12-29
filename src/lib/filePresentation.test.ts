import { describe, expect, it } from 'vitest';
import { getFilePresentation } from './filePresentation';
import type { SaveStatus } from '../types/game';

const presentation = (
  saveStatus: SaveStatus,
  hasFileHandle: boolean,
  draftPersisted: boolean,
  permissionLost = false,
  workingCopyConflict = false
) =>
  getFilePresentation({
    saveStatus,
    hasFileHandle,
    draftPersisted,
    permissionLost,
    workingCopyConflict,
  });

describe('plain language file status', () => {
  it('only reports saved to disk for a verified linked clean copy', () => {
    expect(presentation('saved', true, true).label).toBe('savedToDisk');
    expect(presentation('saved', false, true).detail).toBe('browserCopyDetail');
    expect(presentation('saved', true, false).label).toBe('temporaryCopy');
  });
  it('reports durable browser drafts without implying a JSON backup', () => {
    expect(presentation('local-draft', false, true).detail).toBe('browserCopyDetail');
    expect(presentation('local-draft', true, true).detail).toBe('linkedCopyDetail');
  });
  it('distinguishes unsaved linked and detached recovered copies', () => {
    expect(presentation('unsaved', true, true).detail).toBe('linkedCopyDetail');
    expect(presentation('unsaved', false, true).detail).toBe('browserCopyDetail');
    expect(presentation('unsaved', false, false).label).toBe('temporaryCopy');
    expect(presentation('local-draft', false, false).label).toBe('temporaryCopy');
  });
  it('does not let ordinary copy status mask conflict, permission, or pending writes', () => {
    expect(presentation('saved', true, true, true).detail).toBe('permissionLostTitle');
    expect(presentation('local-draft', false, false, false, true).detail).toBe('idbConflictTitle');
    expect(presentation('conflict', true, true).status).toBe('conflict');
    expect(presentation('saving', true, false).label).toBe('saving');
  });
});
