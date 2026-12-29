import { AlertTriangle, Download, RefreshCw, X } from 'lucide-react';
import { getStrings } from '../../lib/i18n';
import type { Language, SaveStatus } from '../../types/game';
import { AccessibleDialog } from '../AccessibleDialog';

interface SafeCloseModalProps {
  open: boolean;
  lang: Language;
  saveStatus: SaveStatus;
  hasFileHandle: boolean;
  currentDraftDurable: boolean;
  onCancel: () => void;
  onDownloadBackup: () => void;
  onRetrySave: () => void;
  onKeepCopyAndSwitch: () => void;
  onDiscardAndClose: () => void;
}

export function SafeCloseModal({
  open,
  lang,
  saveStatus,
  hasFileHandle,
  currentDraftDurable,
  onCancel,
  onDownloadBackup,
  onRetrySave,
  onKeepCopyAndSwitch,
  onDiscardAndClose,
}: SafeCloseModalProps) {
  const t = getStrings(lang);

  const description = !currentDraftDurable
    ? t.safeCloseTemporaryDesc
    : saveStatus === 'conflict'
      ? t.safeCloseConflictDesc
      : saveStatus === 'local-draft'
        ? t.safeCloseLocalDraftDesc
        : t.safeCloseUnsavedDesc;

  return (
    <AccessibleDialog
      open={open}
      onClose={onCancel}
      labelledBy="gimerra-safe-close-title"
      maxWidthClass="max-w-md"
      panelClassName="rounded-2xl border border-hairline bg-elevated p-5 text-ink md:rounded-3xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 shrink-0 text-coral" strokeWidth={1.75} />
          <h2 id="gimerra-safe-close-title" className="text-[length:var(--erra-typography-subheading-size)] font-semibold">
            {t.safeCloseTitle}
          </h2>
        </div>
        <button
          type="button"
          aria-label={t.cancel}
          onClick={onCancel}
          className="flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] shrink-0 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-[var(--erra-control-height-desktop)] lg:w-[var(--erra-control-height-desktop)]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-muted">{description}</p>

      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          onClick={onKeepCopyAndSwitch}
          className="flex min-h-[var(--erra-control-height-touch)] w-full items-center justify-center gap-2 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[var(--erra-control-height-desktop)]"
        >
          <span>{t.keepCopyAndSwitch}</span>
        </button>

        <button
          type="button"
          onClick={onDownloadBackup}
          className="flex min-h-[var(--erra-control-height-touch)] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
        >
          <Download className="h-4 w-4 text-muted" strokeWidth={1.75} />
          <span>{t.downloadBackup}</span>
        </button>

        {hasFileHandle && saveStatus !== 'conflict' && (
          <button
            type="button"
            onClick={onRetrySave}
            className="flex min-h-[var(--erra-control-height-touch)] w-full items-center justify-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
          >
            <RefreshCw className="h-4 w-4 text-muted" strokeWidth={1.75} />
            <span>{t.retrySave}</span>
          </button>
        )}

        <div className="mt-1 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[var(--erra-control-height-touch)] rounded-full border border-hairline bg-subtle px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface lg:min-h-[var(--erra-control-height-desktop)]"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={onDiscardAndClose}
            className="min-h-[var(--erra-control-height-touch)] rounded-full border border-hairline bg-surface px-4 py-2 text-sm font-medium text-muted transition-colors hover:bg-subtle hover:text-ink lg:min-h-[var(--erra-control-height-desktop)]"
          >
            {t.discardAndClose}
          </button>
        </div>
      </div>
    </AccessibleDialog>
  );
}
