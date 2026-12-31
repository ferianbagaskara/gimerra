import { applyApprovedFills } from '../lib/aiSync/applyMerge';
import type { AiSyncDiffReport } from '../lib/aiSync/diffEngine';
import { AiSyncStateError, assertMemorySource, type ActiveAiSyncExport } from '../lib/aiSync/pendingSession';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { applyTheme, watchSystemTheme } from '../lib/theme';
import { applyMeaningfulGamePatch, normalizeSoftwareEntry } from '../lib/defaults';
import { installAssetRecoveryListeners } from '../lib/startup/assetRecovery';
import {
  createNewJsonFile,
  hasVerifiedFileCheckpoint,
  downloadRawRecoveryFile,
  isFileSystemAccessSupported,
  openJsonFile,
  readFromFileHandle,
  requireFileWritePermission,
  verifyOpenedFileStillCurrent,
  type FsaFileHandle,
} from '../lib/storage/fileStorage';
import {
  readValidatedPreferences,
  safeSetLocalItem,
  STORAGE_KEYS,
  type ValidatedPreferences,
} from '../lib/storage/safeStorage';
import { DiskSaveCoordinator } from '../lib/storage/saveCoordinator';
import { canAdvanceRevision, nextRevision } from '../lib/storage/revision';
import {
  clearRecoveryInDb,
  canReuseCleanFileSession,
  clearWorkingCopyAtomic,
  loadAndMigrateWorkingCopy,
  matchesWorkingCopyVersion,
  preserveRecoveryInDb,
  updateWorkingCopyMetaAtomic,
  writeWorkingCopyAtomic,
} from '../lib/storage/workingCopyDb';
import type {
  CurrencyCode,
  DiskSnapshot,
  DraftMeta,
  ExternalConflictState,
  GameEntry,
  GimerraDataFile,
  Language,
  NavTab,
  PreservedDocument,
  RetainedWorkingCopySummary,
  SaveStatus,
  ThemeMode,
  ToastMessage,
  VocabularyKey,
} from '../types/game';

export type NewGameInput = Omit<GameEntry, 'id' | 'addedAt' | 'updatedAt'>;
export type GamePatch = Partial<Omit<GameEntry, 'id' | 'addedAt'>>;

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateGameId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `gm_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `gm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function buildMeta(
  fileName: string,
  options: {
    hasDiskTarget: boolean;
    hasUnsavedDiskChanges: boolean;
    snapshot: DiskSnapshot | null;
    closedForSwitch?: boolean;
    datasetId?: string;
    revision?: number;
  }
): DraftMeta {
  return {
    fileName,
    updatedAt: new Date().toISOString(),
    hasDiskTarget: options.hasDiskTarget,
    hasUnsavedDiskChanges: options.hasUnsavedDiskChanges,
    lastDiskModified: options.snapshot?.lastModified ?? null,
    lastDiskSize: options.snapshot?.size ?? null,
    lastDiskContentHash: options.snapshot?.contentHash ?? null,
    datasetId: options.datasetId,
    revision: options.revision,
    closedForSwitch: options.closedForSwitch ?? false,
  };
}

interface RetainedSession {
  rawText: string;
  data: GimerraDataFile;
  meta: DraftMeta;
  version: number | null;
}

export function useGimerraStore(themeActive = true) {
  const initialPrefsRef = useRef<ValidatedPreferences | null>(null);
  if (initialPrefsRef.current === null) {
    initialPrefsRef.current = readValidatedPreferences();
  }
  const initialPrefs = initialPrefsRef.current;

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [data, setData] = useState<GimerraDataFile | null>(null);
  const [fileName, setFileName] = useState<string>('gimerra-data.json');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [hasFileHandle, setHasFileHandle] = useState<boolean>(false);
  const [storageBlocked, setStorageBlocked] = useState<boolean>(initialPrefs.storageBlocked);
  const [storageError, setStorageError] = useState<string | null>(initialPrefs.storageError);
  const [recoveryDocument, setRecoveryDocument] = useState<PreservedDocument | null>(null);
  const [migrationNotice, setMigrationNotice] = useState<string | null>(null);
  const [interruptedSaveRecovered, setInterruptedSaveRecovered] = useState<boolean>(false);
  const [conflictState, setConflictState] = useState<ExternalConflictState | null>(null);
  const [workingCopyConflict, setWorkingCopyConflict] = useState<boolean>(false);
  const [permissionLost, setPermissionLost] = useState<boolean>(false);
  const [assetFailureNotice, setAssetFailureNotice] = useState<string | null>(null);
  const [draftPersisted, setDraftPersisted] = useState<boolean>(false);
  const [hasUnexportedLocalEdits, setHasUnexportedLocalEdits] = useState<boolean>(false);
  const [isSwitchGateOpen, setIsSwitchGateOpen] = useState<boolean>(false);
  const [storageBlockedFallback, setStorageBlockedFallback] = useState<RetainedSession | null>(
    null
  );
  const [hidePrices, setHidePrices] = useState<boolean>(initialPrefs.hidePrices);
  const [theme, setThemeState] = useState<ThemeMode>(initialPrefs.theme);
  const [themeExplicit, setThemeExplicit] = useState(initialPrefs.themeExplicit);
  const [language, setLanguageState] = useState<Language>(initialPrefs.language);
  const [activeTab, setActiveTabState] = useState<NavTab>(initialPrefs.activeTab);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const recoveryRawRef = useRef<string | null>(null);
  const recoveryRequiredRef = useRef(false);
  const editBlockedRef = useRef(true);
  const fileOperationRef = useRef(false);
  const fileHandleRef = useRef<FsaFileHandle | null>(null);
  const dataRef = useRef<GimerraDataFile | null>(data);
  const fileNameRef = useRef<string>(fileName);
  const saveStatusRef = useRef<SaveStatus>(saveStatus);
  const draftPersistedRef = useRef<boolean>(draftPersisted);
  const hasFileHandleRef = useRef<boolean>(hasFileHandle);
  const idbVersionRef = useRef<number>(0);
  const sessionTokenRef = useRef<number>(0);
  const durableDatasetIdRef = useRef<string | null>(null);
  const durableRevisionRef = useRef<number | null>(null);
  const pendingIdbWritesRef = useRef<number>(0);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  const toastIdRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const coordinatorRef = useRef<DiskSaveCoordinator | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    fileNameRef.current = fileName;
  }, [fileName]);

  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  useEffect(() => {
    draftPersistedRef.current = draftPersisted;
  }, [draftPersisted]);

  useEffect(() => {
    hasFileHandleRef.current = hasFileHandle;
  }, [hasFileHandle]);

  const showToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const queueWorkingCopyWrite = useCallback(
    (
      nextData: GimerraDataFile,
      meta: DraftMeta,
      options?: { onDone?: (ok: boolean, conflict: boolean, version: number | null) => void }
    ) => {
      pendingIdbWritesRef.current += 1;
      const run = async () => {
        let ok = false;
        let conflict = false;
        let version: number | null = null;
        try {
          const res = await writeWorkingCopyAtomic(nextData, meta, idbVersionRef.current);
          if (res.ok && res.version !== null) {
            ok = true;
            version = res.version;
            idbVersionRef.current = res.version;
            durableDatasetIdRef.current = nextData.datasetId;
            durableRevisionRef.current = nextData.revision;
            setDraftPersisted(true);
            draftPersistedRef.current = true;
            setWorkingCopyConflict(false);
            return;
          }

          conflict = res.conflict;
          setDraftPersisted(false);
          draftPersistedRef.current = false;
          if (res.conflict) {
            setWorkingCopyConflict(true);
            setSaveStatus('conflict');
            setStorageError(res.error);
          } else {
            setStorageBlocked(true);
            setStorageError(res.error);
          }
        } finally {
          pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
          options?.onDone?.(ok, conflict, version);
        }
      };

      const chained = persistQueueRef.current.then(run, run);
      persistQueueRef.current = chained;
      return chained;
    },
    []
  );

  // Async startup hydration & verified legacy migration from localStorage -> IndexedDB.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await loadAndMigrateWorkingCopy();
        if (cancelled) return;

        if (result.kind === 'storage-blocked') {
          setStorageBlocked(true);
          setStorageError(result.error);
          setDraftPersisted(false);
          draftPersistedRef.current = false;
          if (result.fallbackDraft) {
            recoveryRequiredRef.current = true;
            setStorageBlockedFallback({
              data: result.fallbackDraft.data,
              rawText: result.fallbackDraft.rawText,
              meta: result.fallbackDraft.meta,
              version: null,
            });
          }
          return;
        }

        if (result.kind === 'migration-failed') {
          setStorageError(result.error);
          if (result.preservedBackup) {
            setRecoveryDocument(result.preservedBackup);
          }
          return;
        }

        if (result.kind === 'corrupted') {
          setRecoveryDocument(result.preserved);
          if (result.storageError) {
            setStorageError(result.storageError);
          }
          return;
        }

        if (result.kind === 'empty') {
          if (result.preservedBackup) {
            setRecoveryDocument(result.preservedBackup);
          }
          return;
        }

        // Loaded validated working copy from IndexedDB.
        idbVersionRef.current = result.version;
        durableDatasetIdRef.current = result.data.datasetId;
        durableRevisionRef.current = result.data.revision;
        if (result.preservedBackup) {
          setRecoveryDocument(result.preservedBackup);
        }
        if (result.migratedFrom) {
          setMigrationNotice(
            `Migrated from ${result.migratedFrom} to schemaVersion 1 (original recovery source preserved).`
          );
        }
        if (result.storageError) {
          setStorageError(result.storageError);
        }

        recoveryRawRef.current = result.rawText;
        dataRef.current = result.data;
        fileNameRef.current = result.fileName;
        setData(result.data);
        setFileName(result.fileName);
        setDraftPersisted(true);
        draftPersistedRef.current = true;
        setHasUnexportedLocalEdits(Boolean(result.meta.hasUnsavedDiskChanges));
        setInterruptedSaveRecovered(Boolean(result.meta.hasUnsavedDiskChanges));
        setSaveStatus(result.meta.hasUnsavedDiskChanges ? 'unsaved' : 'local-draft');

        // A stored working copy is emergency recovery, never a new editing session.
        recoveryRequiredRef.current = !hasVerifiedFileCheckpoint(result.meta, result.data);
        editBlockedRef.current = true;
        setIsSwitchGateOpen(true);
      } catch (err) {
        if (cancelled) return;
        setStorageBlocked(true);
        setStorageError(
          err instanceof Error ? err.message : 'Unable to initialize Gimerra local storage.'
        );
        setDraftPersisted(false);
        draftPersistedRef.current = false;
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (coordinatorRef.current === null) {
    coordinatorRef.current = new DiskSaveCoordinator({
      verifyOwnership: async (candidate, ownerToken) => {
        const version = idbVersionRef.current;
        if (sessionTokenRef.current !== ownerToken || dataRef.current !== candidate ||
          !(await matchesWorkingCopyVersion(candidate, version)) ||
          sessionTokenRef.current !== ownerToken || dataRef.current !== candidate || idbVersionRef.current !== version) {
          editBlockedRef.current = true;
          setWorkingCopyConflict(true);
          throw new Error('Recovery ownership changed before the file commit. No further file write was allowed. Download this recovery, then reload the current recovery copy.');
        }
      },
      onSaving: () => {
        editBlockedRef.current = true;
        saveStatusRef.current = 'saving';
        setSaveStatus('saving');
      },
      onSaved: (snapshot, savedData, savedSession) => {
        // Ignore delayed completions from superseded sessions, datasets, or revisions.
        if (
          savedSession !== sessionTokenRef.current ||
          !dataRef.current ||
          dataRef.current.datasetId !== savedData.datasetId ||
          dataRef.current.revision !== savedData.revision
        ) {
          return;
        }

        const runMetaUpdate = async () => {
          if (
            savedSession !== sessionTokenRef.current ||
            !dataRef.current ||
            dataRef.current.datasetId !== savedData.datasetId ||
            dataRef.current.revision !== savedData.revision
          ) {
            return;
          }

          const res = await updateWorkingCopyMetaAtomic(
            idbVersionRef.current,
            savedData.datasetId,
            savedData.revision,
            {
              hasDiskTarget: true,
              hasUnsavedDiskChanges: false,
              lastDiskModified: snapshot.lastModified,
              lastDiskSize: snapshot.size,
              lastDiskContentHash: snapshot.contentHash,
            }
          );

          if (
            savedSession !== sessionTokenRef.current ||
            !dataRef.current ||
            dataRef.current.datasetId !== savedData.datasetId ||
            dataRef.current.revision !== savedData.revision
          ) {
            return;
          }

          if (res.ok && res.version !== null) {
            idbVersionRef.current = res.version;
            if (!coordinatorRef.current?.hasPendingWork()) {
              editBlockedRef.current = false;
              recoveryRequiredRef.current = false;
              saveStatusRef.current = 'saved';
              setSaveStatus('saved');
              setStorageError(null);
              setPermissionLost(false);
              setConflictState(null);
              setInterruptedSaveRecovered(false);
              setHasUnexportedLocalEdits(false);
            }
            return;
          }

          if (res.conflict) {
            setWorkingCopyConflict(true);
            setSaveStatus('conflict');
            setStorageError(res.error);
          } else {
            saveStatusRef.current = 'unsaved';
            setSaveStatus('unsaved');
            setStorageBlocked(true);
            setStorageError(res.error);
          }
        };

        const chained = persistQueueRef.current.then(runMetaUpdate, runMetaUpdate);
        persistQueueRef.current = chained;
      },
      onConflict: (conflict) => {
        editBlockedRef.current = true;
        setSaveStatus('conflict');
        setConflictState(conflict);
        setStorageError(conflict.message);
      },
      onPermissionLost: (_state, message) => {
        editBlockedRef.current = true;
        setSaveStatus('unsaved');
        setPermissionLost(true);
        setStorageError(message);
      },
      onError: (message) => {
        editBlockedRef.current = true;
        setSaveStatus('unsaved');
        setStorageError(message);
      },
    });
  }

  useEffect(() => {
    const coordinator = coordinatorRef.current;
    return () => {
      coordinator?.dispose();
    };
  }, []);

  useLayoutEffect(() => {
    if (themeActive) applyTheme(theme);
  }, [theme, themeActive]);
  useLayoutEffect(() => {
    if (themeActive) document.documentElement.lang = language;
  }, [language, themeActive]);

  useEffect(() => {
    if (!themeExplicit) return watchSystemTheme(setThemeState);
  }, [themeExplicit]);

  useEffect(() => {
    const res = safeSetLocalItem(STORAGE_KEYS.HIDE_PRICES, String(hidePrices));
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [hidePrices]);

  useEffect(() => {
    const res = safeSetLocalItem(STORAGE_KEYS.LANGUAGE, language);
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [language]);

  useEffect(() => {
    const res = safeSetLocalItem(STORAGE_KEYS.ACTIVE_TAB, activeTab);
    if (!res.ok) {
      setStorageBlocked(true);
    }
  }, [activeTab]);

  const canSafeReload = useCallback((): boolean => {
    const current = dataRef.current;
    if (!current) return true;
    if (pendingIdbWritesRef.current > 0) return false;
    const status = saveStatusRef.current;
    if (status === 'saving') return false;
    if (status === 'saved') return true;
    return (
      draftPersistedRef.current &&
      durableDatasetIdRef.current === current.datasetId &&
      durableRevisionRef.current === current.revision
    );
  }, []);

  useEffect(() => {
    window.__GIMERRA_BOOT__?.setCanSafeReload(canSafeReload);
    const cleanup = installAssetRecoveryListeners({
      canSafeReload,
      onFallbackRequired: (_reason, detail) => {
        setAssetFailureNotice(detail);
      },
    });
    return cleanup;
  }, [canSafeReload]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const current = dataRef.current;
      if (!current) return;
      const status = saveStatusRef.current;
      const durableMatches =
        draftPersistedRef.current &&
        durableDatasetIdRef.current === current.datasetId &&
        durableRevisionRef.current === current.revision;
      const atRisk =
        pendingIdbWritesRef.current > 0 ||
        status === 'saving' ||
        status === 'unsaved' ||
        status === 'conflict' ||
        !durableMatches;
      if (atRisk) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const persistData = useCallback(
    (nextData: GimerraDataFile, nextFileName: string = fileNameRef.current) => {
      // Never turn a failed/disconnected file session into browser-only editing.
      if (!fileHandleRef.current || editBlockedRef.current || fileOperationRef.current) {
        showToast('Open or reconnect a writable JSON file before editing.', 'warning');
        return false;
      }
      const revision = nextRevision(dataRef.current?.revision ?? nextData.revision, nextData.revision);
      if (revision === null) {
        showToast('This file has reached its revision limit. Editing is paused; download a backup.', 'warning');
        return false;
      }
      editBlockedRef.current = true;
      recoveryRequiredRef.current = true;
      saveStatusRef.current = 'saving';
      const stamped: GimerraDataFile = {
        ...nextData,
        revision,
        exportedAt: new Date().toISOString(),
      };

      const handle = fileHandleRef.current;
      const coordinator = coordinatorRef.current!;
      const editSession = sessionTokenRef.current;

      recoveryRawRef.current = `${JSON.stringify(stamped, null, 2)}\n`;
      dataRef.current = stamped;
      fileNameRef.current = nextFileName;
      draftPersistedRef.current = false;
      setDraftPersisted(false);
      setData(stamped);
      setFileName(nextFileName);
      setHasUnexportedLocalEdits(true);
      setIsSwitchGateOpen(false);
      setSaveStatus('saving');

      // Persist durably in IndexedDB BEFORE scheduling any disk write.
      void queueWorkingCopyWrite(
        stamped,
        buildMeta(nextFileName, {
          hasDiskTarget: handle !== null,
          hasUnsavedDiskChanges: handle !== null,
          snapshot: coordinator.getSnapshot(),
          datasetId: stamped.datasetId,
          revision: stamped.revision,
        }),
        {
          onDone: (ok, conflict) => {
            if (editSession !== sessionTokenRef.current) return;
            if (!ok) {
              if (!conflict && dataRef.current?.revision === stamped.revision) {
                setSaveStatus('unsaved');
              }
              return;
            }
            if (handle && fileHandleRef.current === handle) {
              coordinator.scheduleSave(stamped);
            } else if (
              dataRef.current?.datasetId === stamped.datasetId &&
              dataRef.current?.revision === stamped.revision
            ) {
              setSaveStatus('unsaved');
            }
          },
        }
      );
      return true; // Accepted for the existing verified file-save pipeline, not saved yet.
    },
    [queueWorkingCopyWrite, showToast]
  );

  const updateCurrentData = useCallback(
    (updater: (current: GimerraDataFile) => GimerraDataFile) => {
      const current = dataRef.current;
      if (!current) return false;
      const next = updater(current);
      if (next === current) return false;
      return persistData(next);
    },
    [persistData]
  );

  const activateOpenedLibrary = useCallback(
    async (
      openedData: GimerraDataFile,
      openedName: string,
      handle: FsaFileHandle | null,
      snapshot: DiskSnapshot | null,
      migratedFrom: string | null,
      rawText?: string,
      stayOnWelcome = false
    ): Promise<boolean> => {
      if (!handle || !snapshot) { setStorageError('A writable JSON file is required.'); return false; }
      let succeeded = false;
      pendingIdbWritesRef.current += 1;

      const run = async () => {
        try {
          // Preserve raw original BEFORE committing migrated data.
          if (migratedFrom && rawText) {
            const backupRes = await preserveRecoveryInDb({
              rawText,
              fileName: openedName,
              reason: 'invalid_schema',
              message: `Original file preserved before migrating from ${migratedFrom} to schemaVersion 1.`,
              capturedAt: new Date().toISOString(),
            }, { preserveExistingRecovery: true });
            if (!backupRes.ok) {
              setStorageError(
                `Migration stopped because backing up the original file failed: ${
                  backupRes.error ?? 'verification failed.'
                }`
              );
              return;
            }
          }

          const meta = buildMeta(openedName, {
            hasDiskTarget: true,
            hasUnsavedDiskChanges: false,
            snapshot,
            datasetId: openedData.datasetId,
            revision: openedData.revision,
          });
          const reusable = await canReuseCleanFileSession(openedData, meta, idbVersionRef.current);
          const res = reusable
            ? { ok: true, version: idbVersionRef.current, conflict: false, error: null }
            : await writeWorkingCopyAtomic(openedData, { ...meta, hasUnsavedDiskChanges: true }, idbVersionRef.current);

          // Fail closed on CAS conflict or write error — never overwrite newer active data.
          if (!res.ok || res.version === null) {
            if (res.conflict) {
              setWorkingCopyConflict(true);
              setSaveStatus('conflict');
            } else {
              setStorageBlocked(true);
            }
            setStorageError(res.error);
            return;
          }

          let activationVersion = res.version;
          let activationError: string | null = null;
          let ownershipLost = false;
          try {
            await verifyOpenedFileStillCurrent(handle, snapshot);
            if (!(await matchesWorkingCopyVersion(openedData, res.version))) {
              ownershipLost = true;
              throw new Error('The recovery copy changed while opening the file. Reconnect after checking recovery.');
            }
            if (!reusable) {
              // The staged record stays protective if verification fails or the tab closes.
              const verified = await updateWorkingCopyMetaAtomic(res.version, openedData.datasetId, openedData.revision, meta);
              if (!verified.ok || verified.version === null) {
                ownershipLost = verified.conflict;
                throw new Error(verified.error ?? 'File verification metadata could not be saved.');
              }
              activationVersion = verified.version;
            }
          } catch (error) {
            activationError = error instanceof Error ? error.message : 'The file connection could not be verified.';
          }
          const connected = activationError === null;
          editBlockedRef.current = !connected;
          recoveryRequiredRef.current = !connected;
          saveStatusRef.current = connected ? 'saved' : 'unsaved';
          sessionTokenRef.current += 1;
          idbVersionRef.current = activationVersion;
          durableDatasetIdRef.current = openedData.datasetId;
          durableRevisionRef.current = openedData.revision;
          coordinatorRef.current!.resetSession(connected ? handle : null, connected ? snapshot : null, sessionTokenRef.current);
          fileHandleRef.current = connected ? handle : null;
          setHasFileHandle(connected);
          hasFileHandleRef.current = connected;
          recoveryRawRef.current = rawText ?? snapshot.rawText;
          dataRef.current = openedData;
          fileNameRef.current = openedName;
          setData(openedData);
          setFileName(openedName);
          setDraftPersisted(!ownershipLost);
          draftPersistedRef.current = !ownershipLost;
          setConflictState(null);
          setWorkingCopyConflict(ownershipLost);
          setPermissionLost(false);
          setInterruptedSaveRecovered(false);
          setHasUnexportedLocalEdits(!connected);
          setIsSwitchGateOpen(!connected || stayOnWelcome);
          setStorageBlockedFallback(null);
          setMigrationNotice(
            migratedFrom
              ? `Migrated ${openedName} from ${migratedFrom} to schemaVersion 1.`
              : null
          );
          setSaveStatus(connected ? 'saved' : 'unsaved');
          setStorageError(activationError);
          succeeded = connected;
        } finally {
          pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
        }
      };

      const chained = persistQueueRef.current.then(run, run);
      persistQueueRef.current = chained;
      await chained;
      return succeeded;
    },
    []
  );

  const openFile = useCallback(async (): Promise<boolean> => {
    if (fileOperationRef.current || pendingIdbWritesRef.current > 0 || coordinatorRef.current?.hasPendingWork()) return false;
    fileOperationRef.current = true;
    setStorageError(null);
    try {
      const result = await openJsonFile();
      if (!result) return false;
      const retained = dataRef.current ?? storageBlockedFallback?.data;
      if (retained && recoveryRequiredRef.current && JSON.stringify(retained) !== JSON.stringify(result.data)) {
        setStorageError('This file differs from the recovery copy. Save recovery to a new file, or explicitly discard it before opening a different file. Nothing was overwritten.');
        return false;
      }
      return await activateOpenedLibrary(result.data, result.fileName, result.handle, result.snapshot, result.migratedFrom, result.rawText);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to open JSON file.');
      return false;
    } finally { fileOperationRef.current = false; }
  }, [activateOpenedLibrary, storageBlockedFallback]);

  const createFile = useCallback(async (): Promise<boolean> => {
    if (fileOperationRef.current || pendingIdbWritesRef.current > 0 || coordinatorRef.current?.hasPendingWork()) return false;
    if (recoveryRequiredRef.current && (dataRef.current || storageBlockedFallback)) {
      setStorageError('Save recovery to a new file or explicitly discard it before creating another library.');
      return false;
    }
    fileOperationRef.current = true;
    setStorageError(null);
    try {
      const result = await createNewJsonFile();
      if (!result) return false;
      return await activateOpenedLibrary(result.data, result.fileName, result.handle, result.snapshot, null, result.rawText);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to create JSON file.');
      return false;
    } finally { fileOperationRef.current = false; }
  }, [activateOpenedLibrary, storageBlockedFallback]);

  const saveRecoveryToFile = useCallback(async (): Promise<boolean> => {
    if (fileOperationRef.current || pendingIdbWritesRef.current > 0 || coordinatorRef.current?.hasPendingWork()) return false;
    const current = dataRef.current ?? storageBlockedFallback?.data;
    if (!current) return false;
    fileOperationRef.current = true;
    setStorageError(null);
    try {
      // This always picks a NEW empty target. Never overwrite a possibly newer file.
      const result = await createNewJsonFile(current, recoveryRawRef.current ?? storageBlockedFallback?.rawText);
      if (!result) return false;
      const saved = await activateOpenedLibrary(result.data, result.fileName, result.handle, result.snapshot, null, result.rawText, true);
      // Rescue is export-only: require a deliberate Open existing file action.
      // Keep the verified file and journal intact; never clear recovery on download.
      return saved;
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Recovery could not be saved to a new file.');
      return false;
    } finally { fileOperationRef.current = false; }
  }, [activateOpenedLibrary, storageBlockedFallback]);

  const downloadRetainedBackup = useCallback(() => {
    if (dataRef.current) {
      downloadRawRecoveryFile(recoveryRawRef.current ?? `${JSON.stringify(dataRef.current, null, 2)}\n`, fileNameRef.current);
      return;
    }
    if (storageBlockedFallback) {
      downloadRawRecoveryFile(storageBlockedFallback.rawText, storageBlockedFallback.meta.fileName);
    }
  }, [storageBlockedFallback]);

  const reloadLocalWorkingCopy = useCallback(async (): Promise<boolean> => {
    const result = await loadAndMigrateWorkingCopy();
    if (result.kind === 'corrupted') {
      setRecoveryDocument(result.preserved);
      setWorkingCopyConflict(false);
      setStorageError(result.storageError);
      setIsSwitchGateOpen(true);
      return false;
    }
    if (result.kind !== 'loaded') {
      setStorageError(
        result.kind === 'storage-blocked' || result.kind === 'migration-failed'
          ? result.error
          : 'Unable to reload local working copy.'
      );
      return false;
    }
    editBlockedRef.current = true;
    recoveryRequiredRef.current = !hasVerifiedFileCheckpoint(result.meta, result.data);
    sessionTokenRef.current += 1;
    coordinatorRef.current?.resetSession(null, null, sessionTokenRef.current);
    fileHandleRef.current = null;
    setHasFileHandle(false);
    hasFileHandleRef.current = false;
    idbVersionRef.current = result.version;
    durableDatasetIdRef.current = result.data.datasetId;
    durableRevisionRef.current = result.data.revision;
    recoveryRawRef.current = result.rawText;
    dataRef.current = result.data;
    fileNameRef.current = result.fileName;
    setData(result.data);
    setFileName(result.fileName);
    setWorkingCopyConflict(false);
    setConflictState(null);
    setPermissionLost(false);
    setStorageError(null);
    setDraftPersisted(true);
    draftPersistedRef.current = true;
    setIsSwitchGateOpen(true);
    setHasUnexportedLocalEdits(Boolean(result.meta.hasUnsavedDiskChanges));
    setSaveStatus(result.meta.hasUnsavedDiskChanges ? 'unsaved' : 'local-draft');
    return true;
  }, []);

  const downloadBackup = useCallback(() => {
    if (!dataRef.current) return;
    downloadRawRecoveryFile(recoveryRawRef.current ?? `${JSON.stringify(dataRef.current, null, 2)}\n`, fileNameRef.current);
    // A download is not proof that the linked file was updated.
  }, []);

  const retrySave = useCallback(async (): Promise<boolean> => {
    const handle = fileHandleRef.current;
    const current = dataRef.current;
    if (!handle || !current) return false;
    await persistQueueRef.current;
    if (!(await matchesWorkingCopyVersion(current, idbVersionRef.current))) {
      editBlockedRef.current = true;
      setWorkingCopyConflict(true);
      setSaveStatus('conflict');
      setStorageError('Recovery ownership changed or could not be verified. Download this recovery, then reload the current recovery copy before reconnecting.');
      return false;
    }
    const saved = await coordinatorRef.current!.flushNow(current, { requestPermission: true });
    await persistQueueRef.current;
    return saved && !editBlockedRef.current && saveStatusRef.current === 'saved';
  }, []);

  const resolveConflictKeepMine = useCallback(async (): Promise<boolean> => {
    const handle = fileHandleRef.current;
    const current = dataRef.current;
    if (!handle || !current) return false;
    await persistQueueRef.current;
    if (!(await matchesWorkingCopyVersion(current, idbVersionRef.current))) {
      editBlockedRef.current = true;
      setWorkingCopyConflict(true);
      setSaveStatus('conflict');
      setStorageError('Recovery ownership changed or could not be verified. Download this recovery, then reload the current recovery copy before reconnecting.');
      return false;
    }
    if (!conflictState) return false;
    // Confirmation authorizes only the external bytes shown in this conflict,
    // never an unconditional overwrite of a later change from another device.
    coordinatorRef.current!.updateSnapshot({
      rawText: conflictState.externalRawText,
      lastModified: conflictState.externalModified,
      size: conflictState.externalSize,
      contentHash: '',
    });
    const saved = await coordinatorRef.current!.flushNow(current, { requestPermission: true });
    await persistQueueRef.current;
    return saved && !editBlockedRef.current && saveStatusRef.current === 'saved';
  }, [conflictState]);

  const resolveConflictReloadDisk = useCallback(async (): Promise<boolean> => {
    const handle = fileHandleRef.current;
    if (!handle) return false;
    try {
      await requireFileWritePermission(handle, true);
      const result = await readFromFileHandle(handle);
      return await activateOpenedLibrary(
        result.data,
        result.fileName,
        handle,
        result.snapshot,
        result.migratedFrom,
        result.rawText
      );
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Failed to reload file from disk.');
      return false;
    }
  }, [activateOpenedLibrary]);

  const downloadPreservedRecovery = useCallback(() => {
    if (!recoveryDocument) return;
    downloadRawRecoveryFile(
      recoveryDocument.rawText,
      recoveryDocument.fileName || 'gimerra-recovery.json'
    );
  }, [recoveryDocument]);

  const discardPreservedRecovery = useCallback(async () => {
    if (!recoveryDocument || fileOperationRef.current || pendingIdbWritesRef.current > 0 || coordinatorRef.current?.hasPendingWork()) return;
    const result = await clearRecoveryInDb(recoveryDocument);
    if (!result.ok) { setStorageError(result.error); return; }
    setRecoveryDocument(null);
    if (!dataRef.current) {
      idbVersionRef.current = 0;
      if (result.activeRemains) {
        editBlockedRef.current = true;
        setWorkingCopyConflict(true);
        setStorageError('Another library is still present. Reload the current recovery copy before opening a file.');
      } else setStorageError(null);
    }
  }, [recoveryDocument]);

  const hasUnsavedWorkForClose = useCallback((): boolean => {
    if (!dataRef.current) return false;
    const status = saveStatusRef.current;
    if (status === 'conflict' || status === 'unsaved' || status === 'saving') return true;
    if (!hasFileHandleRef.current && hasUnexportedLocalEdits) return true;
    return false;
  }, [hasUnexportedLocalEdits]);

  const flushPendingSave = useCallback(async (): Promise<boolean> => {
    if (!fileHandleRef.current || !dataRef.current) return true;
    if (!coordinatorRef.current!.hasPendingWork() && saveStatusRef.current === 'saved') {
      return true;
    }
    return coordinatorRef.current!.flushNow(dataRef.current);
  }, []);

  const closeFile = useCallback(
    async (options?: { discardWorkingCopy?: boolean }): Promise<boolean> => {
      // Ephemeral switch gate: never mutate IndexedDB, revision, or saveStatus when keeping copy.
      if (!options?.discardWorkingCopy) {
        if (!dataRef.current) return true;
        setIsSwitchGateOpen(true);
        return true;
      }

      if (!dataRef.current) {
        setStorageBlockedFallback(null);
        setIsSwitchGateOpen(false);
        return true;
      }

      let cleared = false;
      pendingIdbWritesRef.current += 1;
      const run = async () => {
        try {
          const res = await clearWorkingCopyAtomic(idbVersionRef.current);
          if (!res.ok) {
            if (res.conflict) {
              setWorkingCopyConflict(true);
              setSaveStatus('conflict');
            } else {
              setStorageBlocked(true);
            }
            setStorageError(res.error);
            return;
          }

          editBlockedRef.current = true;
          recoveryRequiredRef.current = false;
          sessionTokenRef.current += 1;
          coordinatorRef.current?.resetSession(null, null, sessionTokenRef.current);
          fileHandleRef.current = null;
          setHasFileHandle(false);
          hasFileHandleRef.current = false;
          recoveryRawRef.current = null;
          dataRef.current = null;
          fileNameRef.current = 'gimerra-data.json';
          idbVersionRef.current = 0;
          durableDatasetIdRef.current = null;
          durableRevisionRef.current = null;
          setData(null);
          setFileName('gimerra-data.json');
          setSaveStatus('saved');
          setConflictState(null);
          setWorkingCopyConflict(false);
          setPermissionLost(false);
          setInterruptedSaveRecovered(false);
          setMigrationNotice(null);
          setHasUnexportedLocalEdits(false);
          setDraftPersisted(false);
          draftPersistedRef.current = false;
          setStorageError(null);
          setIsSwitchGateOpen(false);
          setStorageBlockedFallback(null);
          cleared = true;
        } finally {
          pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
        }
      };

      const chained = persistQueueRef.current.then(run, run);
      persistQueueRef.current = chained;
      await chained;
      return cleared;
    },
    []
  );

  const discardRetainedSession = useCallback(async (): Promise<boolean> => {
    if (dataRef.current) {
      return closeFile({ discardWorkingCopy: true });
    }
    setStorageBlockedFallback(null);
    setIsSwitchGateOpen(false);
    return true;
  }, [closeFile]);

  const applyAiSync = useCallback(async (
    source: GimerraDataFile,
    pending: ActiveAiSyncExport,
    report: AiSyncDiffReport,
    approvedExperiences: Set<string>,
    approvedCategories: Set<string>,
  ): Promise<void> => {
    if (!fileHandleRef.current || editBlockedRef.current || fileOperationRef.current) throw new Error('Open a writable file and wait until it is saved before applying AI changes.');
    await requireFileWritePermission(fileHandleRef.current);
    if (!pending.durable) throw new AiSyncStateError('storage-unavailable');
    assertMemorySource(source, pending);
    pendingIdbWritesRef.current += 1;
    const run = async () => {
      try {
        const current = dataRef.current;
        if (!current || !fileHandleRef.current || editBlockedRef.current || fileOperationRef.current) throw new AiSyncStateError('stale-library');
        assertMemorySource(current, pending);
        if (!draftPersistedRef.current) throw new AiSyncStateError('storage-unavailable');
        const next = applyApprovedFills(current, report, approvedExperiences, approvedCategories, pending.record.session);
        if (next === current) throw new Error('No valid blank-to-filled updates were found in the imported JSON.');
        const revision = nextRevision(current.revision, next.revision);
        if (revision === null) throw new Error('This file has reached its revision limit. Editing is paused; download a backup.');
        const stamped: GimerraDataFile = { ...next, revision, exportedAt: new Date().toISOString() };
        const handle = fileHandleRef.current;
        const coordinator = coordinatorRef.current!;
        const editSession = sessionTokenRef.current;
        const nextFileName = fileNameRef.current;
        // An AI response is not an optimistic ordinary edit. Verify its exact
        // pending ticket and canonical source in the same IDB transaction that
        // advances the revision; only publish UI changes/toast after readback.
        editBlockedRef.current = true;
        recoveryRequiredRef.current = true;
        const result = await writeWorkingCopyAtomic(
          stamped,
          buildMeta(nextFileName, {
            hasDiskTarget: handle !== null, hasUnsavedDiskChanges: handle !== null,
            snapshot: coordinator.getSnapshot(), datasetId: stamped.datasetId, revision: stamped.revision,
          }),
          idbVersionRef.current,
          { aiSyncGuard: { record: pending.record, canonical: pending.canonical } },
        );
        if (!result.ok || result.version === null) {
          if (result.committed) {
            // The atomic transaction succeeded but readback may have been
            // superseded by another writer. Do not report failure as unchanged,
            // publish stale memory or schedule a disk write.
            draftPersistedRef.current = false;
            setDraftPersisted(false);
            setWorkingCopyConflict(true);
            setSaveStatus('conflict');
            setStorageError(result.error);
            throw new Error('AI Sync may have committed, but the current recovery could not be verified. Check recovery and reconnect your file before continuing.');
          }
          if (result.conflict) {
            setWorkingCopyConflict(true);
            setSaveStatus('conflict');
            setStorageError(result.error);
            throw new AiSyncStateError('stale-library');
          }
          setSaveStatus('unsaved');
          setStorageError(result.error ?? 'AI Sync recovery could not be verified. Reconnect the file before continuing.');
          throw new Error(result.error ?? 'AI Sync was not applied. File editing is paused until recovery can be verified.');
        }
        idbVersionRef.current = result.version;
        durableDatasetIdRef.current = stamped.datasetId;
        durableRevisionRef.current = stamped.revision;
        if (sessionTokenRef.current !== editSession || dataRef.current !== current) {
          setWorkingCopyConflict(true);
          setSaveStatus('conflict');
          throw new AiSyncStateError('stale-library');
        }
        recoveryRawRef.current = `${JSON.stringify(stamped, null, 2)}\n`;
        dataRef.current = stamped;
        setData(stamped);
        draftPersistedRef.current = true;
        setDraftPersisted(true);
        setWorkingCopyConflict(false);
        setHasUnexportedLocalEdits(true);
        saveStatusRef.current = 'saving';
        setSaveStatus('saving');
        if (!handle || fileHandleRef.current !== handle || !(await coordinator.flushNow(stamped))) {
          throw new Error('AI changes were kept for recovery but were not saved to your file. Editing is paused. Retry the file save or download recovery JSON.');
        }
      } finally {
        pendingIdbWritesRef.current = Math.max(0, pendingIdbWritesRef.current - 1);
      }
    };
    const chained = persistQueueRef.current.then(run, run);
    // A rejected AI guard must not poison later ordinary save operations.
    persistQueueRef.current = chained.catch(() => {});
    await chained;
    // onSaved queues its metadata CAS after the AI transaction. Wait for it too;
    // disk success alone must not claim this tab still owns the saved revision.
    await persistQueueRef.current;
    if (saveStatusRef.current !== 'saved' || editBlockedRef.current) {
      throw new Error('The file write finished, but recovery ownership could not be verified. Reconnect before continuing.');
    }
  }, []);

  const clearStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  const dismissMigrationNotice = useCallback(() => {
    setMigrationNotice(null);
  }, []);

  const dismissInterruptedNotice = useCallback(() => {
    setInterruptedSaveRecovered(false);
  }, []);

  const dismissAssetFailureNotice = useCallback(() => {
    setAssetFailureNotice(null);
  }, []);

  const setCurrency = useCallback(
    (currency: CurrencyCode) => {
      // Display-only currency switch: NEVER mutate boughtPrice values.
      updateCurrentData((current) => {
        if (current.settings.currency === currency) return current;
        return {
          ...current,
          settings: {
            ...current.settings,
            currency,
          },
        };
      });
    },
    [updateCurrentData]
  );

  const toggleHidePrices = useCallback(() => {
    setHidePrices((prev) => !prev);
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeExplicit(true);
    setThemeState(nextTheme);
    const result = safeSetLocalItem(STORAGE_KEYS.THEME, nextTheme);
    if (!result.ok) setStorageBlocked(true);
  }, []);

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage);
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
  }, []);

  const addGame = useCallback(
    (input: NewGameInput) => {
      const today = todayIsoDate();
      const entry = normalizeSoftwareEntry({
        ...input,
        id: generateGameId(),
        addedAt: today,
        updatedAt: today,
      });
      return updateCurrentData((current) => ({
        ...current,
        games: [entry, ...current.games],
      }));
    },
    [updateCurrentData]
  );

  const updateGame = useCallback(
    (id: string, patch: GamePatch) => {
      return updateCurrentData((current) => {
        const index = current.games.findIndex(game => game.id === id);
        if (index < 0) return current;
        const original = current.games[index];
        const updated = applyMeaningfulGamePatch(original, patch, todayIsoDate());
        if (updated === original) return current;
        const games = current.games.slice();
        games[index] = updated;
        return { ...current, games };
      });
    },
    [updateCurrentData]
  );

  const deleteGame = useCallback(
    (id: string) => {
      updateCurrentData((current) => ({
        ...current,
        games: current.games.filter((game) => game.id !== id),
      }));
    },
    [updateCurrentData]
  );

  const addVocabularyItem = useCallback(
    (key: VocabularyKey, rawValue: string) => {
      const value = rawValue.trim();
      if (!value) return;
      updateCurrentData((current) => {
        const list = current.vocabularies[key];
        const exists = list.some((item) => item.toLowerCase() === value.toLowerCase());
        if (exists) return current;
        return {
          ...current,
          vocabularies: {
            ...current.vocabularies,
            [key]: [...list, value],
          },
        };
      });
    },
    [updateCurrentData]
  );

  const renameVocabularyItem = useCallback(
    (key: VocabularyKey, oldValue: string, rawNewValue: string) => {
      if (key === 'stores' && oldValue === 'N/A') return;
      const newValue = rawNewValue.trim();
      if (!newValue || newValue === oldValue) return;
      const today = todayIsoDate();

      updateCurrentData((current) => {
        const list = current.vocabularies[key];
        const collision = list.some(
          (item) => item !== oldValue && item.toLowerCase() === newValue.toLowerCase()
        );
        if (collision) return current;

        const nextList = list.map((item) => (item === oldValue ? newValue : item));
        const nextGames = current.games.map((game) => {
          if (key === 'stores' && game.gameStore === oldValue) {
            return { ...game, gameStore: newValue, updatedAt: today };
          }
          if (key === 'experiences' && game.gameplayExperience === oldValue) {
            return { ...game, gameplayExperience: newValue, updatedAt: today };
          }
          if (key === 'categories' && game.category.includes(oldValue)) {
            return {
              ...game,
              category: Array.from(
                new Set(game.category.map((tag) => (tag === oldValue ? newValue : tag)))
              ),
              updatedAt: today,
            };
          }
          return game;
        });

        return {
          ...current,
          vocabularies: {
            ...current.vocabularies,
            [key]: nextList,
          },
          games: nextGames,
        };
      });
    },
    [updateCurrentData]
  );

  const removeVocabularyItem = useCallback(
    (key: VocabularyKey, value: string) => {
      if (key === 'stores' && value === 'N/A') return;
      updateCurrentData((current) => ({
        ...current,
        vocabularies: {
          ...current.vocabularies,
          [key]: current.vocabularies[key].filter((item) => item !== value),
        },
      }));
    },
    [updateCurrentData]
  );

  // No preview during an operation or fragile in-memory state. This checks
  // existing durability refs only, never opens storage or a linked file.
  const currentDraftDurable = Boolean(dataRef.current && draftPersistedRef.current &&
    durableDatasetIdRef.current === dataRef.current.datasetId &&
    durableRevisionRef.current === dataRef.current.revision);
  const canEnterDemo = (acknowledgedRescue = false) => {
    if (isLoading || storageBlockedFallback || (recoveryDocument && !acknowledgedRescue) || workingCopyConflict ||
      conflictState || permissionLost || pendingIdbWritesRef.current > 0 ||
      coordinatorRef.current?.hasPendingWork() || fileOperationRef.current) return false;
    const current = dataRef.current;
    if (!current) return true;
    return (saveStatus === 'saved' || saveStatus === 'local-draft' || (acknowledgedRescue && isSwitchGateOpen && recoveryRequiredRef.current)) &&
      draftPersistedRef.current &&
      durableDatasetIdRef.current === current.datasetId &&
      durableRevisionRef.current === current.revision;
  };

  const requiresFileRescue = Boolean(recoveryRequiredRef.current && (dataRef.current || storageBlockedFallback));

  const retainedWorkingCopy: RetainedWorkingCopySummary | null =
    isSwitchGateOpen && data
      ? {
          fileName,
          gameCount: data.games.length,
          updatedAt: data.exportedAt,
          hasUnsavedDiskChanges:
            saveStatus === 'unsaved' || saveStatus === 'conflict' || saveStatus === 'saving',
        }
      : storageBlockedFallback
        ? {
            fileName: storageBlockedFallback.meta.fileName,
            gameCount: storageBlockedFallback.data.games.length,
            updatedAt: storageBlockedFallback.meta.updatedAt,
            hasUnsavedDiskChanges: storageBlockedFallback.meta.hasUnsavedDiskChanges,
          }
        : null;

  return {
    isLoading,
    data,
    isSwitchGateOpen,
    fileName,
    saveStatus,
    hasFileHandle,
    fsaSupported: isFileSystemAccessSupported(),
    revisionExhausted: data !== null && !canAdvanceRevision(data.revision),
    canEditNow: () => Boolean(fileHandleRef.current) && !!dataRef.current && canAdvanceRevision(dataRef.current.revision) && !editBlockedRef.current && !fileOperationRef.current && saveStatusRef.current === 'saved',
    canEdit: hasFileHandle && data !== null && canAdvanceRevision(data.revision) && saveStatus === 'saved' && !editBlockedRef.current && !workingCopyConflict && !permissionLost,
    storageBlocked,
    storageError,
    recoveryDocument,
    migrationNotice,
    interruptedSaveRecovered,
    conflictState,
    workingCopyConflict,
    permissionLost,
    assetFailureNotice,
    draftPersisted,
    currentDraftDurable,
    hasUnexportedLocalEdits,
    retainedWorkingCopy,
    requiresFileRescue,
    canEnterDemo,
    hidePrices,
    theme,
    themeExplicit,
    language,
    activeTab,
    toast,
    showToast,
    dismissToast,
    openFile,
    saveRecoveryToFile,
    createFile,
    downloadRetainedBackup,
    discardRetainedSession,
    reloadLocalWorkingCopy,
    downloadBackup,
    closeFile,
    applyAiSync,
    clearStorageError,
    retrySave,
    resolveConflictKeepMine,
    resolveConflictReloadDisk,
    downloadPreservedRecovery,
    discardPreservedRecovery,
    dismissMigrationNotice,
    dismissInterruptedNotice,
    dismissAssetFailureNotice,
    hasUnsavedWorkForClose,
    flushPendingSave,
    setCurrency,
    toggleHidePrices,
    setTheme,
    setLanguage,
    setActiveTab,
    addGame,
    updateGame,
    deleteGame,
    addVocabularyItem,
    renameVocabularyItem,
    removeVocabularyItem,
  };
}
