import { EmptyLibraryState } from '../EmptyLibraryState';
import { FramedSelect } from '../FramedSelect';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import type { LibraryDestination } from '../../hooks/useLibraryBrowsing';
import type { GamePatch } from '../../hooks/useGimerraStore';
import { formatPrice, needsAiFill, requiresSoftwareStatusReview } from '../../lib/defaults';
import { getBacklogStatusLabel, getStrings } from '../../lib/i18n';
import type { BacklogStatus, CurrencyCode, GameEntry, Language } from '../../types/game';
import { PriorityBadge, RatingBadge, STATUS_DOT_COLOR } from '../TierBadge';

const ALL_BACKLOG_STATUSES: BacklogStatus[] = [
  'Not Started',
  'Playing',
  'On Hold',
  'Completed',
  'Abandoned',
  'Replay Later',
  'N/A — Software',
];

const MAX_CURRENTLY_PLAYING = 4;
const MAX_CATEGORY_CHIPS = 3;

export interface OverviewViewProps {
  games: GameEntry[];
  currency: CurrencyCode;
  hidePrices: boolean;
  lang: Language;
  onUpdateGame?: (id: string, patch: GamePatch) => boolean;
  onOpenAiSync?: () => void;
  onSelectGame?: (game: GameEntry) => void;
  onOpenLibrary: (destination?: LibraryDestination) => void;
  onOpenAddGame?: () => void;
}

function getGameMeta(game: GameEntry): string {
  const parts: string[] = [];
  if (game.gameStore && game.gameStore !== 'N/A') {
    parts.push(game.gameStore);
  }
  if (game.gameplayExperience) {
    parts.push(game.gameplayExperience);
  }
  return parts.join(' · ');
}

export function OverviewView({
  games,
  currency,
  hidePrices,
  lang,
  onUpdateGame,
  onOpenAiSync,
  onSelectGame,
  onOpenLibrary,
  onOpenAddGame,
}: OverviewViewProps) {
  const t = getStrings(lang);
  const playingHeading = useRef<HTMLHeadingElement>(null);
  const nextHeading = useRef<HTMLHeadingElement>(null);
  const actionFocus = useRef<{ element: HTMLElement; section: 'playing' | 'next' } | null>(null);
  const updateFromOverview = (game: GameEntry, patch: GamePatch, element: HTMLElement, section: 'playing' | 'next') => {
    if (onUpdateGame?.(game.id, patch)) actionFocus.current = { element, section };
  };
  useLayoutEffect(() => {
    const pending = actionFocus.current;
    if (!pending) return;
    if (!pending.element.isConnected) {
      if (document.activeElement === document.body) {
        (pending.section === 'playing' ? playingHeading.current : nextHeading.current)?.focus();
      }
      actionFocus.current = null;
    } else if (onUpdateGame) {
      actionFocus.current = null;
    }
  }, [games, onUpdateGame]);

  const stats = useMemo(() => {
    let playableCount = 0;
    let softwareCount = 0;
    let completedCount = 0;
    let unplayedCount = 0;
    let unplayedAmount = 0;
    let aiFillCount = 0;
    const playing: GameEntry[] = [];
    const upNext: GameEntry[] = [];
    const replayLater: GameEntry[] = [];

    for (const game of games) {
      if (needsAiFill(game)) {
        aiFillCount += 1;
      }

      if (game.backlogStatus === 'N/A — Software') {
        softwareCount += 1;
        continue;
      }

      playableCount += 1;

      if (game.backlogStatus === 'Completed') {
        completedCount += 1;
      } else if (game.backlogStatus === 'Not Started') {
        unplayedCount += 1;
        unplayedAmount += game.boughtPrice;
        if (game.playPriority === 'P1 — Must Play') {
          upNext.push(game);
        }
      } else if (game.backlogStatus === 'Playing') {
        playing.push(game);
      } else if (game.backlogStatus === 'Replay Later') {
        replayLater.push(game);
      }
    }

    const completionRate =
      playableCount > 0 ? Math.round((completedCount / playableCount) * 100) : 0;

    return {
      playableCount,
      softwareCount,
      completedCount,
      completionRate,
      unplayedCount,
      unplayedAmount,
      aiFillCount,
      playing,
      upNext,
      replayLater,
    };
  }, [games]);

  const visiblePlaying = stats.playing.slice(0, MAX_CURRENTLY_PLAYING);
  const hasMorePlaying = stats.playing.length > MAX_CURRENTLY_PLAYING;

  if (games.length === 0) return <div>
    <div className="mb-[var(--erra-layout-heading-gap)] flex items-center justify-between gap-3 lg:h-[var(--erra-typography-heading-line)]">
      <h1 className="text-[length:var(--erra-typography-heading-size)] font-semibold leading-[var(--erra-typography-heading-line)] tracking-[-0.025em] text-ink">{t.overview}</h1>
    </div>
    <EmptyLibraryState lang={lang} onAdd={onOpenAddGame} showCompletionHelp />
  </div>;

  return (
    <div>
      <div className="mb-[var(--erra-layout-heading-gap)] flex items-center justify-between gap-3 lg:h-[var(--erra-typography-heading-line)]">
        <h1 className="text-[length:var(--erra-typography-heading-size)] font-semibold leading-[var(--erra-typography-heading-line)] tracking-[-0.025em] text-ink">
          {t.overview}
        </h1>
      </div>

      {/* KPI Grid — aligned at desktop y=128px, min-height 156px */}
      <section data-overview-summary className="grid grid-cols-1 gap-4 min-[24rem]:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="text-xs font-medium text-muted">{t.playableLibrary}</div>
          <div className="mt-2 text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]">
            {stats.playableCount}
          </div>
          <div data-overview-help className="mt-2 space-y-1 text-sm leading-relaxed text-muted">
            <p>{t.playableHelp}</p>
            {stats.softwareCount > 0 && (
              <span>
                <span className="tabular-nums-clean">{stats.softwareCount}</span>{' '}
                {t.softwareExcluded}
              </span>
            )}
          </div>
          {stats.playing.length > 0 && (
            <button type="button" onClick={() => onOpenLibrary({ statusFilter: 'Playing' })}
              className="mt-1 inline-flex min-h-[var(--erra-control-height-touch)] self-start items-center gap-1 text-left text-sm font-medium text-ink hover:underline lg:min-h-[var(--erra-control-height-desktop)]">
              {t.currentlyPlaying} ({stats.playing.length})<ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="text-xs font-medium text-muted">{t.completionRate}</div>
          <div className="mt-2 text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]">
            {stats.playableCount ? `${stats.completionRate}%` : '—'}
          </div>
          {stats.playableCount ? (
            <div className="mt-3 space-y-1.5">
              <meter
                min={0}
                max={100}
                value={stats.completionRate}
                aria-label={t.completionRate}
                className="gimerra-meter gimerra-meter-tier-a h-2 w-full"
              />
              <div data-overview-help className="text-sm text-muted">
                <span className="tabular-nums-clean">{stats.completedCount}</span> {t.completedOf}{' '}
                <span className="tabular-nums-clean">{stats.playableCount}</span> {t.playableGames}
              </div>
            </div>
          ) : (
            <p data-overview-help className="mt-2 text-sm text-muted">{t.completionUnavailable}</p>
          )}
        </div>

        <div className="min-[24rem]:col-span-2 sm:col-span-1 flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="text-xs font-medium text-muted">{t.unplayedBacklog}</div>
          <div
            title={formatPrice(stats.unplayedAmount, currency, hidePrices)}
            data-overview-amount
            className="mt-2 [overflow-wrap:anywhere] text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]"
          >
            {formatPrice(stats.unplayedAmount, currency, hidePrices)}
          </div>
          <div data-overview-help className="mt-2 text-sm text-muted">
            <span className="tabular-nums-clean">{stats.unplayedCount}</span> {t.unplayedGames}
            <p className="mt-1 leading-relaxed">{t.unplayedHelp}</p>
          </div>
        </div>

        <div className="min-[24rem]:col-span-2 sm:col-span-1 flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{t.missingDetails}</span>
            {stats.aiFillCount > 0 && (
              <span className="h-2 w-2 shrink-0 rounded-full bg-coral" aria-hidden="true" />
            )}
          </div>
          <div className="mt-2 text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]">
            {stats.aiFillCount}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p data-overview-help className="w-full text-sm leading-relaxed text-muted">
              {games.length === 0
                ? t.libraryEmptyHelp
                : stats.aiFillCount
                  ? t.aiFillHelp
                  : t.allDetailsSet}
            </p>
            {stats.aiFillCount > 0 && (
              <button type="button" onClick={() => onOpenLibrary({ unanalyzedOnly: true })}
                className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1 px-1 text-sm font-medium text-ink hover:underline lg:min-h-[var(--erra-control-height-desktop)]">
                {t.reviewMissingDetails}<ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              </button>
            )}
            {onOpenAiSync && (
              <button
                type="button"
                onClick={onOpenAiSync}
                className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full border border-control bg-elevated px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
              >
                <span>{t.syncJson}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Currently Playing */}
      <section className="mt-4 rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLOR.Playing}`}
              aria-hidden="true"
            />
            <h2 ref={playingHeading} tabIndex={-1} className="text-[length:var(--erra-typography-subheading-size)] font-semibold tracking-tight text-ink">
              {t.currentlyPlaying}
            </h2>
            <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
              {stats.playing.length}
            </span>
          </div>

          {hasMorePlaying && (
            <button
              type="button"
              onClick={() => onOpenLibrary({ statusFilter: 'Playing' })}
              className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-ink lg:min-h-[var(--erra-control-height-desktop)]"
            >
              <span>{t.viewAllInLibrary}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {visiblePlaying.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-hairline px-4 py-8 text-center text-sm text-muted">
            <p>{t.currentlyPlayingEmpty}</p>
            <button
              type="button"
              onClick={() => onOpenLibrary()}
              className="mt-2 min-h-[var(--erra-control-height-touch)] rounded-full border border-control bg-elevated px-4 text-xs font-medium text-ink hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
            >
              {t.viewAllInLibrary}
            </button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {visiblePlaying.map((game) => {
              const meta = getGameMeta(game);
              return (
                <article
                  key={game.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-hairline bg-elevated p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {onSelectGame ? (
                        <button
                          type="button"
                          onClick={() => onSelectGame(game)}
                          className="block min-h-[var(--erra-control-height-touch)] max-w-full [overflow-wrap:anywhere] text-left text-sm font-semibold text-ink transition-colors hover:underline lg:min-h-8"
                        >
                          {game.name}
                        </button>
                      ) : (
                        <span className="block max-w-full [overflow-wrap:anywhere] text-sm font-semibold text-ink">
                          {game.name}
                        </span>
                      )}
                      {meta && <div className="mt-0.5 [overflow-wrap:anywhere] text-xs text-muted">{meta}</div>}
                    </div>
                    <PriorityBadge priority={game.playPriority} lang={lang} compact />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
                    <span className="min-w-0 [overflow-wrap:anywhere] text-xs font-medium text-muted tabular-nums-clean">
                      {formatPrice(game.boughtPrice, currency, hidePrices)}
                    </span>
                    {onUpdateGame ? (
                      <FramedSelect compact
                        aria-label={`${t.backlogStatus}: ${game.name}`}
                        value={game.backlogStatus}
                        onChange={(event) => {
                          const next = event.target.value as BacklogStatus;
                          if (next === game.backlogStatus) return;
                          // Exactly the same review as Library: no destructive
                          // reset of rating/priority/AI tags from a quick select.
                          if (requiresSoftwareStatusReview(game.backlogStatus, next)) onSelectGame?.(game);
                          else updateFromOverview(game, { backlogStatus: next }, event.currentTarget, 'playing');
                        }}
                        className="h-[var(--erra-control-height-touch)] rounded-xl border border-control bg-surface px-2.5 text-xs font-medium text-ink lg:h-[var(--erra-control-height-desktop)]"
                      >
                        {ALL_BACKLOG_STATUSES.map((status) => (
                          <option key={status} value={status} disabled={requiresSoftwareStatusReview(game.backlogStatus, status) && !onSelectGame}>
                            {getBacklogStatusLabel(status, lang)}{requiresSoftwareStatusReview(game.backlogStatus, status) ? (lang === 'id' ? ' · Ubah…' : ' · Edit…') : ''}
                          </option>
                        ))}
                      </FramedSelect>
                    ) : (
                      <span className="text-xs text-muted">
                        {getBacklogStatusLabel(game.backlogStatus, lang)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Up Next — Must Play */}
      <section className="mt-4 rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)]">
        <div className="flex items-center gap-2">
          <h2 ref={nextHeading} tabIndex={-1} className="text-[length:var(--erra-typography-subheading-size)] font-semibold tracking-tight text-ink">{t.upNextMustPlay}</h2>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
            {stats.upNext.length}
          </span>
        </div>

        {stats.upNext.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-hairline px-4 py-8 text-center text-sm text-muted">
            <p>{t.upNextEmpty}</p>
            <button
              type="button"
              onClick={() => onOpenLibrary(stats.unplayedCount > 0 ? { statusFilter: 'Not Started' } : {})}
              className="mt-2 min-h-[var(--erra-control-height-touch)] rounded-full border border-control bg-elevated px-4 text-xs font-medium text-ink hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
            >
              {stats.unplayedCount > 0 ? t.browseUnstarted : t.viewAllInLibrary}
            </button>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-hairline overflow-hidden rounded-2xl border border-hairline bg-elevated">
            {stats.upNext.map((game) => {
              const meta = getGameMeta(game);
              const visibleCategories = game.category.slice(0, MAX_CATEGORY_CHIPS);
              const extraCategories = game.category.length - visibleCategories.length;

              return (
                <div
                  key={game.id}
                  className="flex min-h-[56px] flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                    <PriorityBadge priority={game.playPriority} lang={lang} compact />
                    <div className="min-w-0 flex-1">
                      {onSelectGame ? (
                        <button
                          type="button"
                          onClick={() => onSelectGame(game)}
                          className="block min-h-[var(--erra-control-height-touch)] max-w-full [overflow-wrap:anywhere] text-left text-sm font-semibold text-ink transition-colors hover:underline lg:min-h-8"
                        >
                          {game.name}
                        </button>
                      ) : (
                        <span className="block max-w-full [overflow-wrap:anywhere] text-sm font-semibold text-ink">
                          {game.name}
                        </span>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {meta && <span className="min-w-0 [overflow-wrap:anywhere] text-xs text-muted">{meta}</span>}
                        {visibleCategories.map((cat) => (
                          <span
                            key={cat}
                            className="min-w-0 max-w-full rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle [overflow-wrap:anywhere]"
                          >
                            {cat}
                          </span>
                        ))}
                        {extraCategories > 0 && (
                          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
                            +{extraCategories}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <span className="min-w-0 [overflow-wrap:anywhere] text-xs font-medium text-muted tabular-nums-clean">
                      {formatPrice(game.boughtPrice, currency, hidePrices)}
                    </span>
                    {onUpdateGame && (
                      <button
                        type="button"
                        onClick={event => updateFromOverview(game, { backlogStatus: 'Playing' }, event.currentTarget, 'next')}
                        className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 whitespace-nowrap rounded-full border border-control bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                        <span>{t.startPlaying}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Replay Later Strip */}
      <section className="mt-4 rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)]">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLOR['Replay Later']}`}
            aria-hidden="true"
          />
          <h2 className="text-[length:var(--erra-typography-subheading-size)] font-semibold tracking-tight text-ink">{t.replayLater}</h2>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
            {stats.replayLater.length}
          </span>
        </div>

        {stats.replayLater.length === 0 ? (
          <div className="mt-3 text-sm text-muted">{t.replayLaterEmpty}</div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {stats.replayLater.map((game) =>
              onSelectGame ? (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => onSelectGame(game)}
                  className="inline-flex min-h-[var(--erra-control-height-touch)] max-w-full items-center gap-2 rounded-full border border-control bg-elevated py-1 pl-3.5 pr-1.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere] text-left">{game.name}</span>
                  <RatingBadge rating={game.myRating} lang={lang} compact />
                </button>
              ) : (
                <span
                  key={game.id}
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-hairline bg-elevated py-1 pl-3.5 pr-1.5 text-sm font-medium text-ink"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere] text-left">{game.name}</span>
                  <RatingBadge rating={game.myRating} lang={lang} compact />
                </span>
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}
