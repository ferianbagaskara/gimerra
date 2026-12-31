import { describe, expect, it, vi } from 'vitest';
import { AI_SYNC_PENDING_KEY, canonicalAiSyncDocument, fingerprintDocument, createMemoryExport, isPendingAiSyncRecord, assertMemorySource, type PendingAiSyncRecord } from '../aiSync/pendingSession';
import { buildAiSyncExportPayload, buildLlmSyncPrompt } from '../aiSync/promptBuilder';
import { computeAiSyncDiff } from '../aiSync/diffEngine';
import { applyApprovedFills } from '../aiSync/applyMerge';
import { createEmptyDataFile } from '../defaults';
import {
  handleDeploymentAssetFailure,
  isDeploymentAssetError,
} from '../startup/assetRecovery';
import type { DiskSnapshot, ExternalConflictState, GimerraDataFile } from '../../types/game';
import {
  clearWorkingCopy,
  computeContentHash,
  createNewJsonFile,
  openJsonFile,
  requireFileWritePermission,
  verifyOpenedFileStillCurrent,
  ExternalFileConflictError,
  IncompatibleDocumentError,
  loadWorkingCopy,
  parseAndMigrateGimerraDocument,
  PermissionLostError,
  saveWorkingCopy,
  writeToFileHandle,
  type FsaFileHandle,
  type FsaPermissionState,
} from './fileStorage';
import {
  MAX_JSON_BYTES,
  parseJsonStrictNoDuplicateKeys,
  readFileTextStrictUtf8,
} from './jsonSafety';
import {
  clearGimerraStorageOnly,
  readValidatedPreferences,
  SESSION_KEYS,
  STORAGE_KEYS,
} from './safeStorage';
import { DiskSaveCoordinator } from './saveCoordinator';
import {
  clearWorkingCopyAtomic,
  clearRecoveryInDb,
  preserveRecoveryInDb,
  canReuseCleanFileSession,
  matchesWorkingCopyVersion,
  GIMERRA_STORE_NAME,
  loadAndMigrateWorkingCopy,
  resumeAiSyncExport,
  verifyAiSyncExport,
  updateWorkingCopyMetaAtomic,
  writeWorkingCopyAtomic,
} from './workingCopyDb';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function createBlockedStorage(): Storage {
  const err = () => new Error('SecurityError: The operation is insecure.');
  return {
    get length(): number {
      throw err();
    },
    clear() {
      throw err();
    },
    getItem() {
      throw err();
    },
    key() {
      throw err();
    },
    removeItem() {
      throw err();
    },
    setItem() {
      throw err();
    },
  };
}

function makeSampleData(name = 'Hollow Knight', price = 165999): GimerraDataFile {
  const base = createEmptyDataFile();
  return {
    ...base,
    games: [
      {
        id: 'gm_test_1',
        name,
        backlogStatus: 'Playing',
        myRating: 'S — Best',
        boughtPrice: price,
        playPriority: 'P1 — Must Play',
        gameplayExperience: 'Challenging',
        category: ['Metroidvania'],
        gameStore: 'Steam',
        addedAt: '2026-12-01',
        updatedAt: '2026-12-20',
      },
    ],
  };
}

function createFakeFileHandle(options: {
  initialText: string;
  name?: string;
  lastModified?: number;
  permission?: FsaPermissionState;
  requestPermissionResult?: FsaPermissionState;
  onWriteStart?: () => void;
  onWriteEnd?: () => void;
  onAfterWriteBeforeClose?: () => void;
  getFileErrorOnCall?: number;
  writeError?: Error;
  corruptReadbackText?: string;
  writeDelayMs?: number;
}) {
  let content = options.initialText;
  let lastModified = options.lastModified ?? 1000;
  let permission: FsaPermissionState = options.permission ?? 'granted';
  let writeCount = 0;
  let getFileCalls = 0;
  let currentConcurrency = 0;
  let maxConcurrency = 0;
  let aborted = false;
  let closed = false;
  let lastCreateWritableOptions: { keepExistingData?: boolean } | undefined;
  const writes: string[] = [];
  const encoder = new TextEncoder();

  const handle: FsaFileHandle = {
    name: options.name ?? 'gimerra-data.json',
    async getFile() {
      getFileCalls += 1;
      if (options.getFileErrorOnCall && getFileCalls === options.getFileErrorOnCall) {
        throw new Error('I/O read error while checking baseline');
      }
      const current =
        closed && options.corruptReadbackText !== undefined
          ? options.corruptReadbackText
          : content;
      const bytes = encoder.encode(current);
      const mod = lastModified;
      return {
        name: handle.name,
        size: bytes.byteLength,
        lastModified: mod,
        async arrayBuffer() {
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        },
        async text() {
          return current;
        },
      } as unknown as File;
    },
    async queryPermission() {
      return permission;
    },
    async requestPermission() {
      permission = options.requestPermissionResult ?? permission;
      return permission;
    },
    async createWritable(opts?: { keepExistingData?: boolean }) {
      lastCreateWritableOptions = opts;
      let buffer = '';
      closed = false;
      return {
        async write(data: string) {
          buffer = data;
          options.onAfterWriteBeforeClose?.();
        },
        async close() {
          if (options.writeError) {
            throw options.writeError;
          }
          currentConcurrency += 1;
          maxConcurrency = Math.max(maxConcurrency, currentConcurrency);
          writeCount += 1;
          options.onWriteStart?.();
          if (options.writeDelayMs) {
            await new Promise((resolve) => setTimeout(resolve, options.writeDelayMs));
          }
          content = buffer;
          lastModified += 100;
          writes.push(buffer);
          closed = true;
          currentConcurrency -= 1;
          options.onWriteEnd?.();
        },
        async abort() {
          aborted = true;
          buffer = '';
        },
      };
    },
  };

  return {
    handle,
    getContent: () => content,
    wasAborted: () => aborted,
    setExternalContent: (next: string, nextMod = lastModified + 500) => {
      content = next;
      lastModified = nextMod;
    },
    setPermission: (next: FsaPermissionState) => {
      permission = next;
    },
    getStats: () => ({ writeCount, maxConcurrency, writes, getFileCalls, lastCreateWritableOptions }),
  };
}

function createFakeIdbFactory(options?: {
  failPutKey?: string;
  failPutCallNumber?: { key: string; call: number };
  hangOpen?: boolean;
}) {
  const stores = new Map<string, Map<string, unknown>>();
  const putCounts = new Map<string, number>();

  const clone = <T,>(value: T): T =>
    value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

  const factory = {
    open(_name: string) {
      const req = {
        result: null as unknown as IDBDatabase,
        error: null as DOMException | null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };

      queueMicrotask(() => {
        if (options?.hangOpen) return;
        const db = {
          objectStoreNames: {
            contains: (storeName: string) => stores.has(storeName),
          },
          createObjectStore: (storeName: string) => {
            if (!stores.has(storeName)) stores.set(storeName, new Map());
          },
          close: () => undefined,
          transaction: (storeName: string) => {
            if (!stores.has(storeName)) stores.set(storeName, new Map());
            const liveStore = stores.get(storeName)!;
            const snapshot = new Map(liveStore);
            let aborted = false;
            let pending = 0;
            let scheduledFinish = false;

            const tx = {
              error: null as DOMException | null,
              oncomplete: null as (() => void) | null,
              onerror: null as (() => void) | null,
              onabort: null as (() => void) | null,
              abort() {
                aborted = true;
                // Restore snapshot on abort (atomic rollback).
                stores.set(storeName, snapshot);
                queueMicrotask(() => tx.onabort?.());
              },
              objectStore: () => ({
                get(key: string) {
                  pending += 1;
                  const getReq = {
                    result: undefined as unknown,
                    error: null as DOMException | null,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => {
                    if (aborted) return;
                    getReq.result = clone(liveStore.get(key));
                    getReq.onsuccess?.();
                    pending -= 1;
                    finishIfIdle();
                  });
                  return getReq;
                },
                put(value: { id: string }) {
                  pending += 1;
                  const putReq = {
                    result: value.id,
                    error: null as Error | null,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => {
                    if (aborted) return;
                    const count = (putCounts.get(value.id) ?? 0) + 1;
                    putCounts.set(value.id, count);
                    const failByCall =
                      options?.failPutCallNumber &&
                      options.failPutCallNumber.key === value.id &&
                      options.failPutCallNumber.call === count;
                    if ((options?.failPutKey && value.id === options.failPutKey) || failByCall) {
                      aborted = true;
                      stores.set(storeName, snapshot);
                      putReq.error = new Error(`Simulated put failure for ${value.id}`);
                      tx.error = putReq.error as unknown as DOMException;
                      putReq.onerror?.();
                      tx.onabort?.();
                      return;
                    }
                    liveStore.set(value.id, clone(value));
                    putReq.onsuccess?.();
                    pending -= 1;
                    finishIfIdle();
                  });
                  return putReq;
                },
                delete(key: string) {
                  pending += 1;
                  const delReq = {
                    error: null as DOMException | null,
                    onsuccess: null as (() => void) | null,
                    onerror: null as (() => void) | null,
                  };
                  queueMicrotask(() => {
                    if (aborted) return;
                    liveStore.delete(key);
                    delReq.onsuccess?.();
                    pending -= 1;
                    finishIfIdle();
                  });
                  return delReq;
                },
              }),
            };

            function finishIfIdle() {
              if (aborted || pending > 0 || scheduledFinish) return;
              scheduledFinish = true;
              queueMicrotask(() => {
                if (!aborted && pending === 0) tx.oncomplete?.();
              });
            }

            return tx as unknown as IDBTransaction;
          },
        } as unknown as IDBDatabase;

        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });

      return req as unknown as IDBOpenDBRequest;
    },
    deleteDatabase() {
      stores.clear();
      const delReq = {
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => delReq.onsuccess?.());
      return delReq as unknown as IDBOpenDBRequest;
    },
  };

  return {
    factory: factory as unknown as IDBFactory,
    getRecord: (key: string) => stores.get(GIMERRA_STORE_NAME)?.get(key) as unknown,
    setRecord: (key: string, value: unknown) => stores.get(GIMERRA_STORE_NAME)?.set(key, clone(value)),
  };
}

describe('strict JSON safety', () => {
  it('rejects duplicate object keys including unicode-escaped duplicates', () => {
    expect(() => parseJsonStrictNoDuplicateKeys('{"a":1,"a":2}')).toThrow(/Duplicate JSON key/i);
    expect(() => parseJsonStrictNoDuplicateKeys('{"a":1,"\\u0061":2}')).toThrow(
      /Duplicate JSON key/i
    );
    expect(() =>
      parseJsonStrictNoDuplicateKeys('{"nested":{"x":1,"x":2}}')
    ).toThrow(/Duplicate JSON key/i);
  });

  it('rejects oversized JSON payloads above 10 MiB limit', () => {
    const oversized = `"${'x'.repeat(MAX_JSON_BYTES + 10)}"`;
    expect(() => parseJsonStrictNoDuplicateKeys(oversized)).toThrow(/safety limit/i);
  });

  it('rejects dangerous keys (including unicode-escaped), oversized blobs before read, and malformed UTF-8', async () => {
    expect(() => parseJsonStrictNoDuplicateKeys('{"__proto__":{"polluted":true}}')).toThrow(
      /Dangerous JSON key/i
    );
    expect(() =>
      parseJsonStrictNoDuplicateKeys('{"\\u005f\\u005fproto\\u005f\\u005f":{}}')
    ).toThrow(/Dangerous JSON key/i);
    expect(() => parseJsonStrictNoDuplicateKeys('{"nested":{"constructor":{}}}')).toThrow(
      /Dangerous JSON key/i
    );
    expect(() => parseJsonStrictNoDuplicateKeys('{"prototype":{}}')).toThrow(
      /Dangerous JSON key/i
    );

    const arrayBufferSpy = vi.fn(async () => new ArrayBuffer(0));
    const hugeBlob = {
      size: MAX_JSON_BYTES + 1,
      arrayBuffer: arrayBufferSpy,
    } as unknown as Blob;
    await expect(readFileTextStrictUtf8(hugeBlob)).rejects.toThrow(/safety limit/i);
    expect(arrayBufferSpy).not.toHaveBeenCalled();

    const invalidUtf8 = new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]);
    const badBlob = new Blob([invalidUtf8], { type: 'application/json' });
    await expect(readFileTextStrictUtf8(badBlob)).rejects.toThrow(/Invalid UTF-8/i);
  });

  it('rejects invalid canonical v1 fields without silently normalizing them', () => {
    const sample = makeSampleData('Strict Game', 10000);
    const badStatus = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], backlogStatus: 'BogusStatus' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badStatus)).toThrow(/Invalid backlogStatus/i);

    const badRating = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], myRating: 'Z — Unknown' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badRating)).toThrow(/Invalid myRating/i);

    const badPriority = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], playPriority: 'P9 — Nope' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badPriority)).toThrow(/Invalid playPriority/i);

    const badPrice = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], boughtPrice: -10 }],
    });
    expect(() => parseAndMigrateGimerraDocument(badPrice)).toThrow(/Invalid boughtPrice/i);

    const badCurrency = JSON.stringify({
      ...sample,
      settings: { currency: 'BTC' },
    });
    expect(() => parseAndMigrateGimerraDocument(badCurrency)).toThrow(/Invalid settings\.currency/i);

    const legacyPriority = JSON.stringify({
      ...sample,
      games: [{ ...sample.games[0], playPriority: 'S — Must Play' }],
    });
    const migrated = parseAndMigrateGimerraDocument(legacyPriority);
    expect(migrated.migratedFrom).toBe('v1-legacy-fields');
    expect(migrated.data.games[0].playPriority).toBe('P1 — Must Play');
  });

  it('rejects duplicate game IDs and missing IDs in v1 schema parsing', () => {
    const sample = makeSampleData('Game One');
    const dupDoc = JSON.stringify({
      ...sample,
      games: [sample.games[0], { ...sample.games[0], name: 'Game Two' }],
    });
    expect(() => parseAndMigrateGimerraDocument(dupDoc)).toThrow(/Duplicate game id/i);

    const badV1 = JSON.stringify({
      schemaVersion: 1,
      vocabularies: { stores: ['N/A'], experiences: [], categories: [] },
      games: [{ name: 'No ID Game', backlogStatus: 'Not Started' }],
    });
    expect(() => parseAndMigrateGimerraDocument(badV1)).toThrow(IncompatibleDocumentError);
  });
});

describe('safe storage & preference validation', () => {
  it('handles blocked localStorage gracefully without throwing', () => {
    const blocked = createBlockedStorage();
    const prefs = readValidatedPreferences(blocked);
    expect(prefs.storageBlocked).toBe(true);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
    expect(prefs.activeTab).toBe('overview');
    expect(prefs.storageError).toContain('SecurityError');

    const loadRes = loadWorkingCopy(blocked);
    expect(loadRes.kind).toBe('storage-blocked');
  });

  it('repairs invalid Gimerra preference values (including activeTab) without touching sibling keys', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.THEME]: 'neon-purple',
      [STORAGE_KEYS.LANGUAGE]: 'fr',
      [STORAGE_KEYS.HIDE_PRICES]: 'maybe',
      [STORAGE_KEYS.ACTIVE_TAB]: 'settings',
      'finans:theme': 'dark',
      'finans:currency': 'IDR',
    });

    const prefs = readValidatedPreferences(storage);
    expect(prefs.storageBlocked).toBe(false);
    expect(prefs.theme).toBe('light');
    expect(prefs.language).toBe('en');
    expect(prefs.hidePrices).toBe(false);
    expect(prefs.activeTab).toBe('overview');
    expect(prefs.repairedKeys).toHaveLength(4);

    expect(storage.getItem(STORAGE_KEYS.ACTIVE_TAB)).toBe('overview');
    expect(storage.getItem('finans:theme')).toBe('dark');
    expect(storage.getItem('finans:currency')).toBe('IDR');
  });

  it('scopes cleanup strictly to gimerra:* and legacy gimme:* and leaves sibling keys untouched', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: '{"schemaVersion":1}',
      [STORAGE_KEYS.DRAFT_META]: '{"fileName":"gimerra-data.json"}',
      [STORAGE_KEYS.DRAFT_FILENAME]: 'gimerra-data.json',
      [STORAGE_KEYS.RECOVERY_BACKUP]: '{"rawText":"{bad"}',
      [STORAGE_KEYS.THEME]: 'dark',
      'gimme:theme': 'light',
      'gimme:draftData': '{"schemaVersion":1}',
      'finans:accounts': '[{"id":"a1"}]',
      other_app_key: 'keep-me',
    });

    clearWorkingCopy(storage);
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBe('dark');
    expect(storage.getItem('finans:accounts')).toBe('[{"id":"a1"}]');

    const cleared = clearGimerraStorageOnly(storage);
    expect(cleared.error).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.THEME)).toBeNull();
    expect(storage.getItem('gimme:theme')).toBeNull();
    expect(storage.getItem('finans:accounts')).toBe('[{"id":"a1"}]');
    expect(storage.getItem('other_app_key')).toBe('keep-me');
  });
});

describe('IndexedDB working copy & verified legacy migration', () => {
  it('supports atomic compare-and-swap versioning and preserves previous snapshot', async () => {
    const fakeIdb = createFakeIdbFactory();
    const data1 = makeSampleData('First Game', 10000);
    const data2 = makeSampleData('Second Game', 20000);
    const meta = {
      fileName: 'gimerra-data.json',
      updatedAt: '2026-12-26T00:00:00.000Z',
      hasDiskTarget: false,
      hasUnsavedDiskChanges: false,
      lastDiskModified: null,
      lastDiskSize: null,
      lastDiskContentHash: null,
    };

    const w1 = await writeWorkingCopyAtomic(data1, meta, 0, { idbFactory: fakeIdb.factory });
    expect(w1.ok).toBe(true);
    expect(w1.version).toBe(1);

    // Stale CAS write (expectedVersion 0 when active is 1) MUST abort cleanly.
    const stale = await writeWorkingCopyAtomic(data2, meta, 0, { idbFactory: fakeIdb.factory });
    expect(stale.ok).toBe(false);
    expect(stale.conflict).toBe(true);
    expect(stale.currentVersion).toBe(1);

    // Matching CAS write succeeds and moves active -> previous.
    const w2 = await writeWorkingCopyAtomic(data2, meta, 1, { idbFactory: fakeIdb.factory });
    expect(w2.ok).toBe(true);
    expect(w2.version).toBe(2);

    const prev = fakeIdb.getRecord('previous') as { version: number; data: GimerraDataFile };
    expect(prev.version).toBe(1);
    expect(prev.data.games[0].name).toBe('First Game');
  });

  it('backs up and verifies legacy gimme:* draft before migrating, and NEVER deletes originals or sibling keys', async () => {
    const fakeIdb = createFakeIdbFactory();
    const legacySample = makeSampleData('Hades II', 250000);
    const legacyRaw = JSON.stringify(legacySample);
    const storage = createMemoryStorage({
      'gimme:draftData': legacyRaw,
      'gimme:draftFileName': 'legacy-games.json',
      'finans:data': '{"safe":true}',
    });

    const loaded = await loadAndMigrateWorkingCopy({
      idbFactory: fakeIdb.factory,
      localStorage: storage,
    });
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.fileName).toBe('legacy-games.json');
      expect(loaded.data.games[0].name).toBe('Hades II');
      expect(loaded.migratedFrom).toContain('legacy gimme localStorage');
    }

    // Original keys & sibling keys are untouched.
    expect(storage.getItem('gimme:draftData')).toBe(legacyRaw);
    expect(storage.getItem('finans:data')).toBe('{"safe":true}');

    // Verified backup exists in IndexedDB.
    const backup = fakeIdb.getRecord('legacy-migration-backup') as {
      rawText: string;
      migratedAt: string | null;
    };
    expect(backup.rawText).toBe(legacyRaw);
    expect(backup.migratedAt).not.toBeNull();
  });

  it('supports atomic meta-only update and atomic CAS clear preserving previous rawText', async () => {
    const fakeIdb = createFakeIdbFactory();
    const data1 = { ...makeSampleData('Meta Game', 10000), revision: 1 };
    const data2 = { ...makeSampleData('Newer Game', 20000), revision: 2 };
    const meta = {
      fileName: 'gimerra-data.json',
      updatedAt: '2026-12-26T00:00:00.000Z',
      hasDiskTarget: true,
      hasUnsavedDiskChanges: true,
      lastDiskModified: null,
      lastDiskSize: null,
      lastDiskContentHash: null,
    };

    const w1 = await writeWorkingCopyAtomic(data1, meta, 0, { idbFactory: fakeIdb.factory });
    expect(w1.ok).toBe(true);
    const w2 = await writeWorkingCopyAtomic(data2, meta, w1.version!, { idbFactory: fakeIdb.factory });
    expect(w2.ok).toBe(true);

    // Delayed meta update for older rev 1 MUST fail closed and NOT overwrite rev 2.
    const staleMeta = await updateWorkingCopyMetaAtomic(
      w1.version!,
      data1.datasetId,
      data1.revision,
      { hasUnsavedDiskChanges: false },
      { idbFactory: fakeIdb.factory }
    );
    expect(staleMeta.ok).toBe(false);
    expect(staleMeta.conflict).toBe(true);

    const activeAfterStale = fakeIdb.getRecord('active') as { data: GimerraDataFile; rawText: string };
    expect(activeAfterStale.data.revision).toBe(2);
    expect(activeAfterStale.rawText).toContain('Newer Game');

    // Matching meta update updates only metadata and keeps rawText intact.
    const okMeta = await updateWorkingCopyMetaAtomic(
      w2.version!,
      data2.datasetId,
      data2.revision,
      { hasUnsavedDiskChanges: false, lastDiskContentHash: 'deadbeef' },
      { idbFactory: fakeIdb.factory }
    );
    expect(okMeta.ok).toBe(true);
    const activeAfterMeta = fakeIdb.getRecord('active') as {
      data: GimerraDataFile;
      meta: { hasUnsavedDiskChanges: boolean; lastDiskContentHash: string };
    };
    expect(activeAfterMeta.meta.hasUnsavedDiskChanges).toBe(false);
    expect(activeAfterMeta.meta.lastDiskContentHash).toBe('deadbeef');
    expect(activeAfterMeta.data.revision).toBe(2);

    // Stale CAS clear MUST abort and leave active untouched.
    const staleClear = await clearWorkingCopyAtomic(w1.version!, { idbFactory: fakeIdb.factory });
    expect(staleClear.ok).toBe(false);
    expect(staleClear.conflict).toBe(true);
    expect(fakeIdb.getRecord('active')).toBeDefined();

    // Matching CAS clear deletes active and preserves previous rawText.
    const okClear = await clearWorkingCopyAtomic(okMeta.version!, { idbFactory: fakeIdb.factory });
    expect(okClear.ok).toBe(true);
    expect(fakeIdb.getRecord('active')).toBeUndefined();
    const prev = fakeIdb.getRecord('previous') as { rawText: string };
    expect(prev.rawText).toContain('Newer Game');
  });

  it('recovers gracefully if IDB open times out or migration marker write fails', async () => {
    const hangingIdb = createFakeIdbFactory({ hangOpen: true });
    const blockedRes = await loadAndMigrateWorkingCopy({
      idbFactory: hangingIdb.factory,
      localStorage: createMemoryStorage(),
      openTimeoutMs: 40,
    });
    expect(blockedRes.kind).toBe('storage-blocked');

    // Fail the 2nd put to legacy-migration-backup (completion marker write).
    const markerFailIdb = createFakeIdbFactory({
      failPutCallNumber: { key: 'legacy-migration-backup', call: 2 },
    });
    const legacyRaw = JSON.stringify(makeSampleData('Marker Game', 5000));
    const storage = createMemoryStorage({ [STORAGE_KEYS.DRAFT_DATA]: legacyRaw });
    const res = await loadAndMigrateWorkingCopy({
      idbFactory: markerFailIdb.factory,
      localStorage: storage,
    });
    expect(res.kind).toBe('loaded');
    if (res.kind === 'loaded') {
      expect(res.data.games[0].name).toBe('Marker Game');
      expect(res.storageError).toContain('migration marker failed');
    }
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(legacyRaw);
  });

  it('stops migration immediately if legacy backup write fails', async () => {
    const failingIdb = createFakeIdbFactory({ failPutKey: 'legacy-migration-backup' });
    const legacyRaw = JSON.stringify(makeSampleData('Safe Game', 1000));
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: legacyRaw,
    });

    const result = await loadAndMigrateWorkingCopy({
      idbFactory: failingIdb.factory,
      localStorage: storage,
    });
    expect(result.kind).toBe('migration-failed');
    expect(failingIdb.getRecord('active')).toBeUndefined();
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(legacyRaw);
  });
});

describe('corrupted documents & legacy schema migration', () => {
  it('preserves corrupted JSON raw text intact for recovery', () => {
    const corrupted = '{"schemaVersion":1,"games":[{"name":"Truncated"';
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: corrupted,
      [STORAGE_KEYS.DRAFT_FILENAME]: 'broken-library.json',
      'finans:data': '{"safe":true}',
    });

    const result = loadWorkingCopy(storage);
    expect(result.kind).toBe('corrupted');
    if (result.kind === 'corrupted') {
      expect(result.preserved.reason).toBe('corrupted_json');
      expect(result.preserved.rawText).toBe(corrupted);
    }
    expect(storage.getItem(STORAGE_KEYS.DRAFT_DATA)).toBe(corrupted);
    expect(storage.getItem('finans:data')).toBe('{"safe":true}');
  });

  it('preserves unsupported future schemaVersion documents without overwriting', () => {
    const futureDoc = JSON.stringify({ schemaVersion: 2, games: [], vocabularies: {} });
    const storage = createMemoryStorage({
      [STORAGE_KEYS.DRAFT_DATA]: futureDoc,
      [STORAGE_KEYS.DRAFT_FILENAME]: 'future.json',
    });

    const result = loadWorkingCopy(storage);
    expect(result.kind).toBe('corrupted');
    if (result.kind === 'corrupted') {
      expect(result.preserved.reason).toBe('unsupported_version');
    }
  });

  it('safely migrates unversioned legacy documents and backfills datasetId + revision', () => {
    const legacy = JSON.stringify({
      games: [
        {
          name: 'Hades',
          backlogStatus: 'Completed',
          myRating: 'S - Best',
          boughtPrice: '199000',
          playPriority: 'S - Must Play',
          gameplayExperience: 'Challenging',
          category: 'Roguelike',
          gameStore: 'Steam',
        },
        {
          name: 'OBS Studio',
          backlogStatus: 'N/A - Software',
          myRating: 'S - Best',
          boughtPrice: 0,
          playPriority: 'A - Highly Interested',
          gameplayExperience: 'Utility',
          category: ['Tools'],
          gameStore: 'Steam',
        },
      ],
    });

    const parsed = parseAndMigrateGimerraDocument(legacy);
    expect(parsed.migratedFrom).toBe('unversioned');
    expect(parsed.data.schemaVersion).toBe(1);
    expect(parsed.data.datasetId).toMatch(/^ds_/);
    expect(parsed.data.revision).toBe(0);
    expect(parsed.data.games[0].boughtPrice).toBe(199000);
    expect(parsed.data.games[0].playPriority).toBe('P1 — Must Play');
    expect(parsed.data.games[1].myRating).toBe('N/A — Software');
    expect(parsed.data.games[1].playPriority).toBe('N/A — Software');
  });

  it('recovers interrupted saves by flagging hasUnsavedDiskChanges on load', () => {
    const storage = createMemoryStorage();
    const data = makeSampleData('Celeste', 90000);
    saveWorkingCopy(
      data,
      {
        fileName: 'gimerra-data.json',
        updatedAt: '2026-12-25T00:00:00.000Z',
        hasDiskTarget: true,
        hasUnsavedDiskChanges: true,
        lastDiskModified: 1000,
        lastDiskSize: 200,
        lastDiskContentHash: 'abcd1234',
      },
      storage
    );

    const loaded = loadWorkingCopy(storage);
    expect(loaded.kind).toBe('loaded');
    if (loaded.kind === 'loaded') {
      expect(loaded.meta.hasUnsavedDiskChanges).toBe(true);
    }
  });
});

describe('deployment asset-failure recovery', () => {
  it('detects script, link, preload, and dynamic import failures', () => {
    expect(isDeploymentAssetError({ type: 'vite:preloadError' })).toBe(true);
    expect(
      isDeploymentAssetError({
        targetTagName: 'SCRIPT',
        resourceUrl: 'https://example.com/assets/index-abc123.js',
      })
    ).toBe(true);
    expect(
      isDeploymentAssetError({
        targetTagName: 'IMG',
        resourceUrl: 'https://example.com/logo.png',
      })
    ).toBe(false);
  });

  it('reloads at most once when pending changes are recoverable', () => {
    const session = createMemoryStorage();
    const reload = vi.fn();

    expect(
      handleDeploymentAssetFailure({ storage: session, canSafeReload: () => true, reload })
    ).toEqual({ action: 'reloaded', reason: 'retry-once' });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(session.getItem(SESSION_KEYS.ASSET_RELOAD_ATTEMPTED)).toBe('1');

    expect(
      handleDeploymentAssetFailure({ storage: session, canSafeReload: () => true, reload })
    ).toEqual({ action: 'show-fallback', reason: 'already-retried' });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does NOT auto-reload when pending changes are not recoverable', () => {
    const session = createMemoryStorage();
    const reload = vi.fn();
    expect(
      handleDeploymentAssetFailure({ storage: session, canSafeReload: () => false, reload })
    ).toEqual({ action: 'show-fallback', reason: 'unrecoverable-changes' });
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('hardened direct-file saving', () => {
  it('fails closed when baseline reread throws a non-permission error', async () => {
    const initialText = JSON.stringify(makeSampleData('Baseline', 1000));
    const fake = createFakeFileHandle({ initialText, getFileErrorOnCall: 1 });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };

    await expect(
      writeToFileHandle(fake.handle, makeSampleData('Updated', 2000), {
        expectedSnapshot: snapshot,
      })
    ).rejects.toThrow(/pre-write/i);
    expect(fake.getContent()).toBe(initialText);
  });

  it('aborts staged write if disk file mutates between write and close', async () => {
    const initialText = JSON.stringify(makeSampleData('Initial', 1000));
    const externalText = JSON.stringify(makeSampleData('External Race', 9999));
    let fakeRef: ReturnType<typeof createFakeFileHandle> | null = null;
    fakeRef = createFakeFileHandle({
      initialText,
      onAfterWriteBeforeClose: () => {
        fakeRef?.setExternalContent(externalText, 3000);
      },
    });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };

    await expect(
      writeToFileHandle(fakeRef.handle, makeSampleData('My Edit', 2000), {
        expectedSnapshot: snapshot,
      })
    ).rejects.toBeInstanceOf(ExternalFileConflictError);
    expect(fakeRef.wasAborted()).toBe(true);
    expect(fakeRef.getContent()).toBe(externalText);
  });

  it('fails truthfully when post-write disk readback does not match serialized JSON', async () => {
    const initialText = JSON.stringify(makeSampleData('Initial', 1000));
    const fake = createFakeFileHandle({
      initialText,
      corruptReadbackText: '{"corrupted":true}',
    });
    await expect(
      writeToFileHandle(fake.handle, makeSampleData('Saved?', 5000))
    ).rejects.toThrow(/verification failed/i);
  });

  it('detects permission loss and recovers after re-authorization', async () => {
    const initialData = makeSampleData('Original', 10000);
    const initialText = JSON.stringify(initialData);
    const fake = createFakeFileHandle({
      initialText,
      permission: 'prompt',
      requestPermissionResult: 'granted',
    });

    await expect(
      writeToFileHandle(fake.handle, makeSampleData('Blocked', 20000))
    ).rejects.toBeInstanceOf(PermissionLostError);

    const snapshot = await writeToFileHandle(fake.handle, makeSampleData('Recovered', 20000), {
      requestPermission: true,
    });
    expect(snapshot.contentHash).toBe(computeContentHash(fake.getContent()));
    expect(snapshot.rawText).toBe(fake.getContent());
  });

  it('serializes concurrent writes with max concurrency of 1 and persists latest state', async () => {
    const initialText = JSON.stringify(makeSampleData('V0', 0));
    const fake = createFakeFileHandle({ initialText, writeDelayMs: 25 });
    const savedNames: string[] = [];
    const coordinator = new DiskSaveCoordinator(
      {
        onSaving: vi.fn(),
        onSaved: (_snap, saved) => {
          savedNames.push(saved.games[0].name);
        },
        onConflict: vi.fn(),
        onPermissionLost: vi.fn(),
        onError: vi.fn(),
      },
      { debounceMs: 5 }
    );

    const initialSnapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };
    coordinator.resetSession(fake.handle, initialSnapshot);

    const p1 = coordinator.flushNow(makeSampleData('V1', 1));
    coordinator.scheduleSave(makeSampleData('V2', 2));
    coordinator.scheduleSave(makeSampleData('V3', 3));
    const pFinal = coordinator.flushNow(makeSampleData('V5', 5));

    expect(await Promise.all([p1, pFinal])).toEqual([true, true]);
    const stats = fake.getStats();
    expect(stats.maxConcurrency).toBe(1);
    expect(stats.writeCount).toBe(2);
    expect(fake.getContent()).toContain('"V5"');
    expect(savedNames).toEqual(['V5']);
  });

  it('refuses non-empty target at pre-write and pre-close and uses keepExistingData: false', async () => {
    const existing = createFakeFileHandle({ initialText: '{"already":"here"}\n' });
    await expect(
      writeToFileHandle(existing.handle, makeSampleData('New', 1000), {
        requireEmptyBaseline: true,
      })
    ).rejects.toThrow(/already contains data/i);
    expect(existing.getContent()).toBe('{"already":"here"}\n');

    let racingHandle: ReturnType<typeof createFakeFileHandle> | null = null;
    racingHandle = createFakeFileHandle({
      initialText: '',
      onAfterWriteBeforeClose: () => {
        racingHandle?.setExternalContent('{"raced":true}\n', 5000);
      },
    });
    await expect(
      writeToFileHandle(racingHandle.handle, makeSampleData('New', 1000), {
        requireEmptyBaseline: true,
      })
    ).rejects.toThrow(/already contains data/i);
    expect(racingHandle.wasAborted()).toBe(true);
    expect(racingHandle.getContent()).toBe('{"raced":true}\n');
    expect(racingHandle.getStats().lastCreateWritableOptions).toEqual({ keepExistingData: false });

    const prevWin = (globalThis as { window?: unknown }).window;
    const nonEmptyHandle = createFakeFileHandle({ initialText: '{"existing":1}' });
    (globalThis as { window?: unknown }).window = {
      showOpenFilePicker: async () => [nonEmptyHandle.handle],
      showSaveFilePicker: async () => nonEmptyHandle.handle,
    };
    try {
      await expect(createNewJsonFile(makeSampleData('New', 0))).rejects.toThrow(
        /already contains data/i
      );
      expect(nonEmptyHandle.getContent()).toBe('{"existing":1}');
    } finally {
      (globalThis as { window?: unknown }).window = prevWin;
    }
  });

  it('detects external file conflict and refuses silent overwrite until forced', async () => {
    const initialText = JSON.stringify(makeSampleData('Local Start', 50000));
    const fake = createFakeFileHandle({ initialText, lastModified: 1000 });
    const snapshot: DiskSnapshot = {
      lastModified: 1000,
      size: initialText.length,
      contentHash: computeContentHash(initialText),
      rawText: initialText,
    };
    const externalText = JSON.stringify(makeSampleData('External Edit', 75000));
    fake.setExternalContent(externalText, 2000);

    let capturedConflict: ExternalConflictState | null = null;
    const coordinator = new DiskSaveCoordinator(
      {
        onSaving: vi.fn(),
        onSaved: vi.fn(),
        onConflict: (c) => {
          capturedConflict = c;
        },
        onPermissionLost: vi.fn(),
        onError: vi.fn(),
      },
      { debounceMs: 5 }
    );
    coordinator.resetSession(fake.handle, snapshot);

    expect(await coordinator.flushNow(makeSampleData('My Edit', 60000))).toBe(false);
    expect(capturedConflict).not.toBeNull();
    expect(fake.getContent()).toBe(externalText);

    expect(
      await coordinator.flushNow(makeSampleData('My Edit', 60000), { forceOverwrite: true })
    ).toBe(true);
    expect(fake.getContent()).toContain('My Edit');
  });
});

describe('resumable AI Sync metadata and atomic apply', () => {
  const meta = {
    fileName: 'synthetic.json', updatedAt: '2026-12-26T00:00:00.000Z',
    hasDiskTarget: false, hasUnsavedDiskChanges: false,
    lastDiskModified: null, lastDiskSize: null, lastDiskContentHash: null,
  };
  const sample = () => {
    const data = makeSampleData();
    return {...data, games: data.games.map(game=>({...game, playPriority: '' as const, gameplayExperience: '', category: []}))};
  };

  it('fingerprints every validated field, but not object member order; exact memory source rejects changes', async () => {
    const data = sample();
    const canonical = canonicalAiSyncDocument(data);
    const reordered = Object.fromEntries(Object.entries(data).reverse()) as unknown as GimerraDataFile;
    expect(canonicalAiSyncDocument(reordered)).toBe(canonical);
    const digest = await fingerprintDocument(canonical);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    for (const changed of [
      {...data, exportedAt: data.exportedAt+'x'},
      {...data, settings:{currency:'USD' as const}},
      {...data, vocabularies:{...data.vocabularies, stores:[...data.vocabularies.stores,'Synthetic store']}},
      {...data, games:data.games.map(game=>({...game,boughtPrice:game.boughtPrice+1}))},
      {...data, games:data.games.map(game=>({...game,updatedAt:'2026-12-27'}))},
    ]) expect(await fingerprintDocument(canonicalAiSyncDocument(changed))).not.toBe(digest);
    const memory = await createMemoryExport(data);
    expect(memory.durable).toBe(false);
    expect(()=>assertMemorySource(reordered,memory)).not.toThrow();
    expect(()=>assertMemorySource({...data,revision:data.revision+1},memory)).toThrow(/library changed/i);
  });

  it('resumes the exact export and prompt without altering either library slot; identical reopen preserves ticket', async () => {
    const idb = createFakeIdbFactory();
    const options = {idbFactory:idb.factory};
    const data = sample();
    await writeWorkingCopyAtomic(data,meta,0,options);
    const active = idb.getRecord('active');
    const first = await resumeAiSyncExport(data,false,options);
    const second = await resumeAiSyncExport(JSON.parse(JSON.stringify(data)),false,options);
    expect(first).toEqual(second);
    expect(first.durable).toBe(true);
    expect(idb.getRecord('active')).toEqual(active);
    expect(idb.getRecord('previous')).toBeUndefined();
    expect(idb.getRecord(AI_SYNC_PENDING_KEY)).toEqual(first.record);
    expect(Object.keys(first.record).sort()).toEqual(['fingerprint','id','metadataVersion','session']);
    expect(JSON.stringify(first.record)).not.toMatch(/Hollow Knight|boughtPrice|category|canonical|prompt|games/);
    expect(buildLlmSyncPrompt(data,true,first.record.session)).toBe(buildLlmSyncPrompt(data,true,second.record.session));
    expect(buildAiSyncExportPayload(data,first.record.session)).toEqual(buildAiSyncExportPayload(data,second.record.session));
    const reopened = await writeWorkingCopyAtomic(data,meta,1,options);
    expect(reopened.ok).toBe(true);
    expect((await resumeAiSyncExport(data,false,options)).record).toEqual(first.record);
    await verifyAiSyncExport(data,first.record,options);
  });

  it('explicit regeneration disallows old review/apply even at the same revision; guarded new apply consumes only the matched ticket atomically', async () => {
    const idb = createFakeIdbFactory(), options={idbFactory:idb.factory}, data=sample();
    await writeWorkingCopyAtomic(data,meta,0,options);
    const first=await resumeAiSyncExport(data,false,options);
    const oldPayload=buildAiSyncExportPayload(data,first.record.session);
    oldPayload.games[0].playPriority='P1 — Must Play';
    const report=computeAiSyncDiff(data,JSON.stringify(oldPayload),first.record.session);
    const next={...applyApprovedFills(data,report,new Set(),new Set(),first.record.session),revision:data.revision+1};
    const second=await resumeAiSyncExport(data,true,options);
    expect(second.record.session.exportId).not.toBe(first.record.session.exportId);
    await expect(verifyAiSyncExport(data,first.record,options)).rejects.toThrow(/different export/i);
    const active=idb.getRecord('active');
    const rejected=await writeWorkingCopyAtomic(next,meta,1,{...options,aiSyncGuard:first});
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toMatch(/different export/i);
    expect(idb.getRecord('active')).toEqual(active);
    expect(idb.getRecord('previous')).toBeUndefined();
    expect(idb.getRecord(AI_SYNC_PENDING_KEY)).toEqual(second.record);
    expect(()=>computeAiSyncDiff(data,JSON.stringify(oldPayload),second.record.session)).toThrow(/different export/i);
    const validPayload=buildAiSyncExportPayload(data,second.record.session);
    validPayload.games[0].playPriority='P1 — Must Play';
    const valid=computeAiSyncDiff(data,JSON.stringify(validPayload),second.record.session);
    const applied={...applyApprovedFills(data,valid,new Set(),new Set(),second.record.session),revision:data.revision+1};
    const committed=await writeWorkingCopyAtomic(applied,meta,1,{...options,aiSyncGuard:second});
    expect(committed.ok).toBe(true);
    expect(idb.getRecord(AI_SYNC_PENDING_KEY)).toBeUndefined();
    expect(idb.getRecord('active')).toMatchObject({data:applied,version:2});
    expect(idb.getRecord('previous')).toMatchObject({...active as object,id:'previous'});
  });

  it('same-revision divergent replacement and dataset switch invalidate pending without touching original data', async () => {
    const idb=createFakeIdbFactory(),options={idbFactory:idb.factory},data=sample();
    await writeWorkingCopyAtomic(data,meta,0,options);
    const first=await resumeAiSyncExport(data,false,options);
    const changed={...data,games:data.games.map(game=>({...game,boughtPrice:game.boughtPrice+1}))};
    expect((await writeWorkingCopyAtomic(changed,meta,1,options)).ok).toBe(true);
    expect(idb.getRecord(AI_SYNC_PENDING_KEY)).toBeUndefined();
    await expect(verifyAiSyncExport(data,first.record,options)).rejects.toThrow(/library changed/i);
    await expect(resumeAiSyncExport(data,true,options)).rejects.toThrow(/library changed/i);
    const changedExport=await resumeAiSyncExport(changed,false,options);
    expect(changedExport.record.fingerprint).not.toBe(first.record.fingerprint);
    expect(changedExport.record.session.exportId).not.toBe(first.record.session.exportId);
    expect((await writeWorkingCopyAtomic({...changed,datasetId:'ds-other'},meta,2,options)).ok).toBe(true);
    expect(idb.getRecord(AI_SYNC_PENDING_KEY)).toBeUndefined();
  });

  it('malformed, extra/private or unavailable pending records never authorize apply', async () => {
    const idb=createFakeIdbFactory(),options={idbFactory:idb.factory},data=sample();
    await writeWorkingCopyAtomic(data,meta,0,options);
    const first=await resumeAiSyncExport(data,false,options);
    const bad=[{...first.record,metadataVersion:9},{...first.record,fingerprint:'forged'},
      {...first.record,privateSnapshot:data},{...first.record,session:{...first.record.session,exportedAt:'bad'}}];
    for (const record of bad) expect(isPendingAiSyncRecord(record)).toBe(false);
    const oldActive=idb.getRecord('active');
    idb.setRecord(AI_SYNC_PENDING_KEY,bad[2]);
    await expect(verifyAiSyncExport(data,first.record,options)).rejects.toThrow(/different export/i);
    const fresh=await resumeAiSyncExport(data,false,options);
    expect(fresh.record.session.exportId).not.toBe(first.record.session.exportId);
    expect(isPendingAiSyncRecord(idb.getRecord(AI_SYNC_PENDING_KEY))).toBe(true);
    expect(idb.getRecord('active')).toEqual(oldActive);
    await expect(resumeAiSyncExport(data,false,{idbFactory:null})).rejects.toThrow(/browser storage/i);
    const blocked=createFakeIdbFactory({failPutKey:AI_SYNC_PENDING_KEY});
    await writeWorkingCopyAtomic(data,meta,0,{idbFactory:blocked.factory});
    const before=blocked.getRecord('active');
    await expect(resumeAiSyncExport(data,false,{idbFactory:blocked.factory})).rejects.toThrow(/browser storage/i);
    expect(blocked.getRecord('active')).toEqual(before);
  });

  it('rolls back library and pending token when the guarded active write fails', async () => {
    const idb=createFakeIdbFactory({failPutCallNumber:{key:'active',call:2}}),options={idbFactory:idb.factory},data=sample();
    await writeWorkingCopyAtomic(data,meta,0,options);
    const ticket=await resumeAiSyncExport(data,false,options);
    const original=idb.getRecord('active');
    const next={...data,revision:data.revision+1,games:data.games.map(game=>({...game,playPriority:'P1 — Must Play' as const}))};
    const result=await writeWorkingCopyAtomic(next,meta,1,{...options,aiSyncGuard:ticket});
    expect(result.ok).toBe(false);
    expect(idb.getRecord('active')).toEqual(original);
    expect(idb.getRecord('previous')).toBeUndefined();
    expect(idb.getRecord(AI_SYNC_PENDING_KEY)).toEqual(ticket.record);
  });

  it('rejects unknown session, changed exportedAt, and oversized fenced response before review', () => {
    const data=sample();
    const record: PendingAiSyncRecord={id:AI_SYNC_PENDING_KEY, metadataVersion:1, fingerprint:'f'.repeat(64),
      session:{contractVersion:1,datasetId:data.datasetId,baseRevision:data.revision,exportId:'sync_synthetic',sessionId:'sess_synthetic',exportedAt:'2026-12-28T00:00:00.000Z'}};
    const payload=buildAiSyncExportPayload(data,record.session);
    expect(()=>computeAiSyncDiff(data,JSON.stringify(payload),undefined as unknown as typeof record.session)).toThrow(/No current AI Sync export/i);
    expect(()=>computeAiSyncDiff(data,JSON.stringify({...payload,aiSync:{...payload.aiSync,exportedAt:'2026-12-29T00:00:00.000Z'}}),record.session)).toThrow(/different export/i);
    expect(()=>computeAiSyncDiff(data,' '.repeat(MAX_JSON_BYTES)+'json\n{}',record.session)).toThrow(/safety limit/i);
  });
});


describe('file-only entry and exact recovery', () => {
  it('refuses unsupported create/open instead of creating browser-editable copies', async () => {
    const previous = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {};
    try {
      await expect(createNewJsonFile()).rejects.toThrow(/Direct file access is unavailable/);
      await expect(openJsonFile()).rejects.toThrow(/Direct file access is unavailable/);
    } finally { (globalThis as { window?: unknown }).window = previous; }
  });

  it('requires checkable read/write permission before opening an editable file', async () => {
    const data = makeSampleData();
    const fake = createFakeFileHandle({ initialText: JSON.stringify(data), permission: 'denied' });
    const previous = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      showOpenFilePicker: async () => [fake.handle],
      showSaveFilePicker: async () => fake.handle,
    };
    try {
      await expect(openJsonFile()).rejects.toBeInstanceOf(PermissionLostError);
      expect(fake.getStats().writeCount).toBe(0);
      const noCheck = { ...fake.handle, queryPermission: undefined };
      await expect(requireFileWritePermission(noCheck)).rejects.toThrow(/cannot be checked/);
      await expect(writeToFileHandle(noCheck, data)).rejects.toThrow(/cannot be checked/);
    } finally { (globalThis as { window?: unknown }).window = previous; }
  });

  it('saves recovery bytes verbatim only into a new empty file, with exact readback', async () => {
    const data = makeSampleData('Original recovery');
    const raw = JSON.stringify({ ...data, customLegacyField: 'keep verbatim' }, null, '\t') + '\n\n';
    const fake = createFakeFileHandle({ initialText: '' });
    const previous = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      showOpenFilePicker: async () => [fake.handle],
      showSaveFilePicker: async () => fake.handle,
    };
    try {
      const result = await createNewJsonFile(data, raw);
      expect(fake.getContent()).toBe(raw);
      expect(result?.snapshot?.rawText).toBe(raw);
      expect(result?.data.exportedAt).toBe(data.exportedAt);
      await expect(createNewJsonFile(data, raw)).rejects.toThrow(/already contains data/);
      await expect(writeToFileHandle(fake.handle, data, { recoveryRawText: raw })).rejects.toThrow(/new empty file/);
    } finally { (globalThis as { window?: unknown }).window = previous; }
  });

  it('does not report recovery saved after corrupted post-write readback', async () => {
    const data = makeSampleData();
    const fake = createFakeFileHandle({ initialText: '', corruptReadbackText: '{"changed":true}' });
    await expect(writeToFileHandle(fake.handle, data, {
      requireEmptyBaseline: true, recoveryRawText: JSON.stringify(data),
    })).rejects.toThrow(/verification failed/);
  });
});


describe('file reconnect ownership', () => {
  it('reuses only an exact clean current file without changing recovery versions', async () => {
    const fake = createFakeIdbFactory();
    const previous = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: fake.factory });
    const data = makeSampleData();
    const meta = {
      fileName: 'gimerra-data.json', updatedAt: '2026-12-29T00:00:00.000Z',
      hasDiskTarget: true, hasUnsavedDiskChanges: false,
      lastDiskModified: 123, lastDiskSize: 1234, lastDiskContentHash: 'same-exact-bytes',
    };
    try {
      const written = await writeWorkingCopyAtomic(data, meta, 0);
      const before = fake.getRecord('active');
      expect(await canReuseCleanFileSession(data, meta, written.version!)).toBe(true);
      expect(fake.getRecord('active')).toEqual(before);
      expect(await canReuseCleanFileSession(data, meta, 0)).toBe(false);
      expect(await canReuseCleanFileSession(data, { ...meta, lastDiskModified: 124 }, written.version!)).toBe(false);
      expect(await canReuseCleanFileSession({ ...data, revision: data.revision + 1 }, meta, written.version!)).toBe(false);
      expect(await matchesWorkingCopyVersion(data, written.version!)).toBe(true);
      expect(await matchesWorkingCopyVersion(data, 0)).toBe(false);
      const dirty = await writeWorkingCopyAtomic(data, { ...meta, hasUnsavedDiskChanges: true }, written.version!);
      expect(await canReuseCleanFileSession(data, meta, dirty.version!)).toBe(false);
    } finally { Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: previous }); }
  });
});


describe('file-session race guards', () => {
  it('refuses a disk write after losing recovery ownership, including after staging', async () => {
    const data = makeSampleData();
    const original = JSON.stringify(data);
    const fake = createFakeFileHandle({ initialText: original });
    const before = vi.fn(async () => { throw new Error('stale owner'); });
    await expect(writeToFileHandle(fake.handle, data, { verifyOwnership: before })).rejects.toThrow('stale owner');
    expect(fake.getStats().writeCount).toBe(0);
    let checks = 0;
    await expect(writeToFileHandle(fake.handle, { ...data, revision: data.revision + 1 }, {
      verifyOwnership: async () => { if (++checks > 1) throw new Error('owner changed while staged'); },
    })).rejects.toThrow('owner changed while staged');
    expect(fake.wasAborted()).toBe(true);
    expect(fake.getContent()).toBe(original);
  });

  it('rechecks opened-file bytes before exposing a writable session', async () => {
    const data = makeSampleData();
    const original = JSON.stringify(data);
    const fake = createFakeFileHandle({ initialText: original });
    const snapshot: DiskSnapshot = { rawText: original, contentHash: '', lastModified: 1000, size: original.length };
    await expect(verifyOpenedFileStillCurrent(fake.handle, snapshot)).resolves.toBeUndefined();
    const changed = JSON.stringify({ ...data, revision: data.revision + 1 });
    fake.setExternalContent(changed, 2000);
    await expect(verifyOpenedFileStillCurrent(fake.handle, snapshot)).rejects.toBeInstanceOf(ExternalFileConflictError);
    expect(fake.getContent()).toBe(changed);
    expect(fake.getStats().writeCount).toBe(0);
  });
});


describe('migration cannot replace another preserved original', () => {
  it('loading corrupt active A with distinct preserved B keeps both, then exposes A after B is explicitly archived', async () => {
    const fake = createFakeIdbFactory(); const localStorage = createMemoryStorage(); const options = {idbFactory:fake.factory,localStorage};
    const doc = {rawText:'{preserved B',fileName:'B.json',reason:'corrupted_json' as const,message:'Invalid B',capturedAt:'2026-12-31'};
    await preserveRecoveryInDb(doc,options);
    const active = {id:'active',version:1,data:makeSampleData(),rawText:'{active A',meta:{fileName:'A.json'}};
    fake.setRecord('active',active);
    const loaded=await loadAndMigrateWorkingCopy(options);
    expect(loaded.kind).toBe('migration-failed');
    expect(fake.getRecord('active')).toEqual(active);expect((fake.getRecord('recovery') as {doc:unknown}).doc).toEqual(doc);
    expect((await clearRecoveryInDb(doc,options)).ok).toBe(true);
    const next=await loadAndMigrateWorkingCopy(options);expect(next.kind).toBe('corrupted');
    if(next.kind==='corrupted')expect(next.preserved.rawText).toBe('{active A');
    expect((fake.getRecord('retired-recovery') as {doc:unknown}).doc).toEqual(doc);
    expect(fake.getRecord('active')).toEqual(active);
  });

  it('keeps current recovery and local mirror byte-for-byte on a different incoming source', async () => {
    const fake = createFakeIdbFactory(); const localStorage = createMemoryStorage();
    const options = { idbFactory: fake.factory, localStorage };
    const doc = { rawText: '{invalid original', fileName: 'original.json', reason: 'corrupted_json' as const, message: 'Invalid', capturedAt: '2026-12-31' };
    await preserveRecoveryInDb(doc, options); const before = fake.getRecord('recovery');
    const mirrors = Object.fromEntries(Array.from({length: localStorage.length}, (_, i) => localStorage.key(i)!).map(key => [key, localStorage.getItem(key)]));
    const result = await preserveRecoveryInDb({ ...doc, rawText: '{different legacy source' }, { ...options, preserveExistingRecovery: true });
    expect(result.ok).toBe(false); expect(fake.getRecord('recovery')).toEqual(before);
    expect(Object.fromEntries(Object.keys(mirrors).map(key => [key, localStorage.getItem(key)]))).toEqual(mirrors);
  });
  it('atomically refuses a newer IDB original even if no local mirror exists', async () => {
    const fake = createFakeIdbFactory(); const localStorage = createMemoryStorage();
    const doc = { rawText: '{other tab original', fileName: 'original.json', reason: 'corrupted_json' as const, message: 'Invalid', capturedAt: '2026-12-31' };
    await preserveRecoveryInDb(doc, { idbFactory: fake.factory, localStorage }); localStorage.clear(); const before = fake.getRecord('recovery');
    const result = await preserveRecoveryInDb({ ...doc, rawText: '{incoming source' }, { idbFactory: fake.factory, localStorage, preserveExistingRecovery: true });
    expect(result.ok).toBe(false); expect(fake.getRecord('recovery')).toEqual(before); expect(localStorage.length).toBe(0);
  });
});

describe('captured recovery retirement', () => {
  const doc = { rawText: '{broken old raw', fileName: 'old.json', reason: 'corrupted_json' as const, message: 'Invalid JSON', capturedAt: '2026-12-29T00:00:00.000Z' };
  const meta = { fileName: 'current.json', updatedAt: doc.capturedAt, hasDiskTarget: true, hasUnsavedDiskChanges: false, lastDiskModified: 1, lastDiskSize: 1, lastDiskContentHash: 'saved' };
  it('retiring a stale displayed document preserves newer active/previous/pending exactly', async () => {
    const fake = createFakeIdbFactory(); const options = { idbFactory: fake.factory, localStorage: createMemoryStorage() };
    const data = makeSampleData('Newer file');
    await writeWorkingCopyAtomic(data, meta, 0, options);
    await writeWorkingCopyAtomic({ ...data, revision: 1 }, meta, 1, options);
    await preserveRecoveryInDb(doc, options);
    fake.setRecord(AI_SYNC_PENDING_KEY, { id: AI_SYNC_PENDING_KEY, marker: 'newer ticket' });
    const active = fake.getRecord('active'), previous = fake.getRecord('previous'), pending = fake.getRecord(AI_SYNC_PENDING_KEY);
    const result = await clearRecoveryInDb(doc, options);
    expect(result.ok).toBe(true); expect(result.activeRemains).toBe(true);
    expect(fake.getRecord('active')).toEqual(active); expect(fake.getRecord('previous')).toEqual(previous); expect(fake.getRecord(AI_SYNC_PENDING_KEY)).toEqual(pending);
    expect((fake.getRecord('retired-recovery') as { doc: unknown }).doc).toEqual(doc);
  });
  it('retires only an exactly matching corrupt active without deleting previous recovery', async () => {
    const fake = createFakeIdbFactory(); const options = { idbFactory: fake.factory, localStorage: createMemoryStorage() };
    const data = makeSampleData(); await writeWorkingCopyAtomic(data, meta, 0, options);
    const old = fake.getRecord('active') as object; fake.setRecord('previous', old);
    fake.setRecord('active', { ...old, rawText: doc.rawText });
    await preserveRecoveryInDb(doc, options);
    const result = await clearRecoveryInDb(doc, options);
    expect(result).toEqual({ ok: true, activeRemains: false, error: null });
    expect(fake.getRecord('active')).toBeUndefined(); expect(fake.getRecord('previous')).toEqual(old);
    expect((fake.getRecord('retired-recovery') as { doc: unknown }).doc).toEqual(doc);
  });
  it('refuses a changed preserved document without retiring unseen recovery', async () => {
    const fake = createFakeIdbFactory(); const options = { idbFactory: fake.factory, localStorage: createMemoryStorage() };
    const newer = { ...doc, rawText: '{newer raw', capturedAt: '2026-12-30T00:00:00.000Z' };
    await preserveRecoveryInDb(newer, options); const before = fake.getRecord('recovery');
    const result = await clearRecoveryInDb(doc, options);
    expect(result.ok).toBe(false); expect(fake.getRecord('recovery')).toEqual(before);
    expect(fake.getRecord('retired-recovery')).toBeUndefined();
  });
  it('failed archive write leaves all recovery untouched', async () => {
    const fake = createFakeIdbFactory({ failPutKey: 'retired-recovery' });
    const options = { idbFactory: fake.factory, localStorage: createMemoryStorage() };
    await preserveRecoveryInDb(doc, options); const before = fake.getRecord('recovery');
    expect((await clearRecoveryInDb(doc, options)).ok).toBe(false);
    expect(fake.getRecord('recovery')).toEqual(before);
  });
});

describe('decimal import integrity', () => {
  it.each(['9007199254740993', '0.10000000000000001', '1e-324', '-1e-324', '1e309'])('rejects lossy raw price %s before any future write', token => {
    const raw = JSON.stringify(makeSampleData('Precision', 12345)).replace('"boughtPrice":12345', `"boughtPrice":${token}`);
    expect(() => parseAndMigrateGimerraDocument(raw)).toThrow(/cannot be represented|Invalid boughtPrice/);
  });
  it.each([['12.3400', 12.34], ['1.234567e2', 123.4567], ['1e+22', 1e22], ['0e9999999', 0], ['12.3456789', 12.3456789]] as const)('preserves mathematically equivalent decimal %s', (token, expected) => {
    const raw = JSON.stringify(makeSampleData('Precision', 12345)).replace('"boughtPrice":12345', `"boughtPrice":${token}`);
    expect(parseAndMigrateGimerraDocument(raw).data.games[0].boughtPrice).toBe(expected);
  });
  it('rejects a legacy string that Number would round but preserves legitimate decimal strings', () => {
    const data = { ...makeSampleData('Legacy', 12345), schemaVersion: 0 };
    const raw = JSON.stringify(data).replace('"boughtPrice":12345', '"boughtPrice":"9007199254740993"');
    expect(() => parseAndMigrateGimerraDocument(raw)).toThrow(/Invalid boughtPrice/);
    expect(parseAndMigrateGimerraDocument(JSON.stringify(data).replace('"boughtPrice":12345', '"boughtPrice":"001.2500e2"')).data.games[0].boughtPrice).toBe(125);
  });
});
