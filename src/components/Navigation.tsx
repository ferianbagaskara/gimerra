import { BarChart3, LayoutGrid, Library } from 'lucide-react';
import { getStrings } from '../lib/i18n';
import type { Language, NavTab } from '../types/game';

export function Navigation({
  activeTab,
  setActiveTab,
  lang,
  mobile = false,
}: {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  lang: Language;
  mobile?: boolean;
}) {
  const t = getStrings(lang);
  const tabs: { id: NavTab; label: string; icon: typeof LayoutGrid }[] = [
    { id: 'overview', label: t.overview, icon: LayoutGrid },
    { id: 'library', label: t.library, icon: Library },
    { id: 'insights', label: t.insights, icon: BarChart3 },
  ];

  return mobile ? (
    <nav
      aria-label={t.primaryNav}
      className="fixed bottom-[calc(var(--erra-navigation-bottom-offset)+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex w-fit max-w-[calc(100vw-2*var(--erra-layout-gutter-mobile))] -translate-x-1/2 items-center gap-[var(--erra-navigation-item-gap)] rounded-[var(--erra-control-pill-radius)] border-[length:var(--erra-navigation-dock-border)] border-hairline bg-elevated p-[var(--erra-navigation-dock-padding-mobile)] lg:hidden"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
            className={`flex min-h-[var(--erra-navigation-item-mobile)] min-w-[78px] flex-col items-center justify-center gap-0.5 rounded-full px-4 py-1.5 text-xs font-medium leading-tight transition-colors ${
              active ? 'bg-active-pill text-active-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className="whitespace-nowrap">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  ) : (
    <nav
      aria-label={t.primaryNav}
      className="hidden h-[var(--erra-navigation-dock-desktop)] items-center gap-[var(--erra-navigation-item-gap)] rounded-[var(--erra-control-pill-radius)] border-[length:var(--erra-navigation-dock-border)] border-hairline bg-elevated p-[var(--erra-navigation-dock-padding-desktop)] lg:flex lg:justify-self-center"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
            className={`h-[var(--erra-navigation-item-desktop)] whitespace-nowrap rounded-full px-5 text-sm font-medium transition-colors ${
              active ? 'bg-active-pill text-active-ink' : 'text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
