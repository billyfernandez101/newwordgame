import { describe, expect, it } from 'vitest';
import { rankAnswers } from '../src/core/ranking';
import { BANK, DATASETS } from '../src/data/index';

const prompt = (id: string) => BANK.prompts.find((p) => p.id === id)!;

describe('rankAnswers', () => {
  it('uses standard competition ranking for ties', () => {
    const ranked = rankAnswers(prompt('cap-high'), DATASETS.us_states);
    const br = ranked.find((r) => r.name === 'Baton Rouge')!;
    const bos = ranked.find((r) => r.name === 'Boston')!;
    expect(br.rank).toBe(bos.rank);
    expect(br.tied && bos.tied).toBe(true);
    const after = ranked[ranked.indexOf(bos) + 1];
    expect(after.rank).toBe(bos.rank + 2);
    expect(ranked[0].tied).toBe(false);
  });
  it('applies include and exclude filters', () => {
    expect(rankAnswers(prompt('cap-north-c'), DATASETS.us_states).map((r) => r.name)).not.toContain('Juneau');
    expect(rankAnswers(prompt('ne-cap-south'), DATASETS.us_states)).toHaveLength(9);
  });
  it('sorts date strings in the prompt direction', () => {
    expect(rankAnswers(prompt('join-late'), DATASETS.us_states)[0].name).toBe('Hawaii');
  });
});
