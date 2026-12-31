import { useId } from 'react';
import { Moon, Sun } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language } from '../types/game';

/** Native preference controls. Callers own persistence; demo changes stay local. */
export function PreferenceControls({ theme, language, onTheme, onLanguage }: {
  theme: 'light' | 'dark'; language: Language;
  onTheme: (value: 'light' | 'dark') => void; onLanguage: (value: Language) => void;
}) {
  const t = getStrings(language);
  const id = useId();
  const segment = (active: boolean) => `flex min-h-[var(--erra-control-height-touch)] items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium lg:min-h-[var(--erra-control-height-desktop)] ${active ? 'bg-active-pill text-active-ink' : 'text-muted-subtle hover:text-ink'}`;
  return <>
    <div>
      <h3 id={id + '-appearance'} className="mb-1.5 text-sm font-medium text-muted">{t.appearance}</h3>
      <div role="group" aria-labelledby={id + '-appearance'} className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1">
        <button type="button" aria-pressed={theme === 'light'} onClick={() => onTheme('light')} className={segment(theme === 'light')}><Sun className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /><span>{t.light}</span></button>
        <button type="button" aria-pressed={theme === 'dark'} onClick={() => onTheme('dark')} className={segment(theme === 'dark')}><Moon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /><span>{t.dark}</span></button>
      </div>
    </div>
    <div>
      <h3 id={id + '-language'} className="mb-1.5 text-sm font-medium text-muted">{t.language}</h3>
      <div role="group" aria-labelledby={id + '-language'} className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1">
        <button type="button" aria-pressed={language === 'en'} onClick={() => onLanguage('en')} className={segment(language === 'en')}>{t.english}</button>
        <button type="button" aria-pressed={language === 'id'} onClick={() => onLanguage('id')} className={segment(language === 'id')}>{t.indonesia}</button>
      </div>
    </div>
  </>;
}
