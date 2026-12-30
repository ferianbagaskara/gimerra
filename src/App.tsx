import { FramedSelect } from './components/FramedSelect';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DisclosurePanel, MAIN_CONTENT_ID, SkipToMain } from './components/AccessibilityPrimitives';
import {
  AlertTriangle,
  BookMarked,
  ChevronDown,
  Check,
  FileJson,
  ShieldAlert,
  Download,
  Eye,
  EyeOff,
  FolderOutput,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { DemoPreview } from './components/DemoPreview';
import { Navigation } from './components/Navigation';
import { readDemoPreferences, isDemoActive, setDemoActive, type DemoPreferences } from './lib/demo';
import { getFilePresentation } from './lib/filePresentation';
import { BrandLogo } from './components/BrandLogo';
import { AiSyncModal } from './components/modals/AiSyncModal';
import { GameFormModal } from './components/modals/GameFormModal';
import { SafeCloseModal } from './components/modals/SafeCloseModal';
import { VocabularyManagerModal } from './components/modals/VocabularyManagerModal';
import { RecoveryBanner } from './components/RecoveryBanner';
import { InsightsView } from './components/views/InsightsView';
import { LibraryView } from './components/views/LibraryView';
import { OverviewView } from './components/views/OverviewView';
import { WelcomeScreen } from './components/WelcomeScreen';
import { useGimerraStore } from './hooks/useGimerraStore';
import { CURRENCY_META } from './lib/defaults';
import { getStrings } from './lib/i18n';
import type { CurrencyCode, GameEntry, SaveStatus } from './types/game';

const CURRENCY_CODES: CurrencyCode[] = ['IDR', 'USD', 'JPY', 'EUR', 'GBP'];

type OpenMenu = 'file' | 'settings' | null;

const STATUS_DOT_CLASS: Record<SaveStatus, string> = {
  saved: 'bg-success',
  'local-draft': 'bg-info',
  saving: 'bg-warning',
  unsaved: 'bg-danger',
  conflict: 'bg-danger',
};
const STATUS_SYMBOL = { saved: Check, 'local-draft': FileJson, saving: RefreshCw, unsaved: AlertTriangle, conflict: ShieldAlert } as const;
const FILE_ACTIONS_ID = 'gimerra-file-actions';
const SETTINGS_ACTIONS_ID = 'gimerra-settings-actions';


export function App() {
  const [demo, setDemo] = useState<DemoPreferences | null>(() =>
    isDemoActive() ? readDemoPreferences() : null
  );
  // Preserve the original live hook and unload protection in this tab.
  // On a fresh demo reload, no live hook (or working copy hydration) exists.
  const [liveMounted, setLiveMounted] = useState(() => !isDemoActive());
  const startDemo = (preferences: DemoPreferences) => {
    if (!setDemoActive(true)) return false;
    setDemo(preferences);
    return true;
  };
  const exitDemo = () => {
    if (!setDemoActive(false)) return false;
    setLiveMounted(true);
    setDemo(null);
    return true;
  };
  return (
    <>
      {liveMounted && <LiveApp previewActive={demo !== null} onStartDemo={startDemo} />}
      {demo && <DemoPreview preferences={demo} onExit={exitDemo} />}
    </>
  );
}

function LiveApp({
  previewActive,
  onStartDemo,
}: {
  previewActive: boolean;
  onStartDemo: (preferences: DemoPreferences) => boolean;
}) {
  const {
    isLoading,
    data,
    isSwitchGateOpen,
    fileName,
    saveStatus,
    hasFileHandle,
    fsaSupported,
    storageBlocked,
    storageError,
    currentDraftDurable,
    canEnterDemo,
    recoveryDocument,
    migrationNotice,
    interruptedSaveRecovered,
    conflictState,
    workingCopyConflict,
    permissionLost,
    assetFailureNotice,
    retainedWorkingCopy,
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
    canEdit,
    canEditNow,
    revisionExhausted,
    canResumeLinked,
    createFile,
    resumeRetainedSession,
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
  } = useGimerraStore(!previewActive);

  const t = getStrings(language);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [vocabModalOpen, setVocabModalOpen] = useState(false);
  const [aiSyncOpen, setAiSyncOpen] = useState(false);
  const [safeCloseOpen, setSafeCloseOpen] = useState(false);
  const [gameModal, setGameModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    game: GameEntry | null;
  }>({ open: false, mode: 'add', game: null });

  const [demoError, setDemoError] = useState(false);
  const [inlineDraftActive, setInlineDraftActive] = useState(false);
  const inlineDraftRef = useRef(false);
  const trackInlineDraft = (active: boolean) => {
    inlineDraftRef.current = active;
    setInlineDraftActive(active);
  };
  const guardInlineDraft = () => {
    if (!inlineDraftRef.current) return false;
    showToast(
      language === 'id' ? 'Perbaiki harga atau tekan Escape untuk membatalkan.' : 'Correct the price or press Escape to cancel.',
      'warning'
    );
    return true;
  };
  useEffect(() => {
    if (!inlineDraftActive) return;
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', preventUnload);
    return () => window.removeEventListener('beforeunload', preventUnload);
  }, [inlineDraftActive]);
  const [fileActionBusy, setFileActionBusy] = useState(false);
  const fileActionRef = useRef(false);
  const [pendingAiActivity, setPendingAiActivity] = useState(0);
  const pendingAiActivityRef = useRef(0);
  const trackAiActivity = useCallback((delta: 1 | -1) => {
    pendingAiActivityRef.current += delta;
    setPendingAiActivity(pendingAiActivityRef.current);
  }, []);
  const runFileAction = async (action: () => Promise<unknown>) => {
    if (guardInlineDraft() || fileActionRef.current) return;
    fileActionRef.current = true;
    setFileActionBusy(true);
    try {
      await action();
    } finally {
      fileActionRef.current = false;
      setFileActionBusy(false);
    }
  };
  const demoBlocked = inlineDraftActive || fileActionBusy || pendingAiActivity > 0 || !canEnterDemo();
  const handleTryDemo = () => {
    if (guardInlineDraft() || fileActionRef.current || pendingAiActivityRef.current > 0 || !canEnterDemo()) {
      showToast(t.demoBlocked, 'warning');
      return;
    }
    setOpenMenu(null);
    setDemoError(!onStartDemo({ theme, themeExplicit, language, hidePrices }));
  };
  const wasPreviewRef = useRef(false);
  useEffect(() => {
    if (wasPreviewRef.current && !previewActive) {
      document.getElementById('try-demo')?.focus();
    }
    wasPreviewRef.current = previewActive;
  }, [previewActive]);

  // Only explicit gate↔live transitions move focus; initial hydration and
  // ordinary edits leave the user's keyboard position alone.
  const screen = previewActive ? 'preview' : isLoading ? 'loading' : (!data || isSwitchGateOpen) ? 'welcome' : 'live';
  const previousScreen = useRef(screen);
  useLayoutEffect(() => {
    const previous = previousScreen.current;
    previousScreen.current = screen;
    if ((previous === 'welcome' && screen === 'live') || (previous === 'live' && screen === 'welcome')) {
      document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [screen]);

  const fileMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const fileButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;

    const disclosure = () => openMenu === 'file' ? fileMenuRef.current : settingsMenuRef.current;
    const contains = (target: EventTarget | null) => target instanceof Node && Boolean(disclosure()?.contains(target));
    // Ordinary Tab order may leave the disclosure. Close without taking focus
    // away from the next control; pointer/touch departure follows the same rule.
    const handleOutside = (event: Event) => {
      if (!contains(event.target)) setOpenMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !contains(event.target)) return;
      event.preventDefault();
      setOpenMenu(null);
      (openMenu === 'file' ? fileButtonRef.current : settingsButtonRef.current)?.focus();
    };

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('focusin', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('focusin', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const presentation = getFilePresentation({
    saveStatus,
    hasFileHandle,
    draftPersisted: currentDraftDurable,
    permissionLost,
    workingCopyConflict,
  });
  const statusLabel = t[presentation.label];
  const statusCompactLabel = t[presentation.compactLabel];
  const statusDetailLabel = t[presentation.detail];
  const statusDot = STATUS_DOT_CLASS[presentation.status];
  const StatusSymbol = STATUS_SYMBOL[presentation.status];

  const handleRequestCloseFile = () => {
    fileButtonRef.current?.focus();
    setOpenMenu(null);
    if (hasUnsavedWorkForClose()) {
      setSafeCloseOpen(true);
      return;
    }
    void runFileAction(async () => {
      await flushPendingSave();
      await closeFile();
      showToast(
        currentDraftDurable ? t.sessionRetainedToast : t.temporaryResumeToast,
        currentDraftDurable ? 'info' : 'warning'
      );
    });
  };

  const handleDownloadBackupWithToast = () => {
    downloadBackup();
    showToast(t.backupDownloadedToast);
  };

  const renderRecoveryBanner = () => (
    <>
      {revisionExhausted && (
        <div role="alert" className="mb-4 rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-semibold">{t.revisionLimitTitle}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{t.revisionLimitHelp}</p>
              </div>
            </div>
            <button type="button" onClick={handleDownloadBackupWithToast} className="inline-flex min-h-[var(--erra-control-height-desktop)] items-center gap-1.5 rounded-full border border-control bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]">
              <Download className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
              <span>{t.downloadBackup}</span>
            </button>
          </div>
        </div>
      )}
      {workingCopyConflict && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-hairline bg-surface p-4 text-sm text-ink"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="font-semibold">{t.idbConflictTitle}</div>
                {storageError && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{storageError}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadBackupWithToast}
                className="inline-flex min-h-[var(--erra-control-height-desktop)] items-center gap-1.5 rounded-full bg-coral px-3.5 py-1.5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[36px]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.downloadMyCopy}</span>
              </button>
              <button
                type="button"
                onClick={() => void runFileAction(reloadLocalWorkingCopy)}
                className="inline-flex min-h-[var(--erra-control-height-desktop)] items-center gap-1.5 rounded-full border border-control bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                <span>{t.reloadLocalCopy}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <RecoveryBanner
        lang={language}
        storageBlocked={storageBlocked}
        recoveryDocument={recoveryDocument}
        conflictState={conflictState}
        permissionLost={permissionLost}
        assetFailureNotice={assetFailureNotice}
        migrationNotice={migrationNotice}
        interruptedSaveRecovered={interruptedSaveRecovered}
        hasFileHandle={hasFileHandle}
        storageError={workingCopyConflict ? null : storageError}
        onDownloadPreserved={downloadPreservedRecovery}
        onDiscardPreserved={() => void runFileAction(discardPreservedRecovery)}
        onConflictKeepMine={() =>
          void runFileAction(async () => {
            if (await resolveConflictKeepMine()) showToast(t.savedToDiskToast);
          })
        }
        onConflictReloadDisk={() => void runFileAction(resolveConflictReloadDisk)}
        onDownloadMyCopy={handleDownloadBackupWithToast}
        onRetrySave={() =>
          void runFileAction(async () => {
            if (await retrySave()) showToast(t.savedToDiskToast);
          })
        }
        onDismissMigration={dismissMigrationNotice}
        onDismissInterrupted={dismissInterruptedNotice}
        onDismissAssetFailure={dismissAssetFailureNotice}
        onClearStorageError={clearStorageError}
      />
    </>
  );

  const openAddGameModal = () => { if (!guardInlineDraft() && canEditNow()) setGameModal({ open: true, mode: 'add', game: null }); };
  const openEditGameModal = (game: GameEntry) => { if (!guardInlineDraft() && canEditNow()) setGameModal({ open: true, mode: 'edit', game }); };
  const closeGameModal = () => setGameModal((prev) => ({ ...prev, open: false }));

  const renderSettingsPopover = (includeLibrarySettings: boolean) => (
    <DisclosurePanel id={SETTINGS_ACTIONS_ID} label={t.settings} open={openMenu === 'settings'}
      className="fixed left-4 right-4 top-[72px] z-40 rounded-2xl border border-hairline bg-elevated p-4 sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-72"
    >
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">{t.appearance}</div>
          <div className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1">
            <button
              type="button"
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
              className={`flex min-h-[var(--erra-control-height-desktop)] items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium lg:min-h-[34px] ${
                theme === 'light'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              <Sun className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.light}</span>
            </button>
            <button
              type="button"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
              className={`flex min-h-[var(--erra-control-height-desktop)] items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium lg:min-h-[34px] ${
                theme === 'dark'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              <Moon className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.dark}</span>
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-xs font-medium text-muted">{t.language}</div>
          <div className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1">
            <button
              type="button"
              aria-pressed={language === 'en'}
              onClick={() => setLanguage('en')}
              className={`min-h-[var(--erra-control-height-desktop)] rounded-full py-1.5 text-xs font-medium lg:min-h-[34px] ${
                language === 'en'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.english}
            </button>
            <button
              type="button"
              aria-pressed={language === 'id'}
              onClick={() => setLanguage('id')}
              className={`min-h-[var(--erra-control-height-desktop)] rounded-full py-1.5 text-xs font-medium lg:min-h-[34px] ${
                language === 'id'
                  ? 'bg-active-pill text-active-ink'
                  : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.indonesia}
            </button>
          </div>
        </div>

        {includeLibrarySettings && data && (
          <>
            <div>
              <label
                htmlFor="gimerra-currency-select"
                className="mb-1.5 block text-xs font-medium text-muted"
              >
                {t.currency}
              </label>
              <FramedSelect
                id="gimerra-currency-select"
                aria-describedby="gimerra-currency-help"
                disabled={!canEdit}
                value={data.settings.currency}
                onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
                className="h-[var(--erra-control-height-touch)] w-full rounded-xl border border-control bg-surface px-3 text-sm font-medium text-ink lg:h-[var(--erra-control-height-desktop)]"
              >
                {CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCY_META[code].label}
                  </option>
                ))}
              </FramedSelect>
              <p id="gimerra-currency-help" className="mt-1.5 text-xs leading-snug text-muted">{t.currencyNote}</p>
            </div>

            <div className="border-t border-hairline pt-3">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  settingsButtonRef.current?.focus();
                  setOpenMenu(null);
                  if (canEditNow()) setVocabModalOpen(true);
                }}
                className="flex min-h-[var(--erra-control-height-touch)] w-full items-center justify-between rounded-xl border border-control bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle disabled:opacity-60 lg:min-h-[var(--erra-control-height-desktop)]"
              >
                <span className="flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-muted" strokeWidth={1.75} />
                  <span>{t.manageVocabularies}</span>
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </DisclosurePanel>
  );

  const renderToast = () =>
    toast && (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full border border-hairline bg-elevated px-4 py-2 text-xs font-medium text-ink lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0"
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            toast.tone === 'warning' ? 'bg-warning' : 'bg-success'
          }`}
          aria-hidden="true"
        />
        <span className="truncate">{toast.message}</span>
        <button
          type="button"
          aria-label={t.dismiss}
          onClick={dismissToast}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted hover:bg-subtle hover:text-ink"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    );

  if (previewActive) return null;

  if (isLoading) {
    return (
      <div className="erra-welcome-shell">
        <SkipToMain label={t.skipToMain} />
        <header className="erra-welcome-header">
          <BrandLogo />
        </header>
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="erra-welcome-main focus:outline-none">
          <div
            role="status"
            aria-live="polite"
            className="erra-welcome-stack erra-welcome-card erra-welcome-loading"
          >
            {t.loadingLibrary}
          </div>
        </main>
      </div>
    );
  }

  if (!data || isSwitchGateOpen) {
    return (
      <div className="erra-welcome-shell">
        <SkipToMain label={t.skipToMain} />
        <header className="erra-welcome-header">
          <BrandLogo />
          <div ref={settingsMenuRef} className="relative">
            <button
              ref={settingsButtonRef}
              type="button"
              aria-label={t.settings}
              aria-expanded={openMenu === 'settings'}
              aria-controls={SETTINGS_ACTIONS_ID}
              onClick={() => { if (!guardInlineDraft()) setOpenMenu((cur) => (cur === 'settings' ? null : 'settings')); }}
              className="erra-welcome-settings"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {renderSettingsPopover(false)}
          </div>
        </header>

        <main id={MAIN_CONTENT_ID} tabIndex={-1} className="erra-welcome-main focus:outline-none">
          <div className="erra-welcome-stack">
            {renderRecoveryBanner()}
            <WelcomeScreen
              lang={language}
              fsaSupported={fsaSupported}
              error={null}
              retainedWorkingCopy={retainedWorkingCopy}
              retainedCopyDurable={currentDraftDurable}
              busy={fileActionBusy}
              demoBlocked={demoBlocked}
              demoError={demoError}
              onTryDemo={handleTryDemo}
              onOpenFile={() => void runFileAction(openFile)}
              onCreateFile={() => void runFileAction(createFile)}
              canResumeLinked={canResumeLinked}
              onSaveRecovery={() => void runFileAction(saveRecoveryToFile)}
              onResumeRetained={resumeRetainedSession}
              onDownloadRetainedBackup={() => {
                downloadRetainedBackup();
                showToast(t.backupDownloadedToast);
              }}
              onDiscardRetained={() => void runFileAction(discardRetainedSession)}
            />
          </div>
        </main>
        {renderToast()}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SkipToMain label={t.skipToMain} />
      <p role="status" aria-live="polite" aria-atomic="true" data-gimerra-file-status className="sr-only">{statusLabel}</p>
      <header className="mx-auto flex h-[var(--erra-layout-header-mobile)] w-full max-w-[var(--erra-layout-max-width)] items-center justify-between gap-2 px-[var(--erra-layout-gutter-mobile)] lg:px-[var(--erra-layout-gutter-desktop)] lg:grid lg:h-[var(--erra-layout-header-desktop)] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-[var(--erra-navigation-outer-gap)] lg:items-center">
        <div className="min-w-0 shrink-0 lg:justify-self-start">
          <BrandLogo />
        </div>

        <Navigation activeTab={activeTab} setActiveTab={tab => { if (!guardInlineDraft()) setActiveTab(tab); }} lang={language} />

        <div className="flex shrink-0 items-center gap-1 sm:gap-2 lg:justify-self-end">
          <div ref={fileMenuRef} className="relative">
            <button
              ref={fileButtonRef}
              type="button"
              aria-label={`${statusLabel} — ${fileName}`}
              aria-expanded={openMenu === 'file'}
              aria-controls={FILE_ACTIONS_ID}
              title={statusLabel}
              onClick={() => { if (!guardInlineDraft()) setOpenMenu((cur) => (cur === 'file' ? null : 'file')); }}
              className="flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] items-center justify-center gap-1.5 rounded-full border border-control bg-elevated text-sm font-medium text-ink transition-colors hover:bg-subtle sm:w-auto sm:gap-2 sm:px-3.5 lg:h-[var(--erra-control-height-desktop)]"
            >
              <span
                className={`hidden h-2 w-2 shrink-0 rounded-full sm:block ${statusDot}`}
                aria-hidden="true"
              />
              <StatusSymbol className="h-4 w-4 text-ink sm:hidden" aria-hidden="true" data-file-state={presentation.status} strokeWidth={1.75} />
              <span className="hidden whitespace-nowrap sm:inline">{statusCompactLabel}</span>
              <ChevronDown className="hidden h-4 w-4 text-muted sm:block" strokeWidth={1.75} />
            </button>

              <DisclosurePanel id={FILE_ACTIONS_ID} label={t.fileActions} open={openMenu === 'file'}
                className="fixed left-4 right-4 top-[72px] z-40 rounded-2xl border border-hairline bg-elevated p-2 sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-64"
              >
                <div className="px-3 py-2">
                  <div className="truncate text-sm font-semibold text-ink">{fileName}</div>
                  <div className="mt-0.5 flex items-start gap-1.5 text-xs text-muted">
                    <span
                      className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 break-words">{statusDetailLabel}</span>
                  </div>
                </div>

                <div className="my-1 border-t border-hairline" />

                {hasFileHandle && (saveStatus === 'unsaved' || permissionLost) && (
                  <button
                    type="button"
                    onClick={() => {
                      fileButtonRef.current?.focus();
                      setOpenMenu(null);
                      void runFileAction(async () => {
                        if (await retrySave()) showToast(t.savedToDiskToast);
                      });
                    }}
                    className="flex min-h-[var(--erra-control-height-touch)] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                  >
                    <RefreshCw className="h-4 w-4 shrink-0 text-coral" strokeWidth={1.75} />
                    <span>{permissionLost ? t.reauthorizeSave : t.retrySave}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    handleDownloadBackupWithToast();
                    fileButtonRef.current?.focus();
                    setOpenMenu(null);
                  }}
                  className="flex min-h-[var(--erra-control-height-touch)] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                >
                  <Download className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span>{t.downloadBackup}</span>
                </button>

                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => {
                    fileButtonRef.current?.focus();
                    setOpenMenu(null);
                    if (canEditNow()) setAiSyncOpen(true);
                  }}
                  className="flex min-h-[var(--erra-control-height-touch)] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle disabled:opacity-60 lg:min-h-[38px]"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span>{t.aiSync}</span>
                </button>

                <div className="my-1 border-t border-hairline" />

                <button
                  type="button"
                  onClick={handleRequestCloseFile}
                  className="flex min-h-[var(--erra-control-height-touch)] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-subtle lg:min-h-[38px]"
                >
                  <FolderOutput className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                  <span>{t.closeSwitchFile}</span>
                </button>
              </DisclosurePanel>
          </div>

          <button
            type="button"
            aria-label={hidePrices ? t.showPrices : t.hidePrices}
            data-gimerra-cancel-price
            aria-pressed={hidePrices}
            onClick={() => { trackInlineDraft(false); toggleHidePrices(); }}
            className="flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] items-center justify-center rounded-full border border-control bg-elevated text-muted transition-colors hover:text-ink lg:h-[var(--erra-control-height-desktop)] lg:w-[var(--erra-control-height-desktop)]"
          >
            {hidePrices ? (
              <EyeOff className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Eye className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>

          <div ref={settingsMenuRef} className="relative">
            <button
              ref={settingsButtonRef}
              type="button"
              aria-label={t.settings}
              aria-expanded={openMenu === 'settings'}
              aria-controls={SETTINGS_ACTIONS_ID}
              onClick={() => { if (!guardInlineDraft()) setOpenMenu((cur) => (cur === 'settings' ? null : 'settings')); }}
              className="flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] items-center justify-center rounded-full border border-control bg-elevated text-muted transition-colors hover:text-ink lg:h-[var(--erra-control-height-desktop)] lg:w-[var(--erra-control-height-desktop)]"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {renderSettingsPopover(true)}
          </div>

          <button
            type="button"
            aria-label={t.addGame}
            title={t.addGame}
            disabled={!canEdit}
            onClick={openAddGameModal}
            className="gimerra-add-action flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] items-center justify-center gap-1.5 rounded-full bg-coral text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover sm:w-auto sm:px-4 lg:h-[var(--erra-control-height-desktop)]"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span className="hidden whitespace-nowrap sm:inline">{t.addGame}</span>
          </button>
        </div>
      </header>

      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="mx-auto w-full max-w-[var(--erra-layout-max-width)] px-[var(--erra-layout-gutter-mobile)] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-[var(--erra-layout-page-top)] lg:px-[var(--erra-layout-gutter-desktop)] lg:pb-16">
        {renderRecoveryBanner()}

        {activeTab === 'overview' && (
          <OverviewView
            games={data.games}
            currency={data.settings.currency}
            hidePrices={hidePrices}
            lang={language}
            onUpdateGame={canEdit ? updateGame : undefined}
            onOpenAiSync={canEdit ? () => { if (canEditNow()) setAiSyncOpen(true); } : undefined}
            onSelectGame={canEdit ? openEditGameModal : undefined}
            onOpenLibrary={() => setActiveTab('library')}
            onOpenAddGame={canEdit ? openAddGameModal : undefined}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            games={data.games}
            vocabularies={data.vocabularies}
            currency={data.settings.currency}
            hidePrices={hidePrices}
            lang={language}
            onSelectGame={openEditGameModal}
            onUpdateGame={updateGame}
            onPriceDraftChange={trackInlineDraft}
            editingDisabled={!canEdit || gameModal.open || aiSyncOpen || vocabModalOpen || fileActionBusy}
            onOpenAddGame={canEdit ? openAddGameModal : undefined}
            onOpenAiSync={canEdit ? () => { if (canEditNow()) setAiSyncOpen(true); } : undefined}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            games={data.games}
            currency={data.settings.currency}
            hidePrices={hidePrices}
            lang={language}
          />
        )}
      </main>

      <Navigation activeTab={activeTab} setActiveTab={tab => { if (!guardInlineDraft()) setActiveTab(tab); }} lang={language} mobile />

      {renderToast()}

      <VocabularyManagerModal
        open={vocabModalOpen}
        disabled={!canEdit}
        lang={language}
        vocabularies={data.vocabularies}
        onClose={() => setVocabModalOpen(false)}
        onAdd={addVocabularyItem}
        onRename={renameVocabularyItem}
        onRemove={removeVocabularyItem}
      />

      <GameFormModal
        open={gameModal.open && canEdit}
        mode={gameModal.mode}
        initialGame={gameModal.game}
        vocabularies={data.vocabularies}
        currency={data.settings.currency}
        hidePrices={hidePrices}
        lang={language}
        onClose={closeGameModal}
        onCreate={addGame}
        onUpdate={updateGame}
        onDelete={deleteGame}
      />

      <AiSyncModal
        open={aiSyncOpen}
        data={data}
        lang={language}
        onClose={() => setAiSyncOpen(false)}
        onPendingActivityChange={trackAiActivity}
        onApplyData={async (source, pending, report, experiences, categories) => {
          await applyAiSync(source, pending, report, experiences, categories);
          showToast(t.aiSyncAppliedToast);
        }}
      />

      <SafeCloseModal
        open={safeCloseOpen}
        lang={language}
        saveStatus={saveStatus}
        hasFileHandle={hasFileHandle}
        currentDraftDurable={currentDraftDurable}
        onCancel={() => setSafeCloseOpen(false)}
        onDownloadBackup={handleDownloadBackupWithToast}
        onRetrySave={() => {
          void runFileAction(async () => {
            if (await retrySave()) {
              setSafeCloseOpen(false);
              await closeFile();
              showToast(t.savedToDiskToast);
            }
          });
        }}
        onKeepCopyAndSwitch={() => {
          setSafeCloseOpen(false);
          void runFileAction(async () => {
            await closeFile({ discardWorkingCopy: false });
            showToast(
              currentDraftDurable ? t.sessionRetainedToast : t.temporaryResumeToast,
              currentDraftDurable ? 'info' : 'warning'
            );
          });
        }}
        onDiscardAndClose={() => {
          setSafeCloseOpen(false);
          void runFileAction(() => closeFile({ discardWorkingCopy: true }));
        }}
      />
    </div>
  );
}
