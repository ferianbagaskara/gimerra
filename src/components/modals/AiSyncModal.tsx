import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileJson,
  Sparkles,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { computeAiSyncDiff, type AiSyncDiffReport } from '../../lib/aiSync/diffEngine';
import {
  buildAiSyncExportPayload,
  buildLlmSyncPrompt,
  serializeAiSyncPayload,
} from '../../lib/aiSync/promptBuilder';
import { needsAiFill } from '../../lib/defaults';
import { getStrings } from '../../lib/i18n';
import { downloadRawRecoveryFile } from '../../lib/storage/fileStorage';
import { readFileTextStrictUtf8 } from '../../lib/storage/jsonSafety';
import { AiSyncStateError, assertMemorySource, canonicalAiSyncDocument, createMemoryExport, type ActiveAiSyncExport } from '../../lib/aiSync/pendingSession';
import { resumeAiSyncExport, verifyAiSyncExport } from '../../lib/storage/workingCopyDb';
import type { GimerraDataFile, Language } from '../../types/game';
import { AccessibleDialog } from '../AccessibleDialog';
import { PriorityBadge } from '../TierBadge';

export interface AiSyncModalProps {
  open: boolean;
  data: GimerraDataFile;
  lang: Language;
  onClose: () => void;
  onPendingActivityChange?: (delta: 1 | -1) => void;
  onApplyData: (source: GimerraDataFile, pending: ActiveAiSyncExport, report: AiSyncDiffReport,
    experiences: Set<string>, categories: Set<string>) => Promise<void>;
}

type SyncStep = 1 | 2;
type CopiedKind = 'prompt' | 'bundle' | null;

async function copyTextToClipboard(text: string): Promise<boolean> {
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const panel = document.querySelector<HTMLElement>('[aria-labelledby="ai-sync-modal-title"]');
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is unavailable or denied.
  }

  // The focus-trapped dialog owns its fallback copy control. Never leave
  // a stale hidden prompt in the live DOM after the dialog closes.
  if (!panel?.isConnected) return false;
  const textarea = document.createElement('textarea');
  try {
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.tabIndex = -1;
    textarea.className = 'sr-only whitespace-pre';
    panel.appendChild(textarea);
    textarea.focus();
    textarea.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
    if (trigger?.isConnected && panel.contains(trigger) && !trigger.matches(':disabled')) trigger.focus();
    else if (panel.isConnected) (panel.querySelector<HTMLElement>('button:not([disabled])') ?? panel).focus();
  }
}

export function AiSyncModal({
  open,
  data,
  lang,
  onClose,
  onPendingActivityChange,
  onApplyData,
}: AiSyncModalProps) {
  const t = getStrings(lang);
  const [step, setStep] = useState<SyncStep>(1);
  const [pending, setPending] = useState<ActiveAiSyncExport | null>(null);
  const [busy, setBusy] = useState<'loading' | 'review' | 'copy' | 'apply' | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [invalidated, setInvalidated] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [report, setReport] = useState<AiSyncDiffReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKind, setCopiedKind] = useState<CopiedKind>(null);
  const [approvedExp, setApprovedExp] = useState<Set<string>>(() => new Set());
  const [approvedCat, setApprovedCat] = useState<Set<string>>(() => new Set());

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const openRef = useRef(open);
  openRef.current = open;
  const pendingRef = useRef<ActiveAiSyncExport | null>(null);
  const operationRef = useRef(0);

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const resetReview = useCallback(() => {
    setReport(null);
    setError(null);
    setApprovedExp(new Set());
    setApprovedCat(new Set());
  }, []);

  function errorMessage(error: unknown): string {
    return error instanceof Error && error.message ? error.message : t.invalidJsonError;
  }

  const prepareExport = useCallback(async (regenerate: boolean) => {
    const ticket = ++operationRef.current;
    const source = dataRef.current;
    const sourceCanonical = canonicalAiSyncDocument(source);
    const previous = pendingRef.current;
    clearCopyTimer();
    resetReview();
    setStep(1);
    setPastedJson('');
    setCopiedKind(null);
    setStatusError(null);
    setInvalidated(false);
    setBusy('loading');
    if (fileInputRef.current) fileInputRef.current.value = '';
    const isCurrent = () => openRef.current && ticket === operationRef.current &&
      canonicalAiSyncDocument(dataRef.current) === sourceCanonical;
    onPendingActivityChange?.(1);
    try {
      let next: ActiveAiSyncExport;
      try {
        next = await resumeAiSyncExport(source, regenerate);
      } catch (error) {
        if (!(error instanceof AiSyncStateError) || error.code !== 'storage-unavailable' || regenerate) throw error;
        // If the same page already has an exact export, preserve its identity.
        // Temporary exports cannot be committed while shared storage is unverified.
        next = previous && previous.canonical === sourceCanonical
          ? { ...previous, durable: false }
          : await createMemoryExport(source);
      }
      if (!isCurrent()) return;
      pendingRef.current = next;
      setPending(next);
    } catch (error) {
      if (!isCurrent()) return;
      setStatusError(error instanceof Error ? error.message : 'Could not prepare an AI Sync export.');
      if (!previous || previous.canonical !== sourceCanonical ||
        (error instanceof AiSyncStateError && error.code !== 'storage-unavailable')) {
        pendingRef.current = null;
        setPending(null);
        setInvalidated(true);
      }
    } finally {
      onPendingActivityChange?.(-1);
      if (openRef.current && ticket === operationRef.current) setBusy(null);
    }
  }, [clearCopyTimer, resetReview, onPendingActivityChange]);

  useEffect(() => {
    if (open) void prepareExport(false);
    return () => {
      operationRef.current += 1;
      clearCopyTimer();
    };
  }, [open, prepareExport, clearCopyTimer]);

  const canonical = useMemo(() => canonicalAiSyncDocument(data), [data]);
  const sessionIsStale = invalidated || (pending !== null && pending.canonical !== canonical);
  const available = pending !== null && !sessionIsStale && busy === null;
  const activeSession = pending?.record.session;
  const gamesNeedFillCount = useMemo(() => data.games.filter(needsAiFill).length, [data.games]);
  const promptOnly = useMemo(
    () => activeSession && !sessionIsStale ? buildLlmSyncPrompt(data, false, activeSession) : '',
    [data, activeSession, sessionIsStale]
  );

  function isLive(ticket: number, source: GimerraDataFile, session: ActiveAiSyncExport) {
    return openRef.current && ticket === operationRef.current && pendingRef.current === session &&
      canonicalAiSyncDocument(dataRef.current) === canonicalAiSyncDocument(source);
  }

  async function ensureCurrent(source: GimerraDataFile, session: ActiveAiSyncExport, applying = false) {
    assertMemorySource(source, session);
    if (session.durable) await verifyAiSyncExport(source, session.record);
    else if (applying) throw new AiSyncStateError('storage-unavailable');
  }

  function handleStateError(error: unknown) {
    if (error instanceof AiSyncStateError && error.code !== 'storage-unavailable') {
      setInvalidated(true);
    }
  }

  const knownExp = useMemo(
    () => new Set(data.vocabularies.experiences),
    [data.vocabularies.experiences]
  );

  const knownCat = useMemo(
    () => new Set(data.vocabularies.categories),
    [data.vocabularies.categories]
  );

  const applicableFillCount = useMemo(() => {
    if (!report) return 0;
    const gameById = new Map(data.games.map((g) => [g.id, g]));
    let count = 0;

    for (const fill of report.fills) {
      const game = gameById.get(fill.gameId);
      if (game && game.backlogStatus === 'N/A — Software') continue;

      const hasPriority = Boolean(fill.playPriority);
      const hasExperience = Boolean(
        fill.gameplayExperience &&
          (knownExp.has(fill.gameplayExperience) || approvedExp.has(fill.gameplayExperience))
      );
      const hasCategory = Boolean(
        fill.category &&
          fill.category.some((tag) => knownCat.has(tag) || approvedCat.has(tag))
      );

      if (hasPriority || hasExperience || hasCategory) {
        count += 1;
      }
    }

    return count;
  }, [report, data.games, knownExp, knownCat, approvedExp, approvedCat]);

  const handleCopy = async (kind: Exclude<CopiedKind, null>) => {
    const session = pendingRef.current;
    if (!session || !available) return;
    const source = dataRef.current, ticket = ++operationRef.current;
    setBusy('copy');
    setStatusError(null);
    onPendingActivityChange?.(1);
    try {
      await ensureCurrent(source, session);
      if (!isLive(ticket, source, session)) return;
      const payload = buildLlmSyncPrompt(source, kind === 'bundle', session.record.session);
      const ok = await copyTextToClipboard(payload);
      if (!isLive(ticket, source, session)) return;
      if (!ok) throw new Error(t.aiSyncClipboardError);
      clearCopyTimer();
      setCopiedKind(kind);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKind(null);
        copyTimerRef.current = null;
      }, 1800);
    } catch (err) {
      if (isLive(ticket, source, session)) {
        handleStateError(err);
        setStatusError(errorMessage(err));
      }
    } finally {
      onPendingActivityChange?.(-1);
      if (openRef.current && ticket === operationRef.current) setBusy(null);
    }
  };

  const handleDownloadTaggedJson = async () => {
    const session = pendingRef.current;
    if (!session || !available) return;
    const source = dataRef.current, ticket = ++operationRef.current;
    setBusy('copy');
    setStatusError(null);
    onPendingActivityChange?.(1);
    try {
      await ensureCurrent(source, session);
      if (!isLive(ticket, source, session)) return;
      const payload = buildAiSyncExportPayload(source, session.record.session);
      downloadRawRecoveryFile(serializeAiSyncPayload(payload), `gimerra-ai-sync-rev-${session.record.session.baseRevision}.json`);
    } catch (err) {
      if (isLive(ticket, source, session)) {
        handleStateError(err);
        setStatusError(errorMessage(err));
      }
    } finally {
      onPendingActivityChange?.(-1);
      if (openRef.current && ticket === operationRef.current) setBusy(null);
    }
  };

  async function reviewJson(getRaw: () => string | Promise<string>, upload = false) {
    const session = pendingRef.current;
    if (!session || !available) return;
    const source = dataRef.current, ticket = ++operationRef.current;
    setBusy('review');
    resetReview();
    onPendingActivityChange?.(1);
    try {
      const raw = await getRaw();
      await ensureCurrent(source, session);
      if (!isLive(ticket, source, session)) return;
      if (upload) setPastedJson(raw);
      if (!raw.trim()) throw new Error(t.invalidJsonError);
      setReport(computeAiSyncDiff(source, raw, session.record.session));
    } catch (err) {
      if (isLive(ticket, source, session)) {
        handleStateError(err);
        setError(errorMessage(err));
      }
    } finally {
      onPendingActivityChange?.(-1);
      if (openRef.current && ticket === operationRef.current) setBusy(null);
    }
  }

  const analyzeJson = (raw: string) => void reviewJson(() => raw);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void reviewJson(() => readFileTextStrictUtf8(file), true);
  };

  const toggleExperienceTag = (tag: string) => {
    setApprovedExp((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const toggleCategoryTag = (tag: string) => {
    setApprovedCat((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const handleApproveAllTags = () => {
    if (!report) return;
    setApprovedExp(new Set(report.newExperiences));
    setApprovedCat(new Set(report.newCategories));
  };

  const handleClearAllTags = () => {
    setApprovedExp(new Set());
    setApprovedCat(new Set());
  };

  const handleApply = async () => {
    const session = pendingRef.current;
    if (!report || !session || !session.durable || !available || applicableFillCount === 0) return;
    const source = dataRef.current, ticket = ++operationRef.current;
    setBusy('apply');
    setError(null);
    onPendingActivityChange?.(1);
    try {
      await ensureCurrent(source, session, true);
      if (!isLive(ticket, source, session)) return;
      await onApplyData(source, session, report, new Set(approvedExp), new Set(approvedCat));
      if (openRef.current && ticket === operationRef.current) onClose();
    } catch (err) {
      if (openRef.current && ticket === operationRef.current) {
        handleStateError(err);
        setError(errorMessage(err));
      }
    } finally {
      onPendingActivityChange?.(-1);
      if (openRef.current && ticket === operationRef.current) setBusy(null);
    }
  };

  const newTagTotal = report ? report.newExperiences.length + report.newCategories.length : 0;
  const hasNewTags = newTagTotal > 0;
  const applyLabel =
    lang === 'id'
      ? `Terapkan ${applicableFillCount} Isian Disetujui`
      : `Apply ${applicableFillCount} Approved Fills`;

  const exportStatus = <div className="space-y-2">
      {sessionIsStale && (
        <p role="alert" className="rounded-xl border border-hairline bg-subtle px-3 py-2 text-xs text-ink">{t.aiSyncStaleWarning}</p>
      )}
      {statusError && <p role="alert" className="text-sm text-ink">{statusError}</p>}
      <div className="flex flex-col items-start gap-2 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <p role="status">{busy === 'loading' ? t.aiSyncLoading : pending?.durable ? t.aiSyncPendingStatus : pending ? t.aiSyncMemoryStatus : t.aiSyncNoExport}</p>
          <p>{t.aiSyncNewExportHelp}</p>
        </div>
        <button type="button" disabled={busy !== null} onClick={() => void prepareExport(true)}
          className="min-h-[var(--erra-control-height-touch)] rounded-full border border-hairline bg-elevated px-3 font-medium text-ink hover:bg-subtle disabled:opacity-40 lg:min-h-[var(--erra-control-height-desktop)]">{t.aiSyncStartNewExport}</button>
      </div>

  </div>;

  return (
    <AccessibleDialog
      open={open}
      onClose={() => { if (busy !== 'apply') onClose(); }}
      labelledBy="ai-sync-modal-title"
      maxWidthClass="max-w-3xl"
      panelClassName="flex max-h-[90vh] min-h-0 flex-col rounded-2xl border border-hairline bg-surface md:rounded-3xl"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 border-b border-hairline p-4 md:p-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 text-ink" strokeWidth={1.75} />
            <h2 id="ai-sync-modal-title" className="break-words text-[length:var(--erra-typography-subheading-size)] font-semibold leading-tight tracking-tight text-ink">
              {t.aiSyncTitle}
            </h2>
          </div>
          <div
            role="tablist"
            aria-label={t.aiSyncTitle}
            className="mt-3 inline-flex flex-wrap rounded-full border border-hairline bg-subtle p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={step === 1}
              onClick={() => setStep(1)}
              disabled={busy !== null}
              className={`min-h-[var(--erra-control-height-desktop)] rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm lg:min-h-[34px] ${
                step === 1 ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.step1Export}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={step === 2}
              onClick={() => setStep(2)}
              disabled={!available}
              className={`min-h-[var(--erra-control-height-desktop)] rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm lg:min-h-[34px] ${
                step === 2 ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'
              }`}
            >
              {t.step2Import}
            </button>
          </div>
        </div>

        <button
          type="button"
          aria-label={t.cancel}
          onClick={onClose}
          disabled={busy === 'apply'}
          className="flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] shrink-0 items-center justify-center rounded-full border border-hairline bg-elevated text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-[var(--erra-control-height-desktop)] lg:w-[var(--erra-control-height-desktop)]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

        {/* Body */}
        {step === 1 ? (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-5">
              {exportStatus}
              {/* Summary card */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline bg-elevated p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-[var(--erra-control-height-desktop)] w-[var(--erra-control-height-desktop)] shrink-0 items-center justify-center rounded-full border border-hairline bg-subtle text-ink">
                    <FileJson className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-bold tracking-tight text-ink tabular-nums-clean">
                        {gamesNeedFillCount}
                      </span>
                      <span className="text-sm text-muted">{t.gamesNeedFill}</span>
                    </div>
                    <p className="text-xs text-muted">
                      <span className="font-medium text-ink tabular-nums-clean">
                        {data.games.length}
                      </span>{' '}
                      {t.gamesUnit}
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-hairline bg-subtle px-3 py-1 text-xs font-medium text-muted-subtle tabular-nums-clean">
                  {activeSession ? `${t.aiSyncRevisionLabel} ${activeSession.baseRevision} · ${activeSession.exportId}` : t.aiSyncLoading}
                </span>
              </div>

              {/* Prompt preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t.promptPreview}
                  </h3>
                </div>
                {promptOnly ? <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-hairline bg-canvas p-4 font-mono text-xs leading-relaxed text-ink">
                  {promptOnly}
                </pre> : <p className="text-sm text-muted">{busy === 'loading' ? t.aiSyncLoading : t.aiSyncNoExport}</p>}
              </div>
            </div>

            {/* Step 1 Footer */}
            <div className="grid shrink-0 gap-2 border-t border-hairline p-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between md:p-5">
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => void handleCopy('prompt')}
                  disabled={!available}
                  className="inline-flex min-h-[var(--erra-control-height-touch)] min-w-0 items-center justify-center gap-1.5 rounded-full border border-hairline bg-elevated px-2 py-2 text-center text-xs sm:px-4 font-medium text-ink transition-colors hover:bg-subtle sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
                >
                  {copiedKind === 'prompt' ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t.copyPromptOnly}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadTaggedJson()}
                  disabled={!available}
                  className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-subtle sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
                >
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  <span>{t.downloadJson}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => void handleCopy('bundle')}
                  disabled={!available}
                  className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full bg-coral px-4 py-2 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
                >
                  {copiedKind === 'bundle' ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" strokeWidth={1.75} />
                      <span>{t.copyPromptAndJson}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={!available}
                  className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full bg-active-pill px-4 py-2 text-xs font-semibold text-active-ink transition-opacity hover:opacity-90 sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
                >
                  <span>{t.nextImportReview}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-5">
              {exportStatus}
              {/* Paste or Upload */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ai-sync-json-input"
                    className="text-sm font-medium text-ink"
                  >
                    {t.pasteOrUploadLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={!available}
                      className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle"
                    >
                      <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{t.uploadJsonFile}</span>
                    </button>
                  </div>
                </div>

                <textarea
                  id="ai-sync-json-input"
                  value={pastedJson}
                  disabled={!available}
                  onChange={(event) => {
                    setPastedJson(event.target.value);
                    resetReview();
                  }}
                  placeholder={t.pasteJsonPlaceholder}
                  rows={5}
                  className="w-full resize-y rounded-xl border border-control bg-elevated p-3.5 font-mono text-xs leading-relaxed text-ink placeholder:text-muted focus:border-ink"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {error && (
                      <p
                        role="alert"
                        className="rounded-xl border border-tier-d bg-elevated px-3 py-2 text-xs font-medium text-ink"
                      >
                        {error}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!available || !pastedJson.trim()}
                    onClick={() => analyzeJson(pastedJson)}
                    className="inline-flex min-h-[var(--erra-control-height-touch)] shrink-0 items-center gap-1.5 rounded-full bg-active-pill px-4 py-2 text-xs font-semibold text-active-ink transition-opacity hover:opacity-90 disabled:opacity-40 sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{t.analyzeJson}</span>
                  </button>
                </div>
              </div>

              {/* Diff Report */}
              {report && (
                <div className="space-y-4 pt-1">
                  {/* Stat Pills */}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="rounded-2xl border border-hairline bg-elevated px-3.5 py-3">
                      <div className="text-xl font-bold text-ink tabular-nums-clean sm:text-2xl">
                        {report.fills.length}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-muted">{t.enriched}</div>
                    </div>
                    <div className="rounded-2xl border border-hairline bg-elevated px-3.5 py-3">
                      <div className="text-xl font-bold text-ink tabular-nums-clean sm:text-2xl">
                        {report.blocked.length}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-muted">{t.blocked}</div>
                    </div>
                    <div className="rounded-2xl border border-hairline bg-elevated px-3.5 py-3">
                      <div className="text-xl font-bold text-ink tabular-nums-clean sm:text-2xl">
                        {newTagTotal}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-muted">{t.newTags}</div>
                    </div>
                  </div>

                  {/* Blocked Read-Only Warning */}
                  {report.blocked.length > 0 && (
                    <div className="space-y-3 rounded-2xl border border-tier-d bg-elevated p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-tier-d px-2.5 py-0.5 text-xs font-semibold text-ink-fixed">
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>{t.autoRejectedTitle}</span>
                        </span>
                        <span className="text-xs font-medium text-muted tabular-nums-clean">
                          ({report.blocked.length})
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-ink">{t.autoRejectedBanner}</p>
                      <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                        {report.blocked.map((item, idx) => (
                          <li
                            key={`${item.gameId}-${item.field}-${idx}`}
                            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-hairline bg-surface px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-ink">{item.gameName}</span>
                            <span className="rounded-full bg-subtle px-2 py-0.5 font-mono text-[11px] text-muted">
                              {t.fieldLabel}: {item.field}
                            </span>
                            <span className="inline-flex min-w-0 items-center gap-1.5 text-muted">
                              <span className="truncate" title={item.originalValue}>
                                {item.originalValue}
                              </span>
                              <ArrowRight className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                              <span
                                className="truncate font-medium text-ink line-through"
                                title={item.attemptedValue}
                              >
                                {item.attemptedValue}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Opt-In New Tags */}
                  {hasNewTags && (
                    <div className="space-y-3 rounded-2xl border border-hairline bg-elevated p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <Tag className="h-4 w-4 text-ink" strokeWidth={1.75} />
                            <h3 className="text-sm font-semibold text-ink">
                              {t.approveNewTagsTitle}
                            </h3>
                          </div>
                          <p className="mt-0.5 text-xs text-muted">{t.approveNewTagsHint}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleApproveAllTags}
                            className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-subtle"
                          >
                            {t.approveAll}
                          </button>
                          <button
                            type="button"
                            onClick={handleClearAllTags}
                            className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-ink"
                          >
                            {t.clearAll}
                          </button>
                        </div>
                      </div>

                      {report.newExperiences.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-muted">{t.experiences}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {report.newExperiences.map((tag) => {
                              const isApproved = approvedExp.has(tag);
                              return (
                                <button
                                  key={`exp-${tag}`}
                                  type="button"
                                  aria-pressed={isApproved}
                                  onClick={() => toggleExperienceTag(tag)}
                                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                    isApproved
                                      ? 'border border-tier-a bg-tier-a text-ink-fixed'
                                      : 'border border-dashed border-hairline bg-surface text-muted hover:text-ink'
                                  }`}
                                >
                                  {isApproved && <Check className="h-3 w-3" strokeWidth={1.75} />}
                                  <span>{tag}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {report.newCategories.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-xs font-medium text-muted">{t.categories}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {report.newCategories.map((tag) => {
                              const isApproved = approvedCat.has(tag);
                              return (
                                <button
                                  key={`cat-${tag}`}
                                  type="button"
                                  aria-pressed={isApproved}
                                  onClick={() => toggleCategoryTag(tag)}
                                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                    isApproved
                                      ? 'border border-tier-a bg-tier-a text-ink-fixed'
                                      : 'border border-dashed border-hairline bg-surface text-muted hover:text-ink'
                                  }`}
                                >
                                  {isApproved && <Check className="h-3 w-3" strokeWidth={1.75} />}
                                  <span>{tag}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Proposed Fills */}
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-ink">{t.proposedFillsTitle}</h3>
                    {report.fills.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-hairline p-5 text-center text-sm text-muted">
                        {t.noFillsFound}
                      </div>
                    ) : (
                      <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                        {report.fills.map((fill) => {
                          const expIsNew = Boolean(
                            fill.gameplayExperience && !knownExp.has(fill.gameplayExperience)
                          );
                          const expApproved = Boolean(
                            fill.gameplayExperience && approvedExp.has(fill.gameplayExperience)
                          );

                          return (
                            <li
                              key={fill.gameId}
                              className="flex flex-col gap-2 rounded-2xl border border-hairline bg-elevated px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <span className="min-w-0 truncate text-sm font-semibold text-ink">
                                {fill.gameName}
                              </span>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {fill.playPriority && (
                                  <PriorityBadge priority={fill.playPriority} lang={lang} />
                                )}

                                {fill.gameplayExperience && (
                                  <span
                                    title={
                                      expIsNew && !expApproved
                                        ? t.tagPendingApproval
                                        : fill.gameplayExperience
                                    }
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                      !expIsNew
                                        ? 'border border-hairline bg-surface text-ink'
                                        : expApproved
                                          ? 'border border-tier-a bg-tier-a text-ink-fixed'
                                          : 'border border-dashed border-hairline bg-subtle text-muted'
                                    }`}
                                  >
                                    <span>{fill.gameplayExperience}</span>
                                    {expIsNew && !expApproved && (
                                      <span className="text-[10px] font-semibold uppercase tracking-wide">
                                        {t.tagPendingApproval}
                                      </span>
                                    )}
                                  </span>
                                )}

                                {fill.category?.map((tag) => {
                                  const isNew = !knownCat.has(tag);
                                  const isApproved = approvedCat.has(tag);
                                  return (
                                    <span
                                      key={`${fill.gameId}-${tag}`}
                                      title={isNew && !isApproved ? t.tagPendingApproval : tag}
                                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                        !isNew
                                          ? 'bg-subtle text-ink'
                                          : isApproved
                                            ? 'border border-tier-a bg-tier-a text-ink-fixed'
                                            : 'border border-dashed border-hairline bg-transparent text-muted'
                                      }`}
                                    >
                                      <span>{tag}</span>
                                      {isNew && !isApproved && (
                                        <span className="text-[10px] font-semibold uppercase tracking-wide">
                                          {t.tagPendingApproval}
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Step 2 Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-hairline p-3 md:p-5">
              <button
                type="button"
                onClick={() => setStep(1)}
                disabled={busy !== null}
                className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-subtle sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                <span>{t.backToStep1}</span>
              </button>

              {report && (
                <button
                  type="button"
                  disabled={!available || !pending?.durable || applicableFillCount === 0}
                  onClick={() => void handleApply()}
                  className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full bg-coral px-5 py-2 text-xs font-semibold text-ink-fixed tabular-nums-clean transition-colors hover:bg-coral-hover disabled:opacity-40 sm:text-sm lg:min-h-[var(--erra-control-height-desktop)]"
                >
                  <Check className="h-4 w-4" strokeWidth={1.75} />
                  <span>{applyLabel}</span>
                </button>
              )}
            </div>
          </>
        )}
    </AccessibleDialog>
  );
}
