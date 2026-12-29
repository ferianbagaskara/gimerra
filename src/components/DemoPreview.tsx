import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { createDemoData, type DemoPreferences } from '../lib/demo';
import { getStrings } from '../lib/i18n';
import type { NavTab } from '../types/game';
import { BrandLogo } from './BrandLogo';
import { Navigation } from './Navigation';
import { OverviewView } from './views/OverviewView';
import { LibraryView } from './views/LibraryView';
import { InsightsView } from './views/InsightsView';

const utility =
  'flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-elevated text-muted hover:text-ink lg:h-10 lg:w-10';

export function DemoPreview({
  preferences,
  onExit,
}: {
  preferences: DemoPreferences;
  onExit: () => boolean;
}) {
  // No reference to the live hook, persistence, financial/private data or mutations.
  const [data] = useState(createDemoData);
  const [theme, setTheme] = useState(preferences.theme);
  const [lang, setLang] = useState(preferences.language);
  const [hidePrices, setHidePrices] = useState(preferences.hidePrices);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [exitError, setExitError] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const t = getStrings(lang);
  useEffect(() => {
    const dark = document.documentElement.classList.contains('dark');
    return () => {
      document.documentElement.classList.toggle('dark', dark);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  useEffect(() => {
    titleRef.current?.focus();
    const preventSave = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's')
        event.preventDefault();
    };
    window.addEventListener('keydown', preventSave);
    return () => window.removeEventListener('keydown', preventSave);
  }, []);
  const viewProps = { games: data.games, currency: data.settings.currency, hidePrices, lang };
  return (
    <div className="min-h-screen bg-canvas text-ink" data-demo-preview>
      <header className="mx-auto flex h-[76px] w-full max-w-[1200px] items-center justify-between gap-2 px-4 md:px-6 lg:grid lg:h-[82px] lg:grid-cols-[1fr_auto_1fr]">
        <BrandLogo />
        <Navigation activeTab={activeTab} setActiveTab={setActiveTab} lang={lang} />
        <div className="flex items-center gap-1 lg:justify-self-end">
          <button
            type="button"
            className={utility}
            aria-label={hidePrices ? t.showPrices : t.hidePrices}
            aria-pressed={hidePrices}
            onClick={() => setHidePrices(!hidePrices)}
          >
            {hidePrices ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button
            type="button"
            className={utility}
            aria-label={theme === 'dark' ? t.light : t.dark}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            className={utility}
            aria-label={lang === 'en' ? t.indonesia : t.english}
            onClick={() => setLang(lang === 'en' ? 'id' : 'en')}
          >
            <span className="text-xs font-semibold">{lang === 'en' ? 'ID' : 'EN'}</span>
          </button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1200px] px-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-2 md:px-6 lg:pb-16">
        <section className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-hairline bg-surface p-4 md:rounded-3xl">
          <div className="min-w-0 flex-1">
            <h2 ref={titleRef} tabIndex={-1} className="text-sm font-semibold text-ink">
              {t.demoTitle}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">{t.demoDescription}</p>
            {exitError && (
              <p role="alert" className="mt-2 text-xs text-ink">
                {t.demoExitError}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!onExit()) setExitError(true);
            }}
            className="min-h-[44px] shrink-0 rounded-full border border-hairline bg-elevated px-4 text-sm font-medium text-ink hover:bg-subtle lg:min-h-10"
          >
            {t.exitDemo}
          </button>
        </section>
        {activeTab === 'overview' && (
          <OverviewView {...viewProps} onOpenLibrary={() => setActiveTab('library')} />
        )}
        {activeTab === 'library' && <LibraryView {...viewProps} vocabularies={data.vocabularies} />}
        {activeTab === 'insights' && <InsightsView {...viewProps} />}
      </main>
      <Navigation activeTab={activeTab} setActiveTab={setActiveTab} lang={lang} mobile />
    </div>
  );
}
