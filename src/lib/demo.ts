import { systemTheme } from './theme';
import type { GimerraDataFile, Language, ThemeMode } from '../types/game';
import { createExampleDataFile } from './storage/fileStorage';
import {
  safeGetLocalItem,
  safeGetSessionItem,
  safeSetSessionItem,
  safeRemoveSessionItem,
  STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
} from './storage/safeStorage';

export const DEMO_SESSION_KEY = 'gimerra:demo-preview';

export interface DemoPreferences {
  theme: ThemeMode;
  themeExplicit: boolean;
  language: Language;
  hidePrices: boolean;
}

export function isDemoActive(storage?: Storage | null): boolean {
  const result = safeGetSessionItem(DEMO_SESSION_KEY, storage);
  return result.ok && result.value === '1';
}

export function setDemoActive(active: boolean, storage?: Storage | null): boolean {
  const result = active
    ? safeSetSessionItem(DEMO_SESSION_KEY, '1', storage)
    : safeRemoveSessionItem(DEMO_SESSION_KEY, storage);
  const readback = safeGetSessionItem(DEMO_SESSION_KEY, storage);
  return result.ok && readback.ok && readback.value === (active ? '1' : null);
}

// Read only preference keys, not draft metadata and not the migration/probe path.
export function readDemoPreferences(): DemoPreferences {
  const savedTheme = safeGetLocalItem(STORAGE_KEYS.THEME).value ?? safeGetLocalItem(LEGACY_STORAGE_KEYS.THEME).value;
  const themeExplicit = savedTheme === 'dark' || savedTheme === 'light';
  return {
    theme: themeExplicit ? savedTheme : systemTheme(),
    themeExplicit,
    language: safeGetLocalItem(STORAGE_KEYS.LANGUAGE).value === 'id' ? 'id' : 'en',
    hidePrices: safeGetLocalItem(STORAGE_KEYS.HIDE_PRICES).value === 'true',
  };
}

export function createDemoData(): GimerraDataFile {
  const sample = createExampleDataFile();
  return {
    ...sample,
    datasetId: 'ds_gimerra_readonly_demo',
    games: [
      ...sample.games,
      {
        id: 'demo_05',
        name: 'Hollow Knight',
        backlogStatus: 'Not Started',
        myRating: 'N/A — Not Started',
        boughtPrice: 119999,
        playPriority: 'P1 — Must Play',
        gameplayExperience: 'Challenging & Skill-Based',
        category: ['Metroidvania', 'Adventure'],
        gameStore: 'Steam',
        addedAt: '2026-12-10',
        updatedAt: '2026-12-10',
      },
      {
        id: 'demo_06',
        name: 'Portal 2',
        backlogStatus: 'Completed',
        myRating: 'S — Best',
        boughtPrice: 45999,
        playPriority: 'P2 — High',
        gameplayExperience: 'Tactical & Strategic',
        category: ['Puzzle', 'Co-op'],
        gameStore: 'Steam',
        addedAt: '2026-11-02',
        updatedAt: '2026-12-12',
      },
      {
        id: 'demo_07',
        name: 'Journey',
        backlogStatus: 'Replay Later',
        myRating: 'A — Great',
        boughtPrice: 0,
        playPriority: 'P3 — Medium',
        gameplayExperience: 'Relaxing & Cozy',
        category: ['Adventure'],
        gameStore: 'EGS',
        addedAt: '2026-10-02',
        updatedAt: '2026-12-14',
      },
    ],
  };
}
