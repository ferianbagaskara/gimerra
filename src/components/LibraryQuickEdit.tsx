import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { formatNumberForPriceInput } from '../lib/currencyInput';
import { parseInlinePrice } from '../lib/inlinePrice';
import { formatPrice } from '../lib/defaults';
import { getStrings } from '../lib/i18n';
import type { CurrencyCode, Language } from '../types/game';

export const quickControl =
  'gimerra-library-input min-h-[var(--erra-control-height-touch)] w-full min-w-0 rounded-lg border border-control bg-elevated px-2 text-base text-ink disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-8 lg:text-xs';
export const libraryEditAction =
  'gimerra-library-action inline-flex min-h-[var(--erra-control-height-touch)] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-control bg-elevated px-2.5 text-xs font-medium text-ink transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-8';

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

export function InlinePrice({ name, value, currency, lang, disabled, onCommit, onDraftChange }: {
  name: string;
  value: number;
  currency: CurrencyCode;
  lang: Language;
  disabled: boolean;
  onCommit: (value: number, target: HTMLElement) => void;
  onDraftChange: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const original = useRef(value);
  const edited = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const t = getStrings(lang);

  const close = () => {
    setDraft(null);
    setError(false);
    onDraftChange(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const submit = (target: HTMLElement) => {
    if (disabled || draft === null) return;
    const parsed = parseInlinePrice(draft, original.current, currency, edited.current);
    if (parsed === null) {
      setError(true);
      return;
    }
    if (parsed !== value) onCommit(parsed, target.parentElement ?? target);
    close();
  };

  if (draft === null) {
    return (
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-label={`${t.colPrice}: ${name}`}
        className={`${libraryEditAction} gimerra-library-price tabular-nums-clean`}
        onClick={() => {
          original.current = value;
          edited.current = false;
          setDraft(formatNumberForPriceInput(value, currency));
          onDraftChange(true);
        }}
      >
        <span>{formatPrice(value, currency, false)}</span>
        <Pencil className="h-3 w-3 shrink-0" aria-hidden="true" />
      </button>
    );
  }

  return (
    <form
      className="w-full min-w-0 max-w-[320px] text-left"
      onSubmit={event => { event.preventDefault(); submit(event.currentTarget); }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <input
        autoFocus
        aria-label={`${t.colPrice}: ${name}`}
        aria-invalid={error}
        aria-describedby={id}
        inputMode="decimal"
        value={draft}
        disabled={disabled}
        className={`${quickControl} tabular-nums-clean`}
        onChange={event => { edited.current = true; setDraft(event.target.value); setError(false); }}
      />
      <p id={id} className={`mt-1 text-xs ${error ? 'text-ink' : 'text-muted'}`} role={error ? 'alert' : undefined}>
        {error
          ? (lang === 'id' ? 'Masukkan harga valid dengan maksimal 2 desimal.' : 'Enter a valid non-negative price with up to 2 decimals.')
          : `${currency} · ${t.priceHelp}`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="submit" disabled={disabled} className={libraryEditAction}>{t.save}</button>
        <button type="button" className={libraryEditAction} onClick={close}>{t.cancel}</button>
      </div>
    </form>
  );
}
