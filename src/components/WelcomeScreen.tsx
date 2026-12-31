import {
  AlertCircle,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Play,
} from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language } from '../types/game';

interface WelcomeScreenProps {
  lang: Language;
  fsaSupported: boolean;
  error: string | null;
  busy: boolean;
  demoBlocked: boolean;
  demoError: boolean;
  onTryDemo: () => void;
  onOpenFile: () => void;
  onCreateFile: () => void;
}

export function WelcomeScreen({
  lang,
  fsaSupported,
  error,
  busy,
  demoBlocked,
  demoError,
  onTryDemo,
  onOpenFile,
  onCreateFile,
}: WelcomeScreenProps) {
  const t = getStrings(lang);

  return (
    <section className="erra-welcome-card" aria-labelledby="gimerra-welcome-title">
      <h1 id="gimerra-welcome-title" className="erra-welcome-title">{t.welcomeTitle}</h1>
      <p className="erra-welcome-subtitle">{fsaSupported ? t.fileStartHelp : t.welcomeSubtitle}</p>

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
      </div>
      {!fsaSupported && <p id="welcome-file-access-help" className="erra-welcome-help">{t.fallbackStorageNote}</p>}
      <div className="erra-welcome-demo-help">
        <p id="demo-entry-help" className="erra-welcome-help">{demoBlocked ? t.demoBlocked : t.demoHint}</p>
        {demoError && (
          <p role="alert" className="erra-welcome-demo-error rounded-xl border border-hairline bg-elevated text-ink">{t.demoStorageError}</p>
        )}
      </div>

      <div className="erra-welcome-privacy">
        <HardDrive aria-hidden="true" strokeWidth={1.75} />
        <div className="erra-welcome-privacy-copy">
          <p>{t.localFirstNote}</p>
          <p>{t.localFileTransferNote}</p>
        </div>
      </div>
    </section>
  );
}
