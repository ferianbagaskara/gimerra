import { FramedSelect } from '../FramedSelect';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Search, Sparkles, X } from 'lucide-react';
import { formatNumberForPriceInput } from '../../lib/currencyInput';
import { parseInlinePrice } from '../../lib/inlinePrice';
import { LIBRARY_DESKTOP_MEDIA_QUERY } from '../../lib/responsive';
import { formatPrice, needsAiFill, requiresSoftwareStatusReview } from '../../lib/defaults';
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
import { PriorityBadge, RatingBadge, StatusPill } from '../TierBadge';
import { InlinePrice, LibraryEditAction, LibrarySelect, type PriceFinish, type VisiblePriceDraft } from '../LibraryQuickEdit';

type InlineGamePatch = Partial<Pick<GameEntry, 'backlogStatus' | 'myRating' | 'gameStore' | 'boughtPrice'>>;

export interface LibraryViewProps {
  games: GameEntry[];
  vocabularies: GimerraVocabularies;
  currency: CurrencyCode;
  hidePrices: boolean;
  lang: Language;
  onUpdateGame?: (id: string, patch: InlineGamePatch) => boolean;
  editingDisabled?: boolean;
  onPriceDraftChange?: (editing: boolean) => void;
  onSelectGame?: (game: GameEntry) => void;
  onOpenAddGame?: () => void;
  onOpenAiSync?: () => void;
}

type SortOption = 'updated' | 'name' | 'price-desc' | 'price-asc' | 'priority' | 'rating';

const ALL_VALUE = '__ALL__';

const BACKLOG_STATUSES: BacklogStatus[] = [
  'Not Started',
  'Playing',
  'On Hold',
  'Completed',
  'Abandoned',
  'Replay Later',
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

const MY_RATINGS: MyRating[] = [
  'S — Best',
  'A — Great',
  'B — Good',
  'C — Bad',
  'D — Trash',
  'N/A — Not Started',
  'N/A — Software',
];

const PRIORITY_RANK: Record<PlayPriority, number> = {
  'P1 — Must Play': 0,
  'P2 — High': 1,
  'P3 — Medium': 2,
  'P4 — Low': 3,
  'P5 — Optional': 4,
  '': 5,
  'N/A — Software': 6,
};

const RATING_RANK: Record<MyRating, number> = {
  'S — Best': 0,
  'A — Great': 1,
  'B — Good': 2,
  'C — Bad': 3,
  'D — Trash': 4,
  'N/A — Not Started': 5,
  'N/A — Software': 6,
};

function mergeOptions(base: string[], extra: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of base) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  const additions: string[] = [];
  for (const item of extra) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    additions.push(trimmed);
  }

  additions.sort((a, b) => a.localeCompare(b));
  return [...result, ...additions];
}

/** Locate the same enabled control after a responsive row remount. Match the
 * stable game ID as well as the accessible name, including duplicate titles. */
function resolveControl(root: HTMLElement | null, id: string, label: string | null): HTMLElement | null {
  if (!label) return null;
  const row = Array.from(root?.querySelectorAll<HTMLElement>('[data-library-game-id]') ?? [])
    .find(element => element.dataset.libraryGameId === id);
  return Array.from(row?.querySelectorAll<HTMLElement>('button[aria-label],select[aria-label],input[aria-label]') ?? [])
    .find(element => element.getAttribute('aria-label') === label && !element.matches(':disabled')) ?? null;
}

export function LibraryView({
  games,
  vocabularies,
  currency,
  hidePrices,
  lang,
  onSelectGame,
  onUpdateGame,
  editingDisabled = false,
  onPriceDraftChange,
  onOpenAddGame,
  onOpenAiSync,
}: LibraryViewProps) {
  const t = getStrings(lang);

  const searchRef = useRef<HTMLInputElement>(null);
  const libraryRoot = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(ALL_VALUE);
  const [priorityFilter, setPriorityFilter] = useState<string>(ALL_VALUE);
  const [ratingFilter, setRatingFilter] = useState<string>(ALL_VALUE);
  const [experienceFilter, setExperienceFilter] = useState<string>(ALL_VALUE);
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL_VALUE);
  const [storeFilter, setStoreFilter] = useState<string>(ALL_VALUE);
  const [unanalyzedOnly, setUnanalyzedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('updated');
  const [moreFilters, setMoreFilters] = useState(false);
  // One draft across the two responsive presentations. Only the visible surface
  // owns an input; resize cannot strand or accidentally save a hidden edit.
  type PriceDraft = VisiblePriceDraft & { id: string; original: number; edited: boolean };
  const [priceDraft, setPriceDraft] = useState<PriceDraft | null>(null);
  const priceDraftRef = useRef<PriceDraft | null>(null);
  const finishingPrice = useRef(false);
  const [desktopLayout, setDesktopLayout] = useState(() => window.matchMedia(LIBRARY_DESKTOP_MEDIA_QUERY).matches);
  type ControlAnchor = { id: string; label: string };
  const resizeFocus = useRef<ControlAnchor | null>(null);
  const editedControl = useRef<{ id: string; element: HTMLElement; label: string | null } | null>(null);
  const setPriceSession = (next: PriceDraft | null) => {
    const hadDraft = priceDraftRef.current !== null;
    priceDraftRef.current = next;
    setPriceDraft(next);
    if (hadDraft !== (next !== null)) onPriceDraftChange?.(next !== null);
  };
  useLayoutEffect(() => {
    const media = window.matchMedia(LIBRARY_DESKTOP_MEDIA_QUERY);
    let current = media.matches;
    const sync = () => {
      if (current !== media.matches) {
        const active = document.activeElement;
        // The active input in a price draft is handled by the new surface's
        // autofocus. Preserve an ordinary focused row control by stable ID
        // and accessible name before React replaces its presentation.
        if (!priceDraftRef.current && active instanceof HTMLElement && libraryRoot.current?.contains(active) && active.matches('button,select,input') && !active.matches(':disabled')) {
          const id = active.closest<HTMLElement>('[data-library-game-id]')?.dataset.libraryGameId;
          const label = active.getAttribute('aria-label');
          if (id && label) resizeFocus.current = { id, label };
        }
        current = media.matches;
      }
      setDesktopLayout(media.matches);
    };
    sync();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', sync);
      return () => media.removeEventListener('change', sync);
    }
    media.addListener?.(sync);
    return () => media.removeListener?.(sync);
  }, []);
  useLayoutEffect(() => {
    if (hidePrices && priceDraftRef.current) {
      priceDraftRef.current = null;
      setPriceDraft(null);
      onPriceDraftChange?.(false);
    }
  }, [hidePrices, onPriceDraftChange]);
  const controlsDisabled = editingDisabled || priceDraft !== null;
  const patchGame = (game: GameEntry, patch: InlineGamePatch, element: HTMLElement | null, restore = true): boolean => {
    if (editingDisabled || !onUpdateGame) return false;
    if (restore && element) editedControl.current = { id: game.id, element, label: element.getAttribute('aria-label') ?? element.querySelector<HTMLElement>('button[aria-label],select[aria-label],input[aria-label]')?.getAttribute('aria-label') ?? null };
    const accepted = onUpdateGame(game.id, patch);
    if (!accepted && restore) editedControl.current = null;
    return accepted;
  };
  const visiblePriceShell = (gameId: string) => Array.from(document.querySelectorAll<HTMLElement>('.gimerra-price-shell'))
    .find(el => el.dataset.gameId === gameId && el.getClientRects().length > 0) ?? null;
  const finishPrice = (reason: PriceFinish, shell: HTMLElement | null) => {
    const current = priceDraftRef.current;
    if (!current || finishingPrice.current) return;
    finishingPrice.current = true;
    const focusTrigger = () => requestAnimationFrame(() => visiblePriceShell(current.id)?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus());
    try {
      if (reason === 'escape' || reason === 'privacy') {
        setPriceSession(null);
        if (reason === 'escape') focusTrigger();
        return;
      }
      const game = games.find(item => item.id === current.id);
      if (editingDisabled || hidePrices || !game || !onUpdateGame) {
        setPriceSession({ ...current, error: 'blocked' });
        return;
      }
      const parsed = parseInlinePrice(current.text, current.original, currency, current.edited);
      if (parsed === null) {
        setPriceSession({ ...current, error: 'invalid' });
        return;
      }
      if (parsed !== game.boughtPrice && !patchGame(game, { boughtPrice: parsed }, shell, reason === 'enter')) {
        setPriceSession({ ...current, error: 'blocked' });
        return;
      }
      setPriceSession(null);
      // Only keyboard submission restores the trigger; pointer/Tab blur must not steal focus.
      if (reason === 'enter' && parsed === game.boughtPrice) focusTrigger();
    } finally {
      finishingPrice.current = false;
    }
  };
  // Disabled controls may not deliver blur. Fall back to completed click-away
  // gestures (not drags/scrolls), and cancel privacy before blur can commit.
  const finishPriceRef = useRef(finishPrice);
  useLayoutEffect(() => { finishPriceRef.current = finishPrice; });
  const draftId = priceDraft?.id;
  useEffect(() => {
    if (!draftId) return;
    let outsidePress: { id: number; x: number; y: number } | null = null;
    const activeShell = () => Array.from(document.querySelectorAll<HTMLElement>('.gimerra-price-shell[data-price-editing="true"]')).find(el => el.getClientRects().length > 0) ?? null;
    const pointerDown = (event: PointerEvent) => {
      outsidePress = null;
      if (!priceDraftRef.current || !(event.target instanceof Element) || !event.isPrimary || event.button !== 0) return;
      const shell = activeShell();
      if (event.target.closest('[data-gimerra-cancel-price]')) {
        finishPriceRef.current('privacy', shell);
        return;
      }
      if (!shell?.contains(event.target)) outsidePress = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const pointerMove = (event: PointerEvent) => {
      if (outsidePress?.id === event.pointerId && Math.hypot(event.clientX - outsidePress.x, event.clientY - outsidePress.y) > 8) outsidePress = null;
    };
    const pointerUp = (event: PointerEvent) => {
      const press = outsidePress;
      outsidePress = null;
      if (!priceDraftRef.current || !press || press.id !== event.pointerId || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) return;
      const shell = activeShell();
      if (event.target instanceof Element && !shell?.contains(event.target)) finishPriceRef.current('blur', shell);
    };
    const pointerCancel = () => { outsidePress = null; };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !priceDraftRef.current || event.defaultPrevented) return;
      event.preventDefault();
      finishPriceRef.current('escape', null);
    };
    document.addEventListener('pointerdown', pointerDown, true);
    document.addEventListener('pointermove', pointerMove, true);
    document.addEventListener('pointerup', pointerUp, true);
    document.addEventListener('pointercancel', pointerCancel, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', pointerDown, true);
      document.removeEventListener('pointermove', pointerMove, true);
      document.removeEventListener('pointerup', pointerUp, true);
      document.removeEventListener('pointercancel', pointerCancel, true);
      document.removeEventListener('keydown', escape);
    };
  }, [draftId]);


  const unanalyzedCount = useMemo(() => games.filter((game) => needsAiFill(game)).length, [games]);

  const experienceOptions = useMemo(
    () =>
      mergeOptions(
        vocabularies.experiences,
        games.map((game) => game.gameplayExperience)
      ),
    [vocabularies.experiences, games]
  );

  const categoryOptions = useMemo(
    () =>
      mergeOptions(
        vocabularies.categories,
        games.flatMap((game) => game.category)
      ),
    [vocabularies.categories, games]
  );

  const storeOptions = useMemo(
    () =>
      mergeOptions(
        vocabularies.stores,
        games.map((game) => game.gameStore)
      ),
    [vocabularies.stores, games]
  );

  const advancedFilters = [
    priorityFilter !== ALL_VALUE &&
      `${t.colPriority}: ${priorityFilter === '' ? t.unassigned : getPlayPriorityLabel(priorityFilter as PlayPriority, lang)}`,
    ratingFilter !== ALL_VALUE &&
      `${t.colRating}: ${getMyRatingLabel(ratingFilter as MyRating, lang)}`,
    experienceFilter !== ALL_VALUE && `${t.colExperience}: ${experienceFilter}`,
    categoryFilter !== ALL_VALUE && `${t.colCategories}: ${categoryFilter}`,
    storeFilter !== ALL_VALUE && `${t.colStore}: ${storeFilter}`,
    unanalyzedOnly && t.unanalyzed,
  ].filter((value): value is string => typeof value === 'string');
  const activeFilters = [
    searchQuery.trim() !== '' && `${t.searchPlaceholder.split(',')[0]}: ${searchQuery.trim()}`,
    statusFilter !== ALL_VALUE &&
      `${t.colStatus}: ${getBacklogStatusLabel(statusFilter as BacklogStatus, lang)}`,
    ...advancedFilters,
  ].filter((value): value is string => typeof value === 'string');
  const hasActiveFilters = activeFilters.length > 0;

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter(ALL_VALUE);
    setPriorityFilter(ALL_VALUE);
    setRatingFilter(ALL_VALUE);
    setExperienceFilter(ALL_VALUE);
    setCategoryFilter(ALL_VALUE);
    setStoreFilter(ALL_VALUE);
    setUnanalyzedOnly(false);
    searchRef.current?.focus();
  };

  const filteredGames = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matched = games.filter((game) => {
      if (unanalyzedOnly && !needsAiFill(game)) return false;
      if (statusFilter !== ALL_VALUE && game.backlogStatus !== statusFilter) return false;
      if (priorityFilter !== ALL_VALUE && game.playPriority !== priorityFilter) return false;
      if (ratingFilter !== ALL_VALUE && game.myRating !== ratingFilter) return false;
      if (experienceFilter !== ALL_VALUE && game.gameplayExperience !== experienceFilter) {
        return false;
      }
      if (categoryFilter !== ALL_VALUE && !game.category.includes(categoryFilter)) return false;
      if (storeFilter !== ALL_VALUE && game.gameStore !== storeFilter) return false;

      if (query) {
        const matchesName = game.name.toLowerCase().includes(query);
        const matchesStore = game.gameStore.toLowerCase().includes(query);
        const matchesExp = game.gameplayExperience.toLowerCase().includes(query);
        const matchesCat = game.category.some((tag) => tag.toLowerCase().includes(query));
        if (!matchesName && !matchesStore && !matchesExp && !matchesCat) return false;
      }

      return true;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'price-desc':
          if (b.boughtPrice !== a.boughtPrice) return b.boughtPrice - a.boughtPrice;
          return a.name.localeCompare(b.name);
        case 'price-asc':
          if (a.boughtPrice !== b.boughtPrice) return a.boughtPrice - b.boughtPrice;
          return a.name.localeCompare(b.name);
        case 'priority': {
          const diff =
            (PRIORITY_RANK[a.playPriority] ?? 99) - (PRIORITY_RANK[b.playPriority] ?? 99);
          return diff !== 0 ? diff : a.name.localeCompare(b.name);
        }
        case 'rating': {
          const diff = (RATING_RANK[a.myRating] ?? 99) - (RATING_RANK[b.myRating] ?? 99);
          return diff !== 0 ? diff : a.name.localeCompare(b.name);
        }
        case 'updated':
        default: {
          const updatedDiff = b.updatedAt.localeCompare(a.updatedAt);
          if (updatedDiff !== 0) return updatedDiff;
          const addedDiff = b.addedAt.localeCompare(a.addedAt);
          if (addedDiff !== 0) return addedDiff;
          return a.name.localeCompare(b.name);
        }
      }
    });

    return sorted;
  }, [
    games,
    searchQuery,
    statusFilter,
    priorityFilter,
    ratingFilter,
    experienceFilter,
    categoryFilter,
    storeFilter,
    unanalyzedOnly,
    sortBy,
  ]);

  // A filter can remove the changed row. Never leave keyboard users on the body.
  useLayoutEffect(() => {
    const edited = editedControl.current;
    if (!edited) return;
    if (!filteredGames.some(game => game.id === edited.id)) {
      searchRef.current?.focus();
      editedControl.current = null;
    } else if (!editingDisabled) {
      if (document.activeElement === document.body) {
        // A breakpoint crossing during a verified save may replace the old
        // native control. Restore only if no other element now owns focus.
        const connected = edited.element.isConnected
          ? (edited.element.matches('button,select,input') ? edited.element : edited.element.querySelector<HTMLElement>('button:not(:disabled),select:not(:disabled)'))
          : null;
        const target = connected && !connected.matches(':disabled') ? connected : resolveControl(libraryRoot.current, edited.id, edited.label);
        (target ?? searchRef.current)?.focus();
      }
      editedControl.current = null;
    }
  }, [filteredGames, editingDisabled]);
  useLayoutEffect(() => {
    const anchor = resizeFocus.current;
    if (!anchor) return;
    resizeFocus.current = null;
    if (document.activeElement !== document.body) return;
    const target = resolveControl(libraryRoot.current, anchor.id, anchor.label);
    if (target) target.focus();
    else if (!editingDisabled && !priceDraftRef.current) searchRef.current?.focus();
  }, [desktopLayout, editingDisabled]);

  const statusCell = (game: GameEntry) => !onUpdateGame ? <StatusPill status={game.backlogStatus} lang={lang} /> : (
    <LibrarySelect label={`${t.colStatus}: ${game.name}`} display={getBacklogStatusLabel(game.backlogStatus, lang)} disabled={controlsDisabled} value={game.backlogStatus} onChange={event => {
      const next = event.target.value as BacklogStatus;
      if (next === game.backlogStatus || controlsDisabled) return;
      if (requiresSoftwareStatusReview(game.backlogStatus, next)) {
        // Software conversion also clears rating/AI tags. Require explicit full-form Save.
        onSelectGame?.(game);
      } else patchGame(game, { backlogStatus: next }, event.currentTarget);
    }}>
      {BACKLOG_STATUSES.map(value => <option key={value} value={value}>{getBacklogStatusLabel(value, lang)}{requiresSoftwareStatusReview(game.backlogStatus, value) ? (lang === 'id' ? ' · Ubah…' : ' · Edit…') : ''}</option>)}
    </LibrarySelect>
  );
  const ratingCell = (game: GameEntry) => !onUpdateGame ? <RatingBadge rating={game.myRating} lang={lang} compact /> : (
    <LibrarySelect label={`${t.colRating}: ${game.name}`} display={getMyRatingLabel(game.myRating, lang)} disabled={controlsDisabled || game.backlogStatus === 'N/A — Software'} value={game.myRating} onChange={event => {
      const next = event.target.value as MyRating;
      if (!controlsDisabled && next !== game.myRating && next !== 'N/A — Software') patchGame(game, { myRating: next }, event.currentTarget);
    }}>{MY_RATINGS.map(value => <option key={value} value={value} disabled={value === 'N/A — Software'}>{getMyRatingLabel(value, lang)}</option>)}</LibrarySelect>
  );
  const storeCell = (game: GameEntry) => !onUpdateGame ? <span className="break-words [overflow-wrap:anywhere]">{game.gameStore}</span> : (
    <LibrarySelect label={`${t.colStore}: ${game.name}`} display={game.gameStore} disabled={controlsDisabled} value={game.gameStore} onChange={event => {
      if (!controlsDisabled && event.target.value !== game.gameStore) patchGame(game, { gameStore: event.target.value }, event.currentTarget);
    }}>{Array.from(new Set([game.gameStore, 'N/A', ...storeOptions])).map(value => <option key={value} value={value}>{value || '—'}</option>)}</LibrarySelect>
  );
  const priceCell = (game: GameEntry, surface: string) => {
    if (!onUpdateGame || hidePrices) return formatPrice(game.boughtPrice, currency, hidePrices);
    const desktop = surface === 'desktop';
    const active = priceDraft?.id === game.id && desktop === desktopLayout;
    return (
      <InlinePrice name={game.name} gameId={game.id} value={game.boughtPrice} currency={currency} lang={lang} desktop={desktop}
        draft={active ? priceDraft : null} disabled={editingDisabled || (priceDraft !== null && !active)}
        onBegin={() => {
          if (editingDisabled || priceDraftRef.current) return;
          setPriceSession({ id: game.id, original: game.boughtPrice, text: formatNumberForPriceInput(game.boughtPrice, currency), edited: false, error: null });
        }}
        onChange={text => {
          const current = priceDraftRef.current;
          if (current?.id === game.id) setPriceSession({ ...current, text, edited: true, error: null });
        }}
        onFinish={finishPrice}
      />
    );
  };
  const editAction = (game: GameEntry) => onSelectGame && <LibraryEditAction name={game.name} disabled={controlsDisabled} onClick={() => onSelectGame(game)} />;

  const selectClassName =
    'h-[var(--erra-control-height-touch)] min-w-0 w-full rounded-xl border border-control bg-elevated px-2.5 text-base font-medium text-ink lg:text-xs lg:h-[var(--erra-control-height-desktop)]';

  if (games.length === 0) {
    return (
      <div>
        <div className="mb-[var(--erra-layout-heading-gap)] flex items-center justify-between gap-3 lg:h-[var(--erra-typography-heading-line)]">
          <h1 className="text-[length:var(--erra-typography-heading-size)] font-semibold leading-[var(--erra-typography-heading-line)] tracking-[-0.025em] text-ink">
            {t.library}
          </h1>
        </div>
        <section className="rounded-2xl border border-hairline bg-surface px-6 py-16 text-center md:rounded-3xl">
          <p className="text-base font-semibold text-ink">{t.noGamesYet}</p>
          <p className="mt-2 text-sm text-muted">{t.libraryEmptyHelp}</p>
          {onOpenAddGame && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={onOpenAddGame}
                className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-2 rounded-full bg-coral px-5 py-2.5 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[var(--erra-control-height-desktop)]"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span>{t.addFirstGame}</span>
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div ref={libraryRoot}>
      <div className="mb-[var(--erra-layout-heading-gap)] flex items-center justify-between gap-3 lg:h-[var(--erra-typography-heading-line)]">
        <h1 className="text-[length:var(--erra-typography-heading-size)] font-semibold leading-[var(--erra-typography-heading-line)] tracking-[-0.025em] text-ink">
          {t.library}
        </h1>
      </div>

      {/* Toolbar & Filters */}
      <fieldset disabled={priceDraft !== null} className="min-w-0 rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)]">
        <div className="grid min-w-0 grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,180px)_minmax(0,200px)_auto]">
          <div className="relative min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              strokeWidth={1.75}
            />
            <input
              type="search"
              ref={searchRef}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="h-[var(--erra-control-height-touch)] w-full rounded-xl border border-control bg-elevated pl-9 pr-3 text-base text-ink lg:text-sm placeholder:text-muted lg:h-[var(--erra-control-height-desktop)]"
            />
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:contents">
            <FramedSelect
              aria-label={t.colStatus}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className={selectClassName}
            >
              <option value={ALL_VALUE}>{t.allStatuses}</option>
              {BACKLOG_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {getBacklogStatusLabel(status, lang)}
                </option>
              ))}
            </FramedSelect>
            <label className="sr-only" htmlFor="library-sort">
              {t.sortBy}
            </label>
            <FramedSelect
              id="library-sort"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
              className={selectClassName}
            >
              <option value="updated">{t.sortUpdated}</option>
              <option value="name">{t.sortName}</option>
              <option value="price-desc">{t.sortPriceDesc}</option>
              <option value="price-asc">{t.sortPriceAsc}</option>
              <option value="priority">{t.sortPriority}</option>
              <option value="rating">{t.sortRating}</option>
            </FramedSelect>
          </div>
          <button
            type="button"
            aria-expanded={moreFilters}
            aria-controls="library-more-filters"
            onClick={() => setMoreFilters(!moreFilters)}
            className="flex min-h-[var(--erra-control-height-touch)] min-w-0 items-center justify-between gap-2 rounded-xl border border-control bg-elevated px-3 text-xs font-semibold text-ink hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
          >
            <span>
              {t.moreFilters}
              {advancedFilters.length > 0 ? ` (${advancedFilters.length})` : ''}
            </span>
            {moreFilters ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-muted" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            )}
          </button>
        </div>
        {moreFilters && (
          <div id="library-more-filters" className="mt-3 space-y-2 border-t border-hairline pt-3">
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              <FramedSelect
                aria-label={t.colPriority}
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value)}
                className={selectClassName}
              >
                <option value={ALL_VALUE}>{t.allPriorities}</option>
                {PLAY_PRIORITIES.map((priority) => (
                  <option key={priority || '__unassigned__'} value={priority}>
                    {priority === '' ? t.unassigned : getPlayPriorityLabel(priority, lang)}
                  </option>
                ))}
              </FramedSelect>

              <FramedSelect
                aria-label={t.colRating}
                value={ratingFilter}
                onChange={(event) => setRatingFilter(event.target.value)}
                className={selectClassName}
              >
                <option value={ALL_VALUE}>{t.allRatings}</option>
                {MY_RATINGS.map((rating) => (
                  <option key={rating} value={rating}>
                    {getMyRatingLabel(rating, lang)}
                  </option>
                ))}
              </FramedSelect>

              <FramedSelect
                aria-label={t.colExperience}
                value={experienceFilter}
                onChange={(event) => setExperienceFilter(event.target.value)}
                className={selectClassName}
              >
                <option value={ALL_VALUE}>{t.allExperiences}</option>
                {experienceOptions.map((experience) => (
                  <option key={experience} value={experience}>
                    {experience}
                  </option>
                ))}
              </FramedSelect>

              <FramedSelect
                aria-label={t.colCategories}
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className={selectClassName}
              >
                <option value={ALL_VALUE}>{t.allCategories}</option>
                {categoryOptions.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </FramedSelect>

              <FramedSelect
                aria-label={t.colStore}
                value={storeFilter}
                onChange={(event) => setStoreFilter(event.target.value)}
                className={selectClassName}
              >
                <option value={ALL_VALUE}>{t.allStores}</option>
                {storeOptions.map((store) => (
                  <option key={store} value={store}>
                    {store}
                  </option>
                ))}
              </FramedSelect>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setUnanalyzedOnly((prev) => !prev)}
                aria-pressed={unanalyzedOnly}
                className={`inline-flex h-[var(--erra-control-height-touch)] items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors lg:h-[var(--erra-control-height-desktop)] ${
                  unanalyzedOnly
                    ? 'bg-active-pill text-active-ink'
                    : 'border border-control bg-elevated text-ink hover:bg-subtle'
                }`}
              >
                <span>{t.unanalyzed}</span>
                <span className="tabular-nums-clean opacity-80">({unanalyzedCount})</span>
              </button>{' '}
              {onOpenAiSync && unanalyzedCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenAiSync}
                  className="inline-flex h-[var(--erra-control-height-touch)] items-center gap-1.5 whitespace-nowrap rounded-full border border-control bg-elevated px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:h-[var(--erra-control-height-desktop)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-coral" strokeWidth={1.75} />
                  <span>{t.syncJson}</span>
                </button>
              )}
            </div>
          </div>
        )}
        {!moreFilters && <div id="library-more-filters" hidden />}
        {hasActiveFilters && (
          <p className="mt-3 break-words text-xs leading-relaxed text-muted">
            <span className="font-semibold text-ink">
              {t.activeFilters} ({activeFilters.length}):
            </span>{' '}
            {activeFilters.join(' · ')}
          </p>
        )}

        {/* Meta strip: count + clear filters */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <p className="text-xs text-muted" aria-live="polite">
            {t.showingCount}{' '}
            <span className="tabular-nums-clean font-semibold text-ink">
              {filteredGames.length} / {games.length}
            </span>
          </p>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1 rounded-full border border-control bg-subtle px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-hairline lg:min-h-[36px]"
            >
              <X className="h-3 w-3" strokeWidth={1.75} />
              <span>{t.clearFilters}</span>
            </button>
          )}
        </div>
      </fieldset>

      {/* Filtered empty state */}
      {filteredGames.length === 0 ? (
        <section className="mt-4 rounded-2xl border border-hairline bg-surface px-6 py-12 text-center md:rounded-3xl">
          <p className="text-sm font-medium text-muted">{t.noGamesMatch}</p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full border border-control bg-elevated px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.clearFilters}</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Render only the current breakpoint presentation. Mounting both creates
              a second set of native option trees and cards for every game. */}
          {desktopLayout && <section className="mt-[var(--erra-layout-section-gap)] overflow-hidden rounded-3xl border border-hairline bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full table-fixed border-collapse text-left">
                <caption className="sr-only">{t.library}</caption>
                <colgroup>
                  <col className="w-[26%]" />
                  <col className="w-[17%]" />
                  <col className="w-[17%]" />
                  <col className="w-[16%]" />
                  <col className="w-[14%]" />
                  {onSelectGame && <col className="w-[10%]" />}
                </colgroup>
                <thead>
                  <tr className="border-b border-hairline text-xs font-medium text-muted">
                    <th scope="col" className="px-5 py-3.5">{t.colGame}</th>
                    <th scope="col" className="px-2 py-3.5">{t.colStatus}</th>
                    <th scope="col" className="px-2 py-3.5">{t.colRating}</th>
                    <th scope="col" className="px-2 py-3.5">{t.colStore}</th>
                    <th scope="col" className="px-2 py-3.5 text-right">{t.colPrice}</th>
                    {onSelectGame && (
                      <th scope="col" className="px-2 py-3.5 text-right"><span className="sr-only">{t.editGameTitle}</span></th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {filteredGames.map(game => (
                    <tr key={game.id} data-library-game-id={game.id} className="transition-colors hover:bg-subtle/60">
                      <th scope="row" className="px-5 py-3 align-middle text-ink">
                        <span className="gimerra-game-title block text-sm font-semibold [overflow-wrap:anywhere]">{game.name}</span>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-normal text-muted">
                          <PriorityBadge priority={game.playPriority} lang={lang} compact />
                          {game.gameplayExperience && <span className="min-w-0 [overflow-wrap:anywhere]">{game.gameplayExperience}</span>}
                        </div>
                        {game.category.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1 text-xs font-normal">
                            {game.category.map(tag => <span key={tag} className="max-w-full rounded-full bg-subtle px-2 py-0.5 text-muted-subtle [overflow-wrap:anywhere]">{tag}</span>)}
                          </div>
                        )}
                      </th>
                      <td className="px-2 py-3">{statusCell(game)}</td>
                      <td className="px-2 py-3">{ratingCell(game)}</td>
                      <td className="px-2 py-3 text-xs text-muted">{storeCell(game)}</td>
                      <td className="px-2 py-3 text-right text-xs font-medium text-ink tabular-nums-clean [overflow-wrap:anywhere]">{priceCell(game, 'desktop')}</td>
                      {onSelectGame && <td className="px-2 py-3 text-right">{editAction(game)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>}

          {/* Mobile cards; the parent retains a price draft across layout changes. */}
          {!desktopLayout && <div className="mt-[var(--erra-layout-section-gap)] space-y-[var(--erra-layout-section-gap)]">
            {filteredGames.map((game) => (
              <article
                key={game.id}
                data-library-game-id={game.id}
                className="min-h-[56px] w-full min-w-0 rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="gimerra-game-title text-sm font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                      {game.name}
                    </h3>

                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  <div className="text-xs text-muted">{t.colPrice}<div className="mt-1 text-sm text-ink">{priceCell(game, 'mobile')}</div></div>
                  <div className="text-xs text-muted">{t.colStatus}<div className="mt-1">{statusCell(game)}</div></div>
                  <div className="text-xs text-muted">{t.colRating}<div className="mt-1">{ratingCell(game)}</div></div>
                  <PriorityBadge priority={game.playPriority} lang={lang} compact />
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <div className="w-full">{t.colStore}<div className="mt-1">{storeCell(game)}</div></div>
                  {game.gameplayExperience && (
                    <span className="min-w-0 text-ink [overflow-wrap:anywhere]">{game.gameplayExperience}</span>
                  )}
                </div>

                {game.category.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {game.category.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex max-w-full break-all items-center rounded-full bg-subtle px-2 py-0.5 text-xs text-muted-subtle"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {onSelectGame && (
                  <div className="mt-3 flex justify-end border-t border-hairline pt-3">
                    {editAction(game)}
                  </div>
                )}
              </article>
            ))}
          </div>}
        </>
      )}
    </div>
  );
}
