import { describe, expect, it } from 'vitest';
import { createDemoData, DEMO_SESSION_KEY, isDemoActive, setDemoActive } from './demo';
import { needsAiFill } from './defaults';
import { createExampleDataFile } from './storage/fileStorage';

function storageMemory(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
    clear: () => {
      values.clear();
    },
    key: (index) => [...values.keys()][index] ?? null,
  };
}

describe('read-only demo boundaries', () => {
  it('uses only a single app-scoped session key, preserving sibling keys', () => {
    const storage = storageMemory();
    storage.setItem('filmerra:test', 'keep');
    expect(isDemoActive(storage)).toBe(false);
    expect(setDemoActive(true, storage)).toBe(true);
    expect(storage.getItem(DEMO_SESSION_KEY)).toBe('1');
    expect(isDemoActive(storage)).toBe(true);
    expect(setDemoActive(false, storage)).toBe(true);
    expect(storage.getItem(DEMO_SESSION_KEY)).toBeNull();
    expect(storage.getItem('filmerra:test')).toBe('keep');
    expect(storage.length).toBe(1);
  });
  it('fails closed when the marker cannot be persisted or verified', () => {
    expect(setDemoActive(true, null)).toBe(false);
    const storage = storageMemory();
    storage.setItem = () => {};
    expect(setDemoActive(true, storage)).toBe(false);
    expect(isDemoActive(storage)).toBe(false);
    expect(setDemoActive(false, null)).toBe(false);
  });
  it('sample data has illustrative sections and does not alter the editable example', () => {
    const demo = createDemoData();
    const original = createExampleDataFile();
    expect(demo.datasetId).not.toBe(original.datasetId);
    expect(demo.games.some((g) => g.backlogStatus === 'Completed')).toBe(true);
    expect(demo.games.some((g) => g.backlogStatus === 'Replay Later')).toBe(true);
    expect(
      demo.games.some(
        (g) => g.backlogStatus === 'Not Started' && g.playPriority === 'P1 — Must Play'
      )
    ).toBe(true);
    expect(demo.games.some(needsAiFill)).toBe(true);
    demo.games[0].name = 'mutated sample';
    expect(createDemoData().games[0].name).toBe(original.games[0].name);
    expect(createExampleDataFile().games).toEqual(original.games);
  });
});
