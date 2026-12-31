import { useState } from 'react';
import { Download, FilePlus2, Trash2 } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language, RetainedWorkingCopySummary } from '../types/game';

/** Exceptional export-only gate. Never shown for a clean saved-file journal. */
export function DataSafetyScreen({ lang, copy, durable, supported, busy, onDownload, onSave, onDiscard, onBack }: {
  lang: Language;
  copy: RetainedWorkingCopySummary;
  durable: boolean;
  supported: boolean;
  busy: boolean;
  onDownload: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onBack: () => void;
}) {
  const t = getStrings(lang);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  return (
    <section className="erra-welcome-card" aria-labelledby="gimerra-rescue-title" data-gimerra-data-safety>
      <h1 id="gimerra-rescue-title" className="erra-welcome-title">{t.protectUnsavedTitle}</h1>
      <p className="erra-welcome-subtitle">{t.protectUnsavedHelp}</p>
      <section className="erra-welcome-recovery" aria-labelledby="gimerra-rescue-copy-title">
        <h2 id="gimerra-rescue-copy-title">{durable ? t.resumeSessionTitle : t.temporaryCopy}</h2>
        <p className="erra-welcome-recovery-file">{copy.fileName} · <span className="tabular-nums-clean">{copy.gameCount}</span> {t.gamesUnit}</p>
        <p className="erra-welcome-recovery-detail">{t.rescueExportHelp}</p>
        <div className="erra-welcome-recovery-actions">
          <button type="button" onClick={onDownload} disabled={busy} className="erra-welcome-action erra-welcome-secondary"><Download aria-hidden="true" strokeWidth={1.75} /><span>{t.downloadRecovery}</span></button>
          <button type="button" onClick={onSave} disabled={busy || !supported} className="erra-welcome-action erra-welcome-recovery-primary"><FilePlus2 aria-hidden="true" strokeWidth={1.75} /><span>{t.saveRecoveryFile}</span></button>
        </div>
        {!supported && <p className="erra-welcome-help">{t.rescueUnsupportedHelp}</p>}
      </section>
      <button type="button" disabled={busy} onClick={onBack} className="erra-welcome-action erra-welcome-secondary erra-welcome-back">{t.backToFileChoices}</button>
      <button type="button" disabled={busy} onClick={() => {
        if (busy) return;
        if (!confirmDiscard) { setConfirmDiscard(true); return; }
        setConfirmDiscard(false); onDiscard();
      }} className="erra-welcome-action erra-welcome-secondary erra-welcome-discard"><Trash2 aria-hidden="true" strokeWidth={1.75} /><span>{confirmDiscard ? t.confirmDiscardLocalCopy : t.discardLocalCopy}</span></button>
    </section>
  );
}
