import { useState } from 'react';
import type { BacklogStatus } from '../types/game';

export type SortOption = 'updated' | 'name' | 'price-desc' | 'price-asc' | 'priority' | 'rating';
export const ALL_VALUE = '__ALL__';

const initialBrowsing = {
  searchQuery: '',
  statusFilter: ALL_VALUE,
  priorityFilter: ALL_VALUE,
  ratingFilter: ALL_VALUE,
  experienceFilter: ALL_VALUE,
  categoryFilter: ALL_VALUE,
  storeFilter: ALL_VALUE,
  unanalyzedOnly: false,
  sortBy: 'updated' as SortOption,
  moreFilters: false,
};
export type LibraryBrowsing = typeof initialBrowsing;
export type LibraryDestination = { statusFilter?: BacklogStatus; unanalyzedOnly?: boolean };

export function useLibraryBrowsing(sessionKey: string | null) {
  const [session, setSession] = useState({ key: sessionKey, browsing: initialBrowsing });
  // Browsing context is ephemeral, scoped to the opened file/session. Never
  // persist personal search terms, and never carry filters into a switched file.
  if (session.key !== sessionKey) {
    setSession({ key: sessionKey, browsing: initialBrowsing });
  }
  const browsing = session.key === sessionKey ? session.browsing : initialBrowsing;
  const change = (patch: Partial<LibraryBrowsing>) => {
    setSession(current => ({
      key: sessionKey,
      browsing: { ...(current.key === sessionKey ? current.browsing : initialBrowsing), ...patch },
    }));
  };
  const open = (destination: LibraryDestination = {}) => {
    setSession({ key: sessionKey, browsing: { ...initialBrowsing, ...destination } });
  };
  return { browsing, change, open };
}
