import { useState } from 'react';
import {
  AlertCircle,
  Download,
  FilePlus2,
  FolderOpen,
  HardDrive,
  RotateCcw,
  Play,
  Trash2,
} from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language, RetainedWorkingCopySummary } from '../types/game';

interface WelcomeScreenProps {
  lang: Language;
  fsaSupported: boolean;
  error: string | null;
  retainedWorkingCopy: RetainedWorkingCopySummary | null;
  retainedCopyDurable: boolean;
  busy: boolean;
  demoBlocked: boolean;
  demoError: boolean;
  onTryDemo: () => void;
  onOpenFile: () => void;
  onCreateFile: () => void;
  canResumeLinked: boolean;
  onSaveRecovery: () => void;
  onResumeRetained: () => void;
  onDownloadRetainedBackup: () => void;
  onDiscardRetained: () => void;
}

export function WelcomeScreen({
  lang,
  fsaSupported,
  error,
  retainedWorkingCopy,
  retainedCopyDurable,
  busy,
  demoBlocked,
  demoError,
  onTryDemo,
  onOpenFile,
  onCreateFile,
  canResumeLinked,
  onSaveRecovery,
  onResumeRetained,
  onDownloadRetainedBackup,
  onDiscardRetained,
}: WelcomeScreenProps) {
  const t = getStrings(lang);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  return (
    <section className="erra-welcome-card" aria-labelledby="gimerra-welcome-title">
      <h1 id="gimerra-welcome-title" className="erra-welcome-title">{t.welcomeTitle}</h1>
      <p className="erra-welcome-subtitle">{fsaSupported ? t.fileStartHelp : t.welcomeSubtitle}</p>

      {retainedWorkingCopy && (
        <section className="erra-welcome-recovery" data-erra-welcome-recovery aria-labelledby="gimerra-welcome-recovery-title">
          <h2 id="gimerra-welcome-recovery-title">{retainedCopyDurable ? t.resumeSessionTitle : t.temporaryCopy}</h2>
          <p className="erra-welcome-recovery-file">
            {retainedWorkingCopy.fileName} · <span className="tabular-nums-clean">{retainedWorkingCopy.gameCount}</span> {t.gamesUnit}
          </p>
          {retainedWorkingCopy.hasUnsavedDiskChanges && (
            <span className="erra-welcome-recovery-warning rounded-full bg-tier-d text-ink-fixed">{t.unsavedChanges}</span>
          )}
          <p className="erra-welcome-recovery-detail">
            {retainedCopyDurable ? t.retainedCopyDetail : t.temporaryCopyDetail}
          </p>
          <div className="erra-welcome-recovery-actions">
            <button
              type="button"
              onClick={onDownloadRetainedBackup}
              disabled={busy}
              className="erra-welcome-action erra-welcome-secondary"
            >
              <Download aria-hidden="true" strokeWidth={1.75} />
              <span>{t.downloadRecovery}</span>
            </button>
            <button
              type="button"
              onClick={canResumeLinked ? onResumeRetained : onSaveRecovery}
              disabled={busy || !fsaSupported}
              className="erra-welcome-action erra-welcome-recovery-primary"
            >
              <RotateCcw aria-hidden="true" strokeWidth={1.75} />
              <span>{canResumeLinked ? t.resumeSessionAction : t.saveRecoveryFile}</span>
            </button>
          </div>
        </section>
      )}

      {error && (
        <div role="alert" className="erra-welcome-error">
          <AlertCircle aria-hidden="true" className="text-coral" strokeWidth={1.75} />
          <div className="min-w-0">
            <p className="font-medium">{t.invalidFileError}</p>
            <p className="text-sm text-muted">{error}</p>
          </div>
        </div>
      )}

      <div className="erra-welcome-actions">
        <button type="button" onClick={onOpenFile} disabled={busy || !fsaSupported} aria-describedby={!fsaSupported ? 'welcome-file-access-help' : undefined} className="erra-welcome-action erra-welcome-primary">
          <FolderOpen aria-hidden="true" strokeWidth={1.75} />
          <span>{t.openFile}</span>
        </button>
        <button type="button" onClick={onCreateFile} disabled={busy || !fsaSupported} aria-describedby={!fsaSupported ? 'welcome-file-access-help' : undefined} className="erra-welcome-action erra-welcome-secondary">
          <FilePlus2 aria-hidden="true" strokeWidth={1.75} />
          <span>{t.createNewFile}</span>
        </button>
      </div>
      {retainedWorkingCopy && (
        <button
          type="button"
          onClick={() => {
            if (busy) return;
            if (!confirmDiscard) {
              setConfirmDiscard(true);
              return;
            }
            setConfirmDiscard(false);
            onDiscardRetained();
          }}
          disabled={busy}
          aria-describedby="gimerra-welcome-recovery-title"
          className="erra-welcome-action erra-welcome-secondary erra-welcome-discard"
        >
          <Trash2 aria-hidden="true" strokeWidth={1.75} />
          <span>{confirmDiscard ? t.confirmDiscardLocalCopy : t.discardLocalCopy}</span>
        </button>
      )}
      {!fsaSupported && <p id="welcome-file-access-help" className="erra-welcome-help">{t.fallbackStorageNote}</p>}

      <div className="erra-welcome-demo">
        <button
          id="try-demo"
          type="button"
          onClick={onTryDemo}
          disabled={demoBlocked}
          aria-describedby="demo-entry-help"
          className="erra-welcome-action erra-welcome-secondary"
        >
          <Play aria-hidden="true" strokeWidth={1.75} />
          <span>{t.tryDemo}</span>
        </button>
        <p id="demo-entry-help" className="erra-welcome-help">{demoBlocked ? t.demoBlocked : t.demoHint}</p>
        {demoError && (
          <p role="alert" className="erra-welcome-demo-error rounded-xl border border-hairline bg-elevated text-ink">{t.demoStorageError}</p>
        )}
      </div>

      <div className="erra-welcome-privacy">
        <HardDrive aria-hidden="true" strokeWidth={1.75} />
        <div className="erra-welcome-privacy-copy">
          <p>{t.localFirstNote}</p>
          <p>{t.localFileTransferNote}{fsaSupported ? ` ${t.fsaSupportedNote}` : ''}</p>
        </div>
      </div>
    </section>
  );
}
