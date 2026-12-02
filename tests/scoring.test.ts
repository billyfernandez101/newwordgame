import { describe, expect, it } from 'vitest';
import { scoreEntity, tierFor } from '../src/core/scoring';
import { rankAnswers } from '../src/core/ranking';
import { BANK, DATASETS } from '../src/data/index';
import { MAX_SCORE } from '../src/config';

const label = (r: number, n: number) => tierFor(r, n).label;

describe('tierFor', () => {
  it('rank 1 is always Record', () => {
    expect(tierFor(1, 50)).toMatchObject({ label: 'Record', points: 100 });
    expect(label(1, 1)).toBe('Record');
  });

  it('applies the p cutoffs on a large set (N = 101, so p = (r − 1) / 100)', () => {
    expect(label(4, 101)).toBe('Podium'); // p = 0.03
    expect(label(6, 101)).toBe('Podium'); // p = 0.05 exactly
    expect(label(7, 101)).toBe('Top tier'); // p = 0.06
    expect(label(21, 101)).toBe('Top tier'); // p = 0.20 exactly
    expect(label(22, 101)).toBe('Upper half');
    expect(label(51, 101)).toBe('Upper half'); // p = 0.50 exactly
    expect(label(52, 101)).toBe('On the board');
    expect(label(101, 101)).toBe('On the board');
  });

  it('the r ≤ 3 floor rescues small sets (Northeast, N = 9)', () => {
    expect(label(2, 9)).toBe('Podium'); // p = 0.125 would be Top tier without the floor
    expect(label(3, 9)).toBe('Podium'); // p = 0.25 would be Upper half
    expect(label(4, 9)).toBe('Upper half'); // p = 0.375
    expect(label(6, 9)).toBe('On the board'); // p = 0.625
  });

  it('the 118-element ladder: the podium cutoff falls between 6th and 7th', () => {
    expect(label(6, 118)).toBe('Podium'); // p = 5/117 ≈ 0.043
    expect(label(7, 118)).toBe('Top tier'); // p = 6/117 ≈ 0.051
  });

  it('points match the tier', () => {
    expect([1, 2, 20, 50, 100].map((r) => tierFor(r, 118).points)).toEqual([100, 80, 50, 25, 10]);
    expect(MAX_SCORE).toBe(500);
  });
});

describe('scoreEntity with real ladders', () => {
  const prompt = (id: string) => BANK.prompts.find((p) => p.id === id)!;
  const score = (id: string, name: string) => {
    const p = prompt(id);
    const ranked = rankAnswers(p, DATASETS[p.dataset]);
    const entity = ranked.find((r) => r.name === name)!.entity;
    return scoreEntity(ranked, entity);
  };

  it('record and podium', () => {
    expect(score('cap-north-c', 'Olympia')).toMatchObject({ rank: 1, n: 48, points: 100 });
    expect(score('cap-north-c', 'Bismarck')).toMatchObject({ rank: 2, n: 48, points: 80 });
  });

  it('tied answers share the best rank and the same score', () => {
    const a = score('cap-high', 'Baton Rouge');
    const b = score('cap-high', 'Boston');
    expect(a.rank).toBe(b.rank);
    expect(a.tied && b.tied).toBe(true);
    expect(a.points).toBe(b.points);
    const nd = score('join-late', 'North Dakota');
    const sd = score('join-late', 'South Dakota');
    expect(nd).toEqual(sd);
  });

  it('a tie that straddles a cutoff uses the shared (better) rank', () => {
    // Hartford and Dover tie at 30 ft; both get the better rank, so both get the same tier.
    const h = score('cap-high', 'Hartford');
    const d = score('cap-high', 'Dover');
    expect(h.rank).toBe(d.rank);
    expect(h.tier).toBe(d.tier);
  });

  it('small set: 2nd of 9 Northeast capitals is Podium', () => {
    expect(score('ne-cap-south', 'Harrisburg')).toMatchObject({ rank: 2, n: 9, points: 80 });
  });
});
