import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Search, Sparkles, X } from 'lucide-react';
import { formatPrice, needsAiFill } from '../../lib/defaults';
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
import { InlinePrice, LibraryEditAction, quickControl } from '../LibraryQuickEdit';

type InlineGamePatch = Partial<Pick<GameEntry, 'backlogStatus' | 'myRating' | 'gameStore' | 'boughtPrice'>>;

export interface LibraryViewProps {
  games: GameEntry[];
  vocabularies: GimerraVocabularies;
  currency: CurrencyCode;
  hidePrices: boolean;
  lang: Language;
  onUpdateGame?: (id: string, patch: InlineGamePatch) => void;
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
  const [priceDraft, setPriceDraft] = useState<string | null>(null);
  const [priceReset, setPriceReset] = useState(0);
  const editedControl = useRef<{ id: string; element: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    if (hidePrices) setPriceDraft(null);
  }, [hidePrices]);
  const controlsDisabled = editingDisabled || priceDraft !== null;
  const patchGame = (game: GameEntry, patch: InlineGamePatch, element: HTMLElement) => {
    if (editingDisabled || !onUpdateGame) return;
    editedControl.current = { id: game.id, element };
    onUpdateGame(game.id, patch);
  };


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
      if (document.activeElement === document.body && edited.element.isConnected) (edited.element.matches('button,select,input') ? edited.element : edited.element.querySelector<HTMLElement>('button:not(:disabled), select:not(:disabled)'))?.focus();
      editedControl.current = null;
    }
  }, [filteredGames, editingDisabled]);

  const statusCell = (game: GameEntry) => !onUpdateGame ? <StatusPill status={game.backlogStatus} lang={lang} /> : (
    <select className={quickControl} aria-label={`${t.colStatus}: ${game.name}`} disabled={controlsDisabled} value={game.backlogStatus} onChange={event => {
      const next = event.target.value as BacklogStatus;
      if (next === game.backlogStatus || controlsDisabled) return;
      if (next === 'N/A — Software' || game.backlogStatus === 'N/A — Software') {
        // Software conversion also clears rating/AI tags. Require explicit full-form Save.
        onSelectGame?.(game);
      } else patchGame(game, { backlogStatus: next }, event.currentTarget);
    }}>
      {BACKLOG_STATUSES.map(value => <option key={value} value={value}>{getBacklogStatusLabel(value, lang)}{value === 'N/A — Software' || game.backlogStatus === 'N/A — Software' ? ' · Edit…' : ''}</option>)}
    </select>
  );
  const ratingCell = (game: GameEntry) => !onUpdateGame ? <RatingBadge rating={game.myRating} lang={lang} compact /> : (
    <select className={quickControl} aria-label={`${t.colRating}: ${game.name}`} disabled={controlsDisabled || game.backlogStatus === 'N/A — Software'} value={game.myRating} onChange={event => {
      const next = event.target.value as MyRating;
      if (!controlsDisabled && next !== game.myRating && next !== 'N/A — Software') patchGame(game, { myRating: next }, event.currentTarget);
    }}>{MY_RATINGS.map(value => <option key={value} value={value} disabled={value === 'N/A — Software'}>{getMyRatingLabel(value, lang)}</option>)}</select>
  );
  const storeCell = (game: GameEntry) => !onUpdateGame ? game.gameStore : (
    <select className={quickControl} aria-label={`${t.colStore}: ${game.name}`} disabled={controlsDisabled} value={game.gameStore} onChange={event => {
      if (!controlsDisabled && event.target.value !== game.gameStore) patchGame(game, { gameStore: event.target.value }, event.currentTarget);
    }}>{Array.from(new Set([game.gameStore, 'N/A', ...storeOptions])).map(value => <option key={value} value={value}>{value || '—'}</option>)}</select>
  );
  const priceCell = (game: GameEntry, surface: string) => !onUpdateGame || hidePrices ? formatPrice(game.boughtPrice, currency, hidePrices) : (
    <InlinePrice key={`${surface}:${game.id}:${priceReset}`} name={game.name} value={game.boughtPrice} currency={currency} lang={lang} disabled={editingDisabled || (priceDraft !== null && priceDraft !== `${surface}:${game.id}`)}
      onDraftChange={editing => { setPriceDraft(editing ? `${surface}:${game.id}` : null); onPriceDraftChange?.(editing); }} onCommit={(value, element) => patchGame(game, { boughtPrice: value }, element)} />
  );
  const editAction = (game: GameEntry) => onSelectGame && <LibraryEditAction name={game.name} disabled={controlsDisabled} onClick={() => onSelectGame(game)} />;

  const selectClassName =
    'h-11 min-w-0 w-full rounded-xl border border-hairline bg-elevated px-2.5 text-base font-medium text-ink focus:border-coral sm:text-xs lg:h-10';

  if (games.length === 0) {
    return (
      <div>
        <div className="mb-3 flex items-center justify-between gap-3 lg:h-[26px]">
          <h1 className="text-[20px] font-semibold leading-[26px] tracking-[-0.025em] text-ink">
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-coral px-5 py-2.5 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[40px]"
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
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 lg:h-[26px]">
        <h1 className="text-[20px] font-semibold leading-[26px] tracking-[-0.025em] text-ink">
          {t.library}
        </h1>
      </div>

      {priceDraft !== null && <p className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted" role="status">
        {lang === 'id' ? 'Simpan atau batalkan harga sebelum melanjutkan.' : 'Save or cancel the price before continuing.'}
        <button type="button" className="min-h-11 rounded-lg border border-hairline px-3 text-ink lg:min-h-8" onClick={() => { setPriceDraft(null); setPriceReset(value => value + 1); onPriceDraftChange?.(false); requestAnimationFrame(() => searchRef.current?.focus()); }}>{t.cancel}</button>
      </p>}
      {/* Toolbar & Filters */}
      <fieldset disabled={priceDraft !== null} className="min-w-0 rounded-2xl border border-hairline bg-surface p-4 md:rounded-3xl md:p-5">
        <div className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,160px)_minmax(0,180px)_auto]">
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
              className="h-11 w-full rounded-xl border border-hairline bg-elevated pl-9 pr-3 text-base text-ink sm:text-sm placeholder:text-muted focus:border-coral lg:h-10"
            />
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 md:contents">
            <select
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
            </select>
            <label className="sr-only" htmlFor="library-sort">
              {t.sortBy}
            </label>
            <select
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
            </select>
          </div>
          <button
            type="button"
            aria-expanded={moreFilters}
            aria-controls="library-more-filters"
            onClick={() => setMoreFilters(!moreFilters)}
            className="flex min-h-[44px] min-w-0 items-center justify-between gap-2 rounded-xl border border-hairline bg-elevated px-3 text-xs font-semibold text-ink hover:bg-subtle lg:min-h-10"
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
            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <select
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
              </select>

              <select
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
              </select>

              <select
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
              </select>

              <select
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
              </select>

              <select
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
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setUnanalyzedOnly((prev) => !prev)}
                aria-pressed={unanalyzedOnly}
                className={`inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors lg:h-10 ${
                  unanalyzedOnly
                    ? 'bg-active-pill text-active-ink'
                    : 'border border-hairline bg-elevated text-ink hover:bg-subtle'
                }`}
              >
                <span>{t.unanalyzed}</span>
                <span className="tabular-nums-clean opacity-80">({unanalyzedCount})</span>
              </button>{' '}
              {onOpenAiSync && unanalyzedCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenAiSync}
                  className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-elevated px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:h-10"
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
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-subtle px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-hairline lg:min-h-[36px]"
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-hairline bg-elevated px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{t.clearFilters}</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Desktop pure-typography table with native row & button semantics */}
          <section className="mt-4 hidden overflow-hidden rounded-3xl border border-hairline bg-surface md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">{t.library}</caption>
                <thead>
                  <tr className="border-b border-hairline text-xs font-medium text-muted">
                    <th scope="col" className="px-5 py-3.5">
                      {t.colGame}
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      {t.colStatus}
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-center">
                      {t.colPriority}
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-center">
                      {t.colRating}
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      {t.colExperience}
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      {t.colCategories}
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      {t.colStore}
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-right">
                      {t.colPrice}
                    </th>
                    {onSelectGame && (
                      <th scope="col" className="w-14 px-3 py-3.5 text-right">
                        <span className="sr-only">{t.editGameTitle}</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {filteredGames.map((game) => {
                    const visibleCategories = game.category.slice(0, 3);
                    const overflowCount = game.category.length - visibleCategories.length;

                    return (
                      <tr key={game.id} className="h-[52px] transition-colors hover:bg-subtle/60">
                        <th scope="row" className="max-w-[240px] px-5 py-3 font-semibold text-ink">
                          <span className="block max-w-full truncate text-sm font-semibold">{game.name}</span>
                        </th>
                        <td className="px-3 py-3">
                          {statusCell(game)}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <PriorityBadge priority={game.playPriority} lang={lang} compact />
                        </td>
                        <td className="px-3 py-3 text-center">
                          {ratingCell(game)}
                        </td>
                        <td className="max-w-[180px] px-3 py-3">
                          {game.gameplayExperience ? (
                            <span className="block truncate text-xs text-ink">
                              {game.gameplayExperience}
                            </span>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {game.category.length > 0 ? (
                            <div
                              className="flex flex-wrap items-center gap-1"
                              title={game.category.join(', ')}
                            >
                              {visibleCategories.map((tag) => (
                                <span
                                  key={tag}
                                  className="inline-flex items-center whitespace-nowrap rounded-full bg-subtle px-2 py-0.5 text-xs text-muted-subtle"
                                >
                                  {tag}
                                </span>
                              ))}
                              {overflowCount > 0 && (
                                <span className="tabular-nums-clean inline-flex max-w-full break-all items-center rounded-full bg-subtle px-2 py-0.5 text-xs text-muted-subtle">
                                  +{overflowCount}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-muted">
                          {storeCell(game)}
                        </td>
                        <td className="tabular-nums-clean whitespace-nowrap px-3 py-3 text-right text-sm font-medium text-ink">
                          {priceCell(game, 'desktop')}
                        </td>
                        {onSelectGame && (
                          <td className="px-3 py-3 text-right">
                            {editAction(game)}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile cards */}
          <div className="mt-4 space-y-4 md:hidden">
            {filteredGames.map((game) => (
              <article
                key={game.id}
                className="min-h-[56px] w-full rounded-2xl border border-hairline bg-surface p-4 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold leading-snug text-ink">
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
                    <span className="text-ink">{game.gameplayExperience}</span>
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
          </div>
        </>
      )}
    </div>
  );
}
