import { describe, expect, it } from 'vitest';
import { applyMeaningfulGamePatch, normalizeSoftwareEntry } from './defaults';
import type { GameEntry } from '../types/game';

const game: GameEntry = {
  id: 'gm_exact', name: 'Imported game', backlogStatus: 'Playing', myRating: 'S — Best',
  boughtPrice: 12.34567, playPriority: 'P1 — Must Play', gameplayExperience: ' Epic Adventure ',
  category: [' Narrative ', 'RPG'], gameStore: ' Steam ', addedAt: '2026-01-01', updatedAt: '2026-01-02',
};
const today = '2026-12-29';

describe('meaningful game changes', () => {
  it('returns the original object for an unchanged complete form or unchanged field', () => {
    expect(applyMeaningfulGamePatch(game, { ...game, category: [...game.category], updatedAt: today }, today)).toBe(game);
    expect(applyMeaningfulGamePatch(game, { backlogStatus: game.backlogStatus }, today)).toBe(game);
    expect(applyMeaningfulGamePatch(game, {}, today)).toBe(game);
  });
  it('changes only the intended field and timestamp, preserving exact other data', () => {
    expect(applyMeaningfulGamePatch(game, { backlogStatus: 'Completed' }, today)).toEqual({ ...game, backlogStatus: 'Completed', updatedAt: today });
  });
  it('normalizes explicit Software conversion before comparison, never restamps unchanged Software', () => {
    const software = normalizeSoftwareEntry({ ...game, backlogStatus: 'N/A — Software' });
    expect(applyMeaningfulGamePatch(game, { backlogStatus: 'N/A — Software' }, today)).toEqual({ ...software, updatedAt: today });
    expect(applyMeaningfulGamePatch(software, { ...software, category: [] }, today)).toBe(software);
  });
});
