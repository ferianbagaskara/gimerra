import { Plus } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language } from '../types/game';

/** Shared first-file presentation, used by Overview and Library. The real Add
 * action remains optional (no editable fallback for disconnected/demo data). */
export function EmptyLibraryState({ lang, onAdd, showCompletionHelp = false }: { lang: Language; onAdd?: () => void; showCompletionHelp?: boolean }) {
  const t = getStrings(lang);
  return <section className="rounded-2xl border border-hairline bg-surface px-6 py-16 text-center md:rounded-3xl">
    <h2 className="text-base font-semibold text-ink">{t.noGamesYet}</h2>
    <p className="mt-2 text-sm text-muted">{t.libraryEmptyHelp}</p>
    {showCompletionHelp && <p className="mt-1 text-xs text-muted">{t.completionUnavailable}</p>}
    {onAdd && <div className="mt-5 flex justify-center"><button type="button" onClick={onAdd}
      className="inline-flex min-h-[var(--erra-control-height-touch)] items-center justify-center gap-1.5 rounded-full bg-coral px-4 text-sm font-semibold text-ink-fixed transition-colors hover:bg-coral-hover lg:min-h-[var(--erra-control-height-desktop)]">
      <Plus className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />{t.addFirstGame}</button></div>}
  </section>;
}
