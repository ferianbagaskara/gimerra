import { FramedSelect } from '../FramedSelect';
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
} from 'react';
import { ChevronDown, ChevronUp, Info, Trash2, X } from 'lucide-react';
import type { GamePatch, NewGameInput } from '../../hooks/useGimerraStore';
import {
  computeCaretPosition,
  formatNumberForPriceInput,
  formatEditablePriceChange,
  formatPriceInput,
  getCurrencySeparators,
  parseStrictPriceInput,
} from '../../lib/currencyInput';
import { CURRENCY_META, formatPrice } from '../../lib/defaults';
import {
  getBacklogStatusLabel,
  getMyRatingLabel,
  getPlayPriorityLabel,
  getStrings,
} from '../../lib/i18n';
import type {
  BacklogStatus,
  CurrencyCode,
  GameEntry,
  GimerraVocabularies,
  Language,
  MyRating,
  PlayPriority,
} from '../../types/game';
import { AccessibleDialog } from '../AccessibleDialog';

export interface GameFormModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  initialGame: GameEntry | null;
  vocabularies: GimerraVocabularies;
  currency: CurrencyCode;
  hidePrices?: boolean;
  lang: Language;
  onClose: () => void;
  onCreate: (input: NewGameInput) => void;
  onUpdate: (id: string, patch: GamePatch) => void;
  onDelete?: (id: string) => void;
}

const BACKLOG_STATUSES: BacklogStatus[] = [
  'Not Started',
  'Playing',
  'On Hold',
  'Completed',
  'Abandoned',
  'Replay Later',
  'N/A — Software',
];

const MY_RATINGS: MyRating[] = [
  'N/A — Not Started',
  'S — Best',
  'A — Great',
  'B — Good',
  'C — Bad',
  'D — Trash',
  'N/A — Software',
];

const PLAY_PRIORITIES: PlayPriority[] = [
  '',
  'P1 — Must Play',
  'P2 — High',
  'P3 — Medium',
  'P4 — Low',
  'P5 — Optional',
  'N/A — Software',
];

function mergeWithCurrent(base: string[], extras: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of [...base, ...extras]) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result;
}

export function GameFormModal({
  open,
  mode,
  initialGame,
  vocabularies,
  currency,
  hidePrices = false,
  lang,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: GameFormModalProps) {
  const t = getStrings(lang);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const priceInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const priceTouchedRef = useRef(false);

  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [backlogStatus, setBacklogStatus] = useState<BacklogStatus>('Not Started');
  const [myRating, setMyRating] = useState<MyRating>('N/A — Not Started');
  const [boughtPriceText, setBoughtPriceText] = useState('');
  const [priceError, setPriceError] = useState(false);
  const [purchaseExpanded, setPurchaseExpanded] = useState(false);
  const [gameStore, setGameStore] = useState('N/A');
  const [playPriority, setPlayPriority] = useState<PlayPriority>('');
  const [gameplayExperience, setGameplayExperience] = useState('');
  const [category, setCategory] = useState<string[]>([]);
  const [aiExpanded, setAiExpanded] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Before choosing Software, remember in-form game fields in case the user
  // changes their mind. A saved Software entry is still normalized as before.
  const gameFieldsBeforeSoftware = useRef<{
    rating: MyRating;
    priority: PlayPriority;
    experience: string;
    category: string[];
  } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;

    if (mode === 'edit' && initialGame) {
      setName(initialGame.name);
      setBacklogStatus(initialGame.backlogStatus);
      setMyRating(
        initialGame.backlogStatus === 'N/A — Software' ? 'N/A — Software' : initialGame.myRating
      );
      setBoughtPriceText(formatNumberForPriceInput(initialGame.boughtPrice, currency));
      setGameStore(initialGame.gameStore || 'N/A');
      setPurchaseExpanded(
        !hidePrices &&
          (initialGame.boughtPrice > 0 ||
            (!!initialGame.gameStore && initialGame.gameStore !== 'N/A'))
      );
      setPlayPriority(
        initialGame.backlogStatus === 'N/A — Software' ? 'N/A — Software' : initialGame.playPriority
      );
      setGameplayExperience(
        initialGame.backlogStatus === 'N/A — Software' ? '' : initialGame.gameplayExperience
      );
      setCategory(initialGame.backlogStatus === 'N/A — Software' ? [] : [...initialGame.category]);

      const hasAiData =
        initialGame.playPriority !== '' ||
        initialGame.gameplayExperience !== '' ||
        initialGame.category.length > 0;
      setAiExpanded(hasAiData);
    } else {
      setName('');
      setBacklogStatus('Not Started');
      setMyRating('N/A — Not Started');
      setBoughtPriceText('');
      setPurchaseExpanded(false);
      setGameStore('N/A');
      setPlayPriority('');
      setGameplayExperience('');
      setCategory([]);
      setAiExpanded(false);
    }

    setNameError(null);
    setPriceError(false);
    setConfirmingDelete(false);
    pendingCaretRef.current = null;
    gameFieldsBeforeSoftware.current = null;
    priceTouchedRef.current = false;
  }, [open, mode, initialGame, currency, hidePrices]);

  useLayoutEffect(() => {
    if (pendingCaretRef.current === null) return;
    const input = priceInputRef.current;
    const caret = pendingCaretRef.current;
    pendingCaretRef.current = null;
    if (!input || document.activeElement !== input) return;
    try {
      input.setSelectionRange(caret, caret);
    } catch {
      // Ignore selection errors on unsupported browsers/states.
    }
  }, [boughtPriceText]);

  const storeOptions = useMemo(() => {
    const extras: string[] = ['N/A'];
    if (mode === 'edit' && initialGame?.gameStore) {
      extras.push(initialGame.gameStore);
    }
    return mergeWithCurrent(vocabularies.stores, extras);
  }, [vocabularies.stores, mode, initialGame]);

  const experienceOptions = useMemo(() => {
    const extras: string[] = [];
    if (mode === 'edit' && initialGame?.gameplayExperience) {
      extras.push(initialGame.gameplayExperience);
    }
    return mergeWithCurrent(vocabularies.experiences, extras);
  }, [vocabularies.experiences, mode, initialGame]);

  const categoryOptions = useMemo(() => {
    const extras: string[] = [];
    if (mode === 'edit' && initialGame?.category.length) {
      extras.push(...initialGame.category);
    }
    return mergeWithCurrent(vocabularies.categories, extras);
  }, [vocabularies.categories, mode, initialGame]);

  const isSoftware = backlogStatus === 'N/A — Software';
  const currencySymbol = CURRENCY_META[currency].symbol;
  const priceDecimal = getCurrencySeparators(currency).decimal;

  const strictFullPrice = (raw: string) => parseStrictPriceInput(raw, currency, {
    allowCurrencyPrefix: true, allowTrailingDecimal: true, allowAlternateGrouping: true,
  });
  const effectivePrice = mode === 'edit' && initialGame && !priceTouchedRef.current
    ? initialGame.boughtPrice : strictFullPrice(boughtPriceText);

  const handlePriceChange = (event: ChangeEvent<HTMLInputElement>) => {
    priceTouchedRef.current = true;
    setPriceError(false);
    const raw = event.target.value;
    const rawCaret = event.target.selectionStart ?? raw.length;
    const input = event.nativeEvent;
    const digitEdit = input instanceof InputEvent && (input.inputType.startsWith('delete') || (input.inputType === 'insertText' && /^[0-9]$/.test(input.data ?? '')));
    const formatted = formatEditablePriceChange(raw, boughtPriceText, currency, digitEdit);
    pendingCaretRef.current = formatted === raw ? null : computeCaretPosition(raw, rawCaret, formatted, currency);
    setBoughtPriceText(formatted);
  };

  const handlePricePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    priceTouchedRef.current = true;
    setPriceError(false);
    event.preventDefault();
    const pasted = event.clipboardData.getData('text');
    const input = event.currentTarget;
    const start = input.selectionStart ?? boughtPriceText.length;
    const end = input.selectionEnd ?? boughtPriceText.length;
    const merged = boughtPriceText.slice(0, start) + pasted + boughtPriceText.slice(end);
    const parsed = strictFullPrice(merged);
    if (parsed === null) {
      // Retain the actual invalid pasted text for correction.
      pendingCaretRef.current = start + pasted.length;
      setBoughtPriceText(merged);
      setPriceError(true);
      return;
    }
    const opts = { allowAlternateDecimal: true };
    const formatted = formatPriceInput(merged, currency, opts);
    // Formatting is presentation only; its result must preserve the validated amount.
    const normalized = strictFullPrice(formatted) === parsed ? formatted : formatNumberForPriceInput(parsed, currency);
    pendingCaretRef.current = computeCaretPosition(merged, start + pasted.length, normalized, currency, opts);
    setBoughtPriceText(normalized);
  };

  const handlePriceBlur = () => {
    if (!priceTouchedRef.current) return; // Untouched imported precision stays exact.
    const parsed = strictFullPrice(boughtPriceText);
    if (parsed === null) {
      setPriceError(true);
      return;
    }
    setPriceError(false);
    setBoughtPriceText(boughtPriceText.trim() ? formatNumberForPriceInput(parsed, currency) : '');
  };

  const handleStatusChange = (nextStatus: BacklogStatus) => {
    setBacklogStatus(nextStatus);

    if (nextStatus === 'N/A — Software') {
      if (backlogStatus !== 'N/A — Software') {
        gameFieldsBeforeSoftware.current = {
          rating: myRating,
          priority: playPriority,
          experience: gameplayExperience,
          category: [...category],
        };
      }
      setMyRating('N/A — Software');
      setPlayPriority('N/A — Software');
      setGameplayExperience('');
      setCategory([]);
      return;
    }

    if (backlogStatus === 'N/A — Software' && gameFieldsBeforeSoftware.current) {
      const previous = gameFieldsBeforeSoftware.current;
      setMyRating(previous.rating);
      setPlayPriority(previous.priority);
      setGameplayExperience(previous.experience);
      setCategory(previous.category);
      gameFieldsBeforeSoftware.current = null;
      return;
    }

    if (myRating === 'N/A — Software') {
      setMyRating('N/A — Not Started');
    }
    if (playPriority === 'N/A — Software') {
      setPlayPriority('');
    }
  };

  const toggleCategory = (tag: string) => {
    if (isSoftware) return;
    setCategory((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t.nameRequired);
      nameInputRef.current?.focus();
      return;
    }

    const price = mode === 'edit' && initialGame && !priceTouchedRef.current
      ? initialGame.boughtPrice : strictFullPrice(boughtPriceText);
    if (price === null) {
      setPriceError(true);
      setPurchaseExpanded(true);
      requestAnimationFrame(() => priceInputRef.current?.focus());
      return;
    }

    // A form can display a normalized name or a fallback selector value.
    // Do not replace a stored legacy spelling solely because the user saved
    // unrelated fields. Deliberately changed values still use normal validation.
    const persistedName = mode === 'edit' && initialGame && trimmedName === initialGame.name.trim()
      ? initialGame.name : trimmedName;
    const persistedStore = mode === 'edit' && initialGame && gameStore === (initialGame.gameStore || 'N/A')
      ? initialGame.gameStore : gameStore || 'N/A';
    const payload: NewGameInput = isSoftware
      ? {
          name: persistedName,
          backlogStatus: 'N/A — Software',
          myRating: 'N/A — Software',
          boughtPrice: price,
          gameStore: persistedStore,
          playPriority: 'N/A — Software',
          gameplayExperience: '',
          category: [],
        }
      : {
          name: persistedName,
          backlogStatus,
          myRating: myRating === 'N/A — Software' ? 'N/A — Not Started' : myRating,
          boughtPrice: price,
          gameStore: persistedStore,
          playPriority: playPriority === 'N/A — Software' ? '' : playPriority,
          gameplayExperience,
          category,
        };

    if (mode === 'edit' && initialGame) {
      onUpdate(initialGame.id, payload);
    } else {
      onCreate(payload);
    }
    onClose();
  };

  const handleDeleteClick = () => {
    if (!initialGame || !onDelete) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    onDelete(initialGame.id);
    onClose();
  };

  const labelClassName = 'mb-1.5 block text-xs font-semibold text-ink';
  const inputClassName =
    'h-[var(--erra-control-height-touch)] w-full rounded-xl border border-control bg-elevated px-3 text-base text-ink placeholder:text-muted lg:text-sm disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted lg:h-[var(--erra-control-height-desktop)]';

  return (
    <AccessibleDialog
      open={open}
      onClose={onClose}
      labelledBy="game-form-modal-title"
      maxWidthClass="max-w-[var(--erra-layout-dialog-max-width)]"
      initialFocusRef={nameInputRef}
      overlayClassName="flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      panelClassName="flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl border border-hairline bg-surface sm:rounded-3xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-hairline px-4 py-4 sm:p-5">
        <h2 id="game-form-modal-title" className="text-[length:var(--erra-typography-subheading-size)] font-semibold text-ink">
          {mode === 'edit' ? t.editGameTitle : t.addGameTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.cancel}
          className="flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] shrink-0 items-center justify-center rounded-full border border-transparent bg-elevated text-muted transition-colors hover:bg-subtle hover:text-ink lg:h-[var(--erra-control-height-desktop)] lg:w-[var(--erra-control-height-desktop)]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Game Name (only required field) */}
          <div>
            <label htmlFor="game-form-name" className={labelClassName}>
              {t.gameName} <span className="text-coral">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="game-form-name"
              aria-required="true"
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'game-name-error' : undefined}
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (nameError && event.target.value.trim()) {
                  setNameError(null);
                }
              }}
              placeholder={t.gameNamePlaceholder}
              className={`${inputClassName} ${nameError ? 'border-coral focus:border-coral' : ''}`}
            />
            {nameError && (
              <p id="game-name-error" role="alert" className="mt-1.5 text-xs font-medium text-ink">
                {nameError}
              </p>
            )}
          </div>

          {/* Status & Rating */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="game-form-status" className={labelClassName}>
                {t.backlogStatus}
              </label>
              <FramedSelect
                id="game-form-status"
                value={backlogStatus}
                onChange={(event) => handleStatusChange(event.target.value as BacklogStatus)}
                className={inputClassName}
              >
                {BACKLOG_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {getBacklogStatusLabel(status, lang)}
                  </option>
                ))}
              </FramedSelect>
            </div>

            <div>
              <label htmlFor="game-form-rating" className={labelClassName}>
                {t.myRating}
              </label>
              <FramedSelect
                id="game-form-rating"
                aria-describedby="game-rating-help"
                value={myRating}
                disabled={isSoftware}
                onChange={(event) => setMyRating(event.target.value as MyRating)}
                className={inputClassName}
              >
                {MY_RATINGS.map((rating) => (
                  <option
                    key={rating}
                    value={rating}
                    disabled={!isSoftware && rating === 'N/A — Software'}
                  >
                    {getMyRatingLabel(rating, lang)}
                  </option>
                ))}
              </FramedSelect>
              <p id="game-rating-help" className="mt-1.5 text-xs leading-relaxed text-muted">
                {t.ratingHelp}
              </p>
            </div>
          </div>

          {isSoftware && (
            <div className="flex items-start gap-2 rounded-2xl border border-hairline bg-subtle px-3.5 py-2.5 text-xs text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={1.75} />
              <span>{t.softwareAutoSyncNote}</span>
            </div>
          )}

          {/* Optional purchase details, keeping state while collapsed. */}
          <div className="rounded-2xl border border-hairline bg-canvas">
            <button
              type="button"
              onClick={() => setPurchaseExpanded(!purchaseExpanded)}
              aria-expanded={purchaseExpanded}
              aria-controls="game-purchase-details"
              className="flex min-h-[var(--erra-control-height-touch)] w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-ink">{t.purchaseDetails}</span>
                <span className="mt-0.5 block break-words text-xs text-muted">
                  {boughtPriceText || gameStore !== 'N/A'
                    ? `${effectivePrice === null ? (hidePrices ? '••••••' : t.priceInvalid) : formatPrice(effectivePrice, currency, hidePrices)} · ${gameStore}`
                    : t.purchaseDetailsHint}
                </span>
              </span>
              {purchaseExpanded ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
              )}
            </button>
            {purchaseExpanded ? (
              <div id="game-purchase-details" className="border-t border-hairline px-4 py-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="game-form-price" className={labelClassName}>
                      {t.boughtPrice}
                    </label>
                    <div className="erra-field-group flex h-[var(--erra-control-height-touch)] w-full items-center rounded-xl border border-control bg-elevated px-3 lg:h-[var(--erra-control-height-desktop)]">
                      <span
                        aria-hidden="true"
                        className="mr-1.5 shrink-0 select-none text-sm font-medium text-muted"
                      >
                        {currencySymbol}
                      </span>
                      <input
                        ref={priceInputRef}
                        id="game-form-price"
                        aria-describedby={priceError ? "game-price-help game-price-error" : "game-price-help"}
                        aria-invalid={priceError}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={boughtPriceText}
                        onChange={handlePriceChange}
                        onPaste={handlePricePaste}
                        onBlur={handlePriceBlur}
                        placeholder={`0${priceDecimal}00`}
                        className="h-full w-full min-w-0 bg-transparent text-base lg:text-sm text-ink placeholder:text-muted focus-visible:outline-none tabular-nums-clean"
                      />
                    </div>
                    <p id="game-price-help" className="mt-1.5 text-xs leading-relaxed text-muted">
                      {t.priceHelp}
                    </p>
                    {priceError && <p id="game-price-error" role="alert" className="mt-1.5 text-xs font-medium text-danger">{t.priceInvalid}</p>}
                  </div>

                  <div>
                    <label htmlFor="game-form-store" className={labelClassName}>
                      {t.gameStore}
                    </label>
                    <FramedSelect
                      id="game-form-store"
                      value={gameStore}
                      onChange={(event) => setGameStore(event.target.value)}
                      className={inputClassName}
                    >
                      {storeOptions.map((store) => (
                        <option key={store} value={store}>
                          {store}
                        </option>
                      ))}
                    </FramedSelect>
                  </div>
                </div>
              </div>
            ) : (
              <div id="game-purchase-details" hidden />
            )}
          </div>

          {/* Expandable optional AI-curated fields */}
          {!isSoftware && (
            <div className="rounded-2xl border border-hairline bg-canvas">
              <button
                type="button"
                onClick={() => setAiExpanded((prev) => !prev)}
                aria-expanded={aiExpanded}
                aria-controls="game-ai-details"
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-ink">
                    {t.optionalAiTags}
                    {!isSoftware && (playPriority || gameplayExperience || category.length > 0)
                      ? ` · ${Number(!!playPriority) + Number(!!gameplayExperience) + Number(category.length > 0)}/3 ${t.aiDetailsCount}`
                      : ''}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">{t.optionalAiTagsHint}</span>
                </div>
                {aiExpanded ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
                )}
              </button>

              {aiExpanded ? (
                <div id="game-ai-details" className="space-y-4 border-t border-hairline px-4 py-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="game-form-priority" className={labelClassName}>
                        {t.playPriority}
                      </label>
                      <FramedSelect
                        id="game-form-priority"
                        aria-describedby="game-priority-help"
                        value={playPriority}
                        disabled={isSoftware}
                        onChange={(event) => setPlayPriority(event.target.value as PlayPriority)}
                        className={inputClassName}
                      >
                        {PLAY_PRIORITIES.map((priority) => (
                          <option
                            key={priority || '__blank__'}
                            value={priority}
                            disabled={!isSoftware && priority === 'N/A — Software'}
                          >
                            {priority === '' ? t.noneBlank : getPlayPriorityLabel(priority, lang)}
                          </option>
                        ))}
                      </FramedSelect>
                      <p
                        id="game-priority-help"
                        className="mt-1.5 text-xs leading-relaxed text-muted"
                      >
                        {t.priorityHelp}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="game-form-experience" className={labelClassName}>
                        {t.gameplayExperience}
                      </label>
                      <FramedSelect
                        id="game-form-experience"
                        value={gameplayExperience}
                        disabled={isSoftware}
                        onChange={(event) => setGameplayExperience(event.target.value)}
                        className={inputClassName}
                      >
                        <option value="">{t.noneBlank}</option>
                        {experienceOptions.map((experience) => (
                          <option key={experience} value={experience}>
                            {experience}
                          </option>
                        ))}
                      </FramedSelect>
                    </div>
                  </div>

                  <div>
                    <span className={labelClassName}>{t.selectCategories}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {categoryOptions.map((tag) => {
                        const selected = category.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            disabled={isSoftware}
                            aria-pressed={selected}
                            onClick={() => toggleCategory(tag)}
                            className={`min-h-[var(--erra-control-height-touch)] rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-[32px] ${
                              selected
                                ? 'bg-active-pill text-active-ink'
                                : 'border border-control bg-elevated text-ink hover:bg-subtle'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div id="game-ai-details" hidden />
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-4 sm:p-5">
          <div>
            {mode === 'edit' && initialGame && onDelete && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeleteClick}
                  className={`inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors lg:min-h-[var(--erra-control-height-desktop)] ${
                    confirmingDelete
                      ? 'bg-tier-d text-ink-fixed'
                      : 'border border-control bg-elevated text-ink hover:bg-subtle'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{confirmingDelete ? t.confirmDelete : t.deleteGame}</span>
                </button>
                {confirmingDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="min-h-[var(--erra-control-height-touch)] rounded-full px-3 text-xs font-medium text-muted transition-colors hover:bg-subtle hover:text-ink lg:min-h-[var(--erra-control-height-desktop)]"
                  >
                    {t.cancel}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[var(--erra-control-height-touch)] rounded-full border border-control bg-elevated px-4 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[var(--erra-control-height-touch)] rounded-full bg-coral px-5 text-xs font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[var(--erra-control-height-desktop)]"
            >
              {mode === 'edit' ? t.saveChanges : t.addGameSubmit}
            </button>
          </div>
        </div>
      </form>
    </AccessibleDialog>
  );
}
