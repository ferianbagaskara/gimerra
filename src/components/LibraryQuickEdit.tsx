import { useId, type ChangeEvent, type ReactNode } from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { formatPrice } from '../lib/defaults';
import { getStrings } from '../lib/i18n';
import { LIBRARY_DESKTOP_MEDIA_QUERY } from '../lib/responsive';
import type { CurrencyCode, Language } from '../types/game';

export const quickControl =
  'gimerra-library-input min-h-[var(--erra-control-height-touch)] w-full min-w-0 rounded-xl border border-control bg-elevated px-2 text-base text-ink disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-8 lg:text-xs';
export const libraryEditAction =
  'gimerra-library-action inline-flex min-h-[var(--erra-control-height-touch)] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-control bg-elevated px-2.5 text-xs font-medium text-ink transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-8';

/** Native select owns interaction, value and keyboard semantics. The visible label can wrap
 * instead of clipping on constrained columns or unusually long imported store names. */
export function LibrarySelect({ label, value, display, disabled, onChange, children }: {
  label: string;
  value: string;
  display: string;
  disabled: boolean;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
}) {
  return (
    <div className="gimerra-library-select" data-disabled={disabled || undefined}>
      <span aria-hidden="true" className="gimerra-library-value">{display || '—'}</span>
      <ChevronDown aria-hidden="true" className="gimerra-library-chevron" strokeWidth={1.75} />
      <select aria-label={label} value={value} disabled={disabled} onChange={onChange}>
        {children}
      </select>
    </div>
  );
}

export function LibraryEditAction({ name, disabled, onClick }: {
  name: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-label={`Edit ${name}`} disabled={disabled} onClick={onClick} className={libraryEditAction}>
      <Pencil className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      <span>Edit</span>
    </button>
  );
}

export type PriceFinish = 'enter' | 'blur' | 'escape' | 'privacy';
export interface VisiblePriceDraft {
  text: string;
  error: 'invalid' | 'blocked' | null;
}

export function InlinePrice({ name, gameId, value, currency, lang, disabled, draft, desktop, onBegin, onChange, onFinish }: {
  name: string;
  gameId: string;
  value: number;
  currency: CurrencyCode;
  lang: Language;
  disabled: boolean;
  draft: VisiblePriceDraft | null;
  desktop: boolean;
  onBegin: () => void;
  onChange: (text: string) => void;
  onFinish: (reason: PriceFinish, shell: HTMLElement | null) => void;
}) {
  const id = useId();
  const t = getStrings(lang);
  const errorText = draft?.error === 'invalid'
    ? (lang === 'id' ? 'Masukkan harga valid dengan maksimal 2 desimal.' : 'Enter a valid non-negative price with up to 2 decimals.')
    : (lang === 'id' ? 'Harga belum dapat disimpan. Sambungkan kembali file, atau tekan Escape untuk membatalkan.' : 'Cannot save this price yet. Reconnect the file, or press Escape to cancel.');
  const hint = lang === 'id' ? 'Enter atau pindah fokus untuk menyimpan. Escape untuk membatalkan.' : 'Enter or move focus to save. Escape cancels.';

  return (
    <div className="gimerra-price-shell" data-game-id={gameId} data-price-editing={draft ? 'true' : undefined}>
      {draft === null ? (
        <button
          type="button"
          disabled={disabled}
          aria-label={`${t.colPrice}: ${name} — ${formatPrice(value, currency, false)}`}
          data-gimerra-control-key="price"
          className={`${libraryEditAction} gimerra-library-price tabular-nums-clean`}
          onClick={onBegin}
        >
          <span>{formatPrice(value, currency, false)}</span>
        </button>
      ) : (
        <form className="w-full min-w-0 max-w-[320px] text-left" onSubmit={event => {
          event.preventDefault();
          onFinish('enter', event.currentTarget.parentElement);
        }}>
          <input
            autoFocus
            aria-label={`${t.colPrice}: ${name}`}
            data-gimerra-control-key="price"
            aria-invalid={Boolean(draft.error)}
            aria-describedby={draft.error ? `${id}-hint ${id}-error` : `${id}-hint`}
            inputMode="decimal"
            value={draft.text}
            disabled={disabled}
            className={`${quickControl} tabular-nums-clean`}
            onChange={event => onChange(event.target.value)}
            onBlur={event => {
              // Responsive reflow moves this single draft to the other surface, not disk.
              if (window.matchMedia(LIBRARY_DESKTOP_MEDIA_QUERY).matches !== desktop) return;
              const privacy = event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-gimerra-cancel-price]');
              onFinish(privacy ? 'privacy' : 'blur', event.currentTarget.closest<HTMLElement>('.gimerra-price-shell'));
            }}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onFinish('escape', event.currentTarget.closest<HTMLElement>('.gimerra-price-shell'));
              }
            }}
          />
          <span id={`${id}-hint`} className="sr-only">{hint}</span>
          {draft.error && <p id={`${id}-error`} className="mt-1 text-xs text-ink [overflow-wrap:anywhere]" role="alert">{errorText}</p>}
        </form>
      )}
    </div>
  );
}
