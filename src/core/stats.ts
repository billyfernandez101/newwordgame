/** Streaks and stats, computed from completed games. All date math is on YYYY-MM-DD strings. */
import { TIERS, type Tier } from '../config';
import { addDays, type DateStr } from './dates';
import type { CompletedGame } from './game';

/**
 * Consecutive completed dates ending today or yesterday. If today isn't played yet,
 * yesterday's streak still shows; a full missed day resets it.
 */
export function currentStreak(completedDates: Iterable<DateStr>, today: DateStr): number {
  const done = new Set(completedDates);
  let d = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function bestStreak(completedDates: Iterable<DateStr>): number {
  const sorted = [...new Set(completedDates)].sort();
  let best = 0;
  let run = 0;
  let prev: DateStr | null = null;
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export interface Stats {
  played: number;
  currentStreak: number;
  bestStreak: number;
  averageScore: number | null;
  bestScore: number | null;
  /** How many prompts landed in each tier, across all completed games. */
  tierCounts: Record<Tier['id'], number>;
}

export function computeStats(completed: Record<DateStr, CompletedGame>, today: DateStr): Stats {
  const games = Object.values(completed);
  const dates = Object.keys(completed);
  const tierCounts = Object.fromEntries(Object.values(TIERS).map((t) => [t.id, 0])) as Record<Tier['id'], number>;
  for (const g of games) for (const r of g.results) tierCounts[r.tierId]++;
  const totals = games.map((g) => g.total);
  return {
    played: games.length,
    currentStreak: currentStreak(dates, today),
    bestStreak: bestStreak(dates),
    averageScore: totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : null,
    bestScore: totals.length ? Math.max(...totals) : null,
    tierCounts,
  };
}
