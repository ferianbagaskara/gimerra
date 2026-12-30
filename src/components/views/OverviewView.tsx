import { EmptyLibraryState } from '../EmptyLibraryState';
import { FramedSelect } from '../FramedSelect';
import { useMemo } from 'react';
import { ArrowRight, Play } from 'lucide-react';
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
  onUpdateGame?: (id: string, patch: GamePatch) => void;
  onOpenAiSync?: () => void;
  onSelectGame?: (game: GameEntry) => void;
  onOpenLibrary: () => void;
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
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="text-xs font-medium text-muted">{t.playableLibrary}</div>
          <div className="mt-2 text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]">
            {stats.playableCount}
          </div>
          <div className="mt-2 space-y-1 text-xs leading-relaxed text-muted">
            <p>{t.playableHelp}</p>
            {stats.softwareCount > 0 && (
              <span>
                <span className="tabular-nums-clean">{stats.softwareCount}</span>{' '}
                {t.softwareExcluded}
              </span>
            )}
          </div>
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
              <div className="text-xs text-muted">
                <span className="tabular-nums-clean">{stats.completedCount}</span> {t.completedOf}{' '}
                <span className="tabular-nums-clean">{stats.playableCount}</span> {t.playableGames}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted">{t.completionUnavailable}</p>
          )}
        </div>

        <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="text-xs font-medium text-muted">{t.unplayedBacklog}</div>
          <div
            title={formatPrice(stats.unplayedAmount, currency, hidePrices)}
            className="mt-2 truncate text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]"
          >
            {formatPrice(stats.unplayedAmount, currency, hidePrices)}
          </div>
          <div className="mt-2 text-xs text-muted">
            <span className="tabular-nums-clean">{stats.unplayedCount}</span> {t.unplayedGames}
            <p className="mt-1 leading-relaxed">{t.unplayedHelp}</p>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-hairline bg-surface p-[var(--erra-layout-card-padding-mobile)] md:rounded-3xl md:p-[var(--erra-layout-card-padding-desktop)] lg:min-h-[var(--erra-layout-kpi-min-height-desktop)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">{t.missingDetails}</span>
            {stats.aiFillCount > 0 && (
              <span className="h-2 w-2 shrink-0 rounded-full bg-coral" aria-hidden="true" />
            )}
          </div>
          <div className="mt-2 text-[length:var(--erra-typography-kpi-mobile-size)] font-bold leading-[1.15] tracking-tight text-ink tabular-nums-clean lg:text-[length:var(--erra-typography-kpi-desktop-size)]">
            {stats.aiFillCount}
          </div>
          <div className="mt-2 space-y-2">
            <p className="text-xs leading-relaxed text-muted">
              {games.length === 0
                ? t.libraryEmptyHelp
                : stats.aiFillCount
                  ? t.aiFillHelp
                  : t.allDetailsSet}
            </p>
            {onOpenAiSync && (
              <button
                type="button"
                onClick={onOpenAiSync}
                className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 rounded-full border border-control bg-elevated px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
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
            <h2 className="text-[length:var(--erra-typography-subheading-size)] font-semibold tracking-tight text-ink">
              {t.currentlyPlaying}
            </h2>
            <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
              {stats.playing.length}
            </span>
          </div>

          {hasMorePlaying && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1 text-xs font-semibold text-muted transition-colors hover:text-ink lg:min-h-[32px]"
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
              onClick={games.length === 0 && onOpenAddGame ? onOpenAddGame : onOpenLibrary}
              className="mt-2 min-h-[var(--erra-control-height-touch)] rounded-full border border-control bg-elevated px-4 text-xs font-medium text-ink hover:bg-subtle lg:min-h-9"
            >
              {games.length === 0 && onOpenAddGame ? t.addFirstGame : t.viewAllInLibrary}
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
                          className="block max-w-full truncate text-left text-sm font-semibold text-ink transition-colors hover:underline"
                        >
                          {game.name}
                        </button>
                      ) : (
                        <span className="block max-w-full truncate text-sm font-semibold text-ink">
                          {game.name}
                        </span>
                      )}
                      {meta && <div className="mt-0.5 truncate text-xs text-muted">{meta}</div>}
                    </div>
                    <PriorityBadge priority={game.playPriority} lang={lang} compact />
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3">
                    <span className="truncate text-xs font-medium text-muted tabular-nums-clean">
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
                          else onUpdateGame(game.id, { backlogStatus: next });
                        }}
                        className="h-[var(--erra-control-height-touch)] rounded-xl border border-control bg-surface px-2.5 text-xs font-medium text-ink lg:h-9"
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
          <h2 className="text-[length:var(--erra-typography-subheading-size)] font-semibold tracking-tight text-ink">{t.upNextMustPlay}</h2>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle tabular-nums-clean">
            {stats.upNext.length}
          </span>
        </div>

        {stats.upNext.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-hairline px-4 py-8 text-center text-sm text-muted">
            <p>{t.upNextEmpty}</p>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="mt-2 min-h-[var(--erra-control-height-touch)] rounded-full border border-control bg-elevated px-4 text-xs font-medium text-ink hover:bg-subtle lg:min-h-9"
            >
              {t.viewAllInLibrary}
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
                          className="block max-w-full truncate text-left text-sm font-semibold text-ink transition-colors hover:underline"
                        >
                          {game.name}
                        </button>
                      ) : (
                        <span className="block max-w-full truncate text-sm font-semibold text-ink">
                          {game.name}
                        </span>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {meta && <span className="truncate text-xs text-muted">{meta}</span>}
                        {visibleCategories.map((cat) => (
                          <span
                            key={cat}
                            className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-muted-subtle"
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

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="text-xs font-medium text-muted tabular-nums-clean">
                      {formatPrice(game.boughtPrice, currency, hidePrices)}
                    </span>
                    {onUpdateGame && (
                      <button
                        type="button"
                        onClick={() => onUpdateGame(game.id, { backlogStatus: 'Playing' })}
                        className="inline-flex min-h-[var(--erra-control-height-touch)] items-center gap-1.5 whitespace-nowrap rounded-full border border-control bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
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
                  className="inline-flex min-h-[var(--erra-control-height-touch)] max-w-full items-center gap-2 rounded-full border border-control bg-elevated py-1 pl-3.5 pr-1.5 text-sm font-medium text-ink transition-colors hover:bg-subtle lg:min-h-[36px]"
                >
                  <span className="truncate">{game.name}</span>
                  <RatingBadge rating={game.myRating} lang={lang} compact />
                </button>
              ) : (
                <span
                  key={game.id}
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-hairline bg-elevated py-1 pl-3.5 pr-1.5 text-sm font-medium text-ink"
                >
                  <span className="truncate">{game.name}</span>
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
