import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Settings } from 'lucide-react';
import { createDemoData, type DemoPreferences } from '../lib/demo';
import { applyTheme, watchSystemTheme } from '../lib/theme';
import { getStrings } from '../lib/i18n';
import type { NavTab } from '../types/game';
import { BrandLogo } from './BrandLogo';
import { DisclosurePanel, MAIN_CONTENT_ID, SkipToMain } from './AccessibilityPrimitives';
import { PreferenceControls } from './PreferenceControls';
import { Navigation } from './Navigation';
import { useLibraryBrowsing, type LibraryDestination } from '../hooks/useLibraryBrowsing';
import { OverviewView } from './views/OverviewView';
import { LibraryView } from './views/LibraryView';
import { InsightsView } from './views/InsightsView';

const utility =
  'flex h-[var(--erra-control-height-touch)] w-[var(--erra-control-height-touch)] items-center justify-center rounded-full border border-control bg-elevated text-muted hover:text-ink lg:h-[var(--erra-control-height-desktop)] lg:w-[var(--erra-control-height-desktop)]';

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
  const [themeExplicit, setThemeExplicit] = useState(preferences.themeExplicit);
  const [lang, setLang] = useState(preferences.language);
  const [hidePrices, setHidePrices] = useState(preferences.hidePrices);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const libraryBrowsing = useLibraryBrowsing('demo');
  const jumpToLibrary = useRef(false);
  const openLibrary = (destination?: LibraryDestination) => {
    libraryBrowsing.open(destination);
    jumpToLibrary.current = true;
    setActiveTab('library');
  };
  useLayoutEffect(() => {
    if (activeTab === 'library' && jumpToLibrary.current) {
      jumpToLibrary.current = false;
      document.getElementById(MAIN_CONTENT_ID)?.focus();
    }
  }, [activeTab]);
  const [exitError, setExitError] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const contains = (target: EventTarget | null) => target instanceof Node && settingsRef.current?.contains(target);
    const outside = (event: Event) => { if (!contains(event.target)) setSettingsOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !contains(event.target)) return;
      event.preventDefault(); setSettingsOpen(false); settingsButtonRef.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', escape); };
  }, [settingsOpen]);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const t = getStrings(lang);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const dark = root.classList.contains('dark');
    const previousTheme = root.getAttribute('data-theme');
    const previousLang = root.lang;
    return () => {
      root.classList.toggle('dark', dark);
      root.lang = previousLang;
      if (previousTheme === null) root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', previousTheme);
    };
  }, []);
  useLayoutEffect(() => applyTheme(theme), [theme]);
  useLayoutEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    if (!themeExplicit) return watchSystemTheme(setTheme);
  }, [themeExplicit]);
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
      <SkipToMain label={t.skipToMain} />
      <header className="mx-auto flex h-[var(--erra-layout-header-mobile)] w-full max-w-[var(--erra-layout-max-width)] items-center justify-between gap-2 px-[var(--erra-layout-gutter-mobile)] lg:px-[var(--erra-layout-gutter-desktop)] lg:grid lg:h-[var(--erra-layout-header-desktop)] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-[var(--erra-navigation-outer-gap)]">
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
          <div ref={settingsRef} className="relative">
            <button ref={settingsButtonRef} type="button" className={utility} aria-label={t.settings}
              aria-expanded={settingsOpen} aria-controls="gimerra-demo-settings" onClick={() => setSettingsOpen(!settingsOpen)}>
              <Settings size={16} strokeWidth={1.75} aria-hidden />
            </button>
            <DisclosurePanel id="gimerra-demo-settings" label={t.settings} open={settingsOpen}
              className="fixed left-4 right-4 top-[72px] z-40 rounded-2xl border border-hairline bg-elevated p-4 sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-72">
              <div className="space-y-4">
                <PreferenceControls theme={theme} language={lang} onTheme={value => { setThemeExplicit(true); setTheme(value); }} onLanguage={setLang} />
              </div>
            </DisclosurePanel>
          </div>
        </div>
      </header>
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="mx-auto w-full max-w-[var(--erra-layout-max-width)] px-[var(--erra-layout-gutter-mobile)] pb-[calc(7rem+env(safe-area-inset-bottom,0px))] pt-[var(--erra-layout-page-top)] lg:px-[var(--erra-layout-gutter-desktop)] lg:pb-16">
        <section className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-hairline bg-surface p-4 md:rounded-3xl">
          <div className="min-w-0 flex-1">
            <h2 ref={titleRef} tabIndex={-1} className="text-sm font-semibold text-ink">
              {t.demoTitle}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">{t.demoDescription}</p>
            {exitError && (
              <p role="alert" className="mt-2 text-sm text-ink">
                {t.demoExitError}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!onExit()) setExitError(true);
            }}
            className="min-h-[var(--erra-control-height-touch)] shrink-0 rounded-full border border-control bg-elevated px-4 text-sm font-medium text-ink hover:bg-subtle lg:min-h-[var(--erra-control-height-desktop)]"
          >
            {t.exitDemo}
          </button>
        </section>
        {activeTab === 'overview' && (
          <OverviewView {...viewProps} onOpenLibrary={openLibrary} />
        )}
        {activeTab === 'library' && <LibraryView {...viewProps} vocabularies={data.vocabularies} browsing={libraryBrowsing.browsing} onBrowsingChange={libraryBrowsing.change} />}
        {activeTab === 'insights' && <InsightsView {...viewProps} />}
      </main>
      <Navigation activeTab={activeTab} setActiveTab={setActiveTab} lang={lang} mobile />
    </div>
  );
}
