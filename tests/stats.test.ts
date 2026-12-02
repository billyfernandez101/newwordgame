import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bestStreak, computeStats, currentStreak } from '../src/core/stats';
import { addDays, daysBetween, localDateStr } from '../src/core/dates';

describe('currentStreak', () => {
  it('counts consecutive dates ending today', () => {
    expect(currentStreak(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-03')).toBe(3);
  });
  it('still shows yesterday’s streak when today isn’t played yet (no 0 every morning)', () => {
    expect(currentStreak(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-04')).toBe(3);
  });
  it('resets after a full missed day', () => {
    expect(currentStreak(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-05')).toBe(0);
    expect(currentStreak(['2026-12-01', '2026-12-03'], '2026-12-03')).toBe(1);
  });
  it('crosses month and year boundaries', () => {
    expect(currentStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3);
    expect(currentStreak(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01')).toBe(3);
  });
});

describe('streaks across daylight-saving changes', () => {
  // US DST 2026: starts Sun Mar 8 (23-hour day), ends Sun Nov 1 (25-hour day).
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });
  afterAll(() => {
    process.env.TZ = originalTz;
  });

  it('local date strings are right on both sides of the spring-forward night', () => {
    const sat = new Date(2026, 2, 7, 23, 30); // Sat Mar 7, 11:30 pm local
    const sun = new Date(2026, 2, 8, 23, 30); // Sun Mar 8, 11:30 pm local, only 23 h later
    expect(sun.getTime() - sat.getTime()).toBe(23 * 3600_000);
    expect(localDateStr(sat)).toBe('2026-03-07');
    expect(localDateStr(sun)).toBe('2026-03-08');
    // Naive timestamp math gets this wrong: 23 h floors to 0 days.
    expect(Math.floor((sun.getTime() - sat.getTime()) / 86_400_000)).toBe(0);
    expect(daysBetween(localDateStr(sat), localDateStr(sun))).toBe(1);
  });

  it('a streak spanning spring-forward is unbroken', () => {
    const days = [new Date(2026, 2, 7, 0, 15), new Date(2026, 2, 8, 23, 50), new Date(2026, 2, 9, 0, 10)];
    const dates = days.map((d) => localDateStr(d));
    expect(dates).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
    expect(currentStreak(dates, '2026-03-09')).toBe(3);
    expect(currentStreak(dates, localDateStr(new Date(2026, 2, 10, 7)))).toBe(3); // next morning
  });

  it('a streak spanning fall-back is unbroken and not double-counted', () => {
    const sat = new Date(2026, 9, 31, 23, 0);
    const sun = new Date(2026, 10, 1, 23, 0); // 25 h later
    expect(sun.getTime() - sat.getTime()).toBe(25 * 3600_000);
    const dates = ['2026-10-30', localDateStr(sat), localDateStr(sun)];
    expect(dates).toEqual(['2026-10-30', '2026-10-31', '2026-11-01']);
    expect(currentStreak(dates, '2026-11-02')).toBe(3);
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
  });
});

describe('bestStreak and computeStats', () => {
  it('finds the longest run', () => {
    expect(bestStreak(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06'])).toBe(3);
    expect(bestStreak([])).toBe(0);
  });

  it('computes played, average, best and tier counts', () => {
    const game = (date: string, points: number[]) => ({
      date, total: points.reduce((a, b) => a + b, 0), max: 500, completedAt: 0,
      results: points.map((p) => ({
        promptId: 'x', entityKey: null, answer: null, rank: 1, n: 10, tied: false, resolvedAt: 0, timedOut: false,
        points: p, tierId: ({ 100: 'record', 80: 'podium', 50: 'top', 25: 'upper', 10: 'board', 0: 'none' } as const)[p as 100]!,
      })),
    });
    const s = computeStats(
      { '2026-12-01': game('2026-12-01', [100, 80, 50, 10, 100]), '2026-12-02': game('2026-12-02', [0, 25, 25, 10, 10]) },
      '2026-12-03',
    );
    expect(s).toMatchObject({ played: 2, currentStreak: 2, bestStreak: 2, averageScore: 205, bestScore: 340 });
    expect(s.tierCounts).toEqual({ record: 2, podium: 1, top: 1, upper: 2, board: 3, none: 1 });
  });
});
