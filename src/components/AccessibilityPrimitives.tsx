import type { KeyboardEvent, ReactNode } from 'react';

export const MAIN_CONTENT_ID = 'gimerra-main-content';

/** Skip repeated header/navigation controls without changing the app URL. */
export function SkipToMain({ label }: { label: string }) {
  return <a href={`#${MAIN_CONTENT_ID}`} className="gimerra-skip-link" onClick={event => {
    event.preventDefault();
    document.getElementById(MAIN_CONTENT_ID)?.focus();
  }}>{label}</a>;
}

/** Ordinary disclosure content: native buttons/fields in document Tab order,
 * not an ARIA composite menu or a modal dialog. */
export function DisclosurePanel({ id, label, open, className, children }: {
  id: string; label: string; open: boolean; className: string; children: ReactNode;
}) {
  return <div id={id} role="region" aria-label={label} hidden={!open} className={className}>{open ? children : null}</div>;
}

const tabId = (prefix: string, value: string | number) => `${prefix}-tab-${value}`;
const panelId = (prefix: string, value: string | number) => `${prefix}-panel-${value}`;

/** Shared native-button APG tabs for the two multi-panel dialogs. Selection
 * follows arrow/Home/End focus; blocked tabs are skipped, never activated. */
export function SegmentedTabs<T extends string | number>({ prefix, label, value, items, onChange }: {
  prefix: string; label: string; value: T;
  items: readonly { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  const enabled = items.filter(item => !item.disabled);
  const tabStop = enabled.find(item => item.value === value)?.value ?? enabled[0]?.value;
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: T) {
    const i = enabled.findIndex(item => item.value === current);
    if (i < 0 || !enabled.length) return;
    let next: typeof enabled[number] | undefined;
    if (event.key === 'ArrowRight') next = enabled[(i + 1) % enabled.length];
    if (event.key === 'ArrowLeft') next = enabled[(i - 1 + enabled.length) % enabled.length];
    if (event.key === 'Home') next = enabled[0];
    if (event.key === 'End') next = enabled.at(-1);
    if (!next) return;
    event.preventDefault();
    onChange(next.value);
    document.getElementById(tabId(prefix, next.value))?.focus();
  }
  return <div role="tablist" aria-label={label} className="gimerra-segmented-tabs inline-flex flex-wrap rounded-full border border-hairline bg-subtle p-1">
    {items.map(item => <button key={item.value} type="button" id={tabId(prefix, item.value)} role="tab"
      aria-selected={item.value === value} aria-controls={panelId(prefix, item.value)}
      tabIndex={item.value === tabStop ? 0 : -1} disabled={item.disabled}
      onClick={() => onChange(item.value)} onKeyDown={event => onKeyDown(event, item.value)}
      className={`min-h-[var(--erra-control-height-touch)] rounded-full px-3.5 py-1.5 text-xs font-medium sm:text-sm lg:min-h-[34px] ${item.value === value ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'}`}>
      {item.label}
    </button>)}
  </div>;
}

export function SegmentedTabPanel({ prefix, value, active, children, className = '' }: {
  prefix: string; value: string | number; active: boolean; children?: ReactNode; className?: string;
}) {
  return <div id={panelId(prefix,value)} role="tabpanel" aria-labelledby={tabId(prefix,value)} tabIndex={active ? 0 : -1}
    hidden={!active} className={active ? className : undefined}>{active ? children : null}</div>;
}

export function focusSegmentedTab(prefix: string, value: string | number) {
  document.getElementById(tabId(prefix,value))?.focus();
}
