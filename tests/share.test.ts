import { describe, expect, it } from 'vitest';
import { shareText } from '../src/core/share';
import type { CompletedGame } from '../src/core/game';

const result = (tierId: CompletedGame['results'][number]['tierId'], points: number) => ({
  promptId: 'x', entityKey: null, answer: null, rank: 1, n: 10, tied: false, resolvedAt: 0, timedOut: false, tierId, points,
});

describe('shareText', () => {
  it('matches the spec format (with the arithmetic corrected: these tiers total 340)', () => {
    const game: CompletedGame = {
      date: '2026-12-04', max: 500, completedAt: 0, total: 340,
      results: [result('record', 100), result('podium', 80), result('top', 50), result('board', 10), result('record', 100)],
    };
    expect(shareText(game)).toBe('Uttermost Dec 4, 2026: 340/500\n🥇🥈🟨⬜🥇');
  });

  it('uses 🟦 for Upper half and ❌ for no answer', () => {
    const game: CompletedGame = {
      date: '2026-12-01', max: 500, completedAt: 0, total: 25,
      results: [result('upper', 25), result('none', 0), result('none', 0), result('none', 0), result('none', 0)],
    };
    expect(shareText(game)).toBe('Uttermost Dec 1, 2026: 25/500\n🟦❌❌❌❌');
  });
});
