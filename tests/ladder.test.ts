import { describe, expect, it } from 'vitest';
import { buildLadder, displayDecimals, type LadderRow } from '../src/core/ladder';
import { rankAnswers } from '../src/core/ranking';
import { formatValue } from '../src/core/format';
import { BANK, DATASETS } from '../src/data/index';

const prompt = (id: string) => BANK.prompts.find((p) => p.id === id)!;
const ladderFor = (id: string, playerName: string | null) => {
  const p = prompt(id);
  const ranked = rankAnswers(p, DATASETS[p.dataset]);
  const key = playerName ? ranked.find((r) => r.name === playerName)!.entity.key : null;
  return { ranked, rows: buildLadder(ranked, key, { topRanks: 5, neighbors: 1 }) };
};
const names = (rows: LadderRow[]) => rows.map((r) => (r.kind === 'answer' ? r.answer.name : `…${r.count}`));
const shownCount = (rows: LadderRow[]) => rows.reduce((n, r) => n + (r.kind === 'gap' ? r.count : 1), 0);

describe('buildLadder', () => {
  it('compresses a 118-answer ladder: top 5, the player ± 1, gaps', () => {
    const { rows } = ladderFor('elem-heavy', 'Gold');
    expect(names(rows)).toEqual([
      'Oganesson', 'Tennessine', 'Livermorium', 'Moscovium', 'Flerovium',
      '…33', 'Mercury', 'Gold', 'Platinum', '…77',
    ]);
    expect(rows.length).toBeLessThanOrEqual(12); // fits on a phone
    expect(shownCount(rows)).toBe(118); // gaps account for every answer
  });

  it('always shows the player, even near the bottom, but never names last place otherwise', () => {
    const { rows } = ladderFor('elem-heavy', 'Helium');
    expect(names(rows).slice(-3)).toEqual(['Lithium', 'Helium', '…1']); // Hydrogen (last) stays hidden
    const last = ladderFor('elem-heavy', 'Hydrogen').rows;
    expect(names(last).slice(-2)).toEqual(['Helium', 'Hydrogen']); // the player's own answer is shown
  });

  it('hides the bottom so one prompt never spoils its opposite', () => {
    const { rows } = ladderFor('cap-north', 'Bismarck');
    expect(names(rows)).not.toContain('Honolulu'); // record of cap-south
    const lastRow = rows.at(-1)!;
    expect(lastRow).toMatchObject({ kind: 'gap', atBottom: true });
  });

  it('with no answer (time ran out), shows the top 5 and one gap', () => {
    const { rows } = ladderFor('cap-north-c', null);
    expect(names(rows)).toEqual(['Olympia', 'Bismarck', 'Helena', 'Saint Paul', 'Salem', '…43']);
  });

  it('includes every answer tied at the top-5 boundary and marks ties', () => {
    const { rows } = ladderFor('cap-high', 'Boston');
    const boston = rows.find((r) => r.kind === 'answer' && r.answer.name === 'Boston');
    const baton = rows.find((r) => r.kind === 'answer' && r.answer.name === 'Baton Rouge');
    expect(boston && boston.kind === 'answer' && boston.answer.tied && boston.isPlayer).toBe(true);
    expect(baton && baton.kind === 'answer' && baton.answer.tied).toBe(true);
  });

  it('shows a one-row gap as the row itself', () => {
    // Top 5 are positions 0–4; a player at position 7 shows 6–8; position 5 would be a 1-row gap.
    const { ranked } = ladderFor('cap-north-c', null);
    const { rows } = ladderFor('cap-north-c', ranked[7].name);
    expect(rows.slice(0, 9).every((r) => r.kind === 'answer')).toBe(true);
    expect(rows.filter((r) => r.kind === 'gap')).toHaveLength(1);
  });
});

describe('displayDecimals', () => {
  it('adds a decimal only where two different values would look the same', () => {
    const p = prompt('cap-north');
    const ranked = rankAnswers(p, DATASETS.us_states);
    const d = displayDecimals(p, ranked);
    const fmt = (name: string) => {
      const r = ranked.find((x) => x.name === name)!;
      return formatValue(r.entity, p.attribute, p.format, d.get(r.entity.key));
    };
    expect(fmt('Dover')).toBe('39.158° N');
    expect(fmt('Carson City')).toBe('39.164° N');
    expect(fmt('Olympia')).toBe('47.04° N');
  });

  it('does nothing for non-coordinate formats', () => {
    const p = prompt('cap-high');
    expect(displayDecimals(p, rankAnswers(p, DATASETS.us_states)).size).toBe(0);
  });
});
