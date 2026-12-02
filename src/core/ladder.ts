/**
 * Which rows the reveal ladder shows. Pure, so it's testable.
 *
 * Always: every answer ranked in the top `topRanks` (ties included), the player's answer, and one
 * neighbor on each side of it. Everything else collapses into "N more" gaps.
 * Never named: the bottom of the ladder (unless it's the player's own answer). The last place on
 * "farthest north" is the record for "farthest south", so naming it would spoil another prompt.
 */
import type { Format, Prompt } from './types';
import type { RankedAnswer } from './ranking';
import { formatValue } from './format';

export type LadderRow =
  | { kind: 'answer'; answer: RankedAnswer; position: number; isPlayer: boolean }
  | { kind: 'gap'; count: number; atBottom: boolean };

export interface LadderOptions {
  topRanks: number;
  neighbors: number;
}

export function buildLadder(ranked: RankedAnswer[], playerKey: string | null, opts: LadderOptions): LadderRow[] {
  const n = ranked.length;
  if (n === 0) return [];
  const lastValue = ranked[n - 1].value;
  const playerPos = playerKey === null ? -1 : ranked.findIndex((r) => r.entity.key === playerKey);
  const hidden = (i: number) => ranked[i].value === lastValue && i !== playerPos;

  const show = new Set<number>();
  ranked.forEach((r, i) => {
    if (r.rank <= opts.topRanks) show.add(i);
  });
  if (playerPos >= 0) {
    for (let i = playerPos - opts.neighbors; i <= playerPos + opts.neighbors; i++) {
      if (i >= 0 && i < n) show.add(i);
    }
  }
  for (const i of [...show]) if (hidden(i)) show.delete(i);
  // A one-row gap between shown rows takes the same space as the row itself: show the row.
  for (let i = 1; i < n - 1; i++) {
    if (!show.has(i) && show.has(i - 1) && show.has(i + 1) && !hidden(i)) show.add(i);
  }

  const rows: LadderRow[] = [];
  let gap = 0;
  for (let i = 0; i < n; i++) {
    if (show.has(i)) {
      if (gap) rows.push({ kind: 'gap', count: gap, atBottom: false });
      gap = 0;
      rows.push({ kind: 'answer', answer: ranked[i], position: i, isPlayer: i === playerPos });
    } else {
      gap++;
    }
  }
  if (gap) rows.push({ kind: 'gap', count: gap, atBottom: true });
  return rows;
}

/**
 * Decimal places per answer for lat/lon. Normally 2; more only where two different values
 * would otherwise display identically (Dover 39.1581 vs Carson City 39.1644 → 39.158 / 39.164).
 */
export function displayDecimals(prompt: Prompt, ranked: RankedAnswer[], maxDecimals = 4): Map<string, number> {
  const out = new Map<string, number>();
  const fmt: Format = prompt.format;
  if (fmt.type !== 'lat' && fmt.type !== 'lon') return out;
  const text = (i: number, d: number) => formatValue(ranked[i].entity, prompt.attribute, fmt, d);
  const clashes = (i: number, j: number, d: number) =>
    j >= 0 && j < ranked.length && ranked[i].value !== ranked[j].value && text(i, d) === text(j, d);
  ranked.forEach((r, i) => {
    let d = 2;
    while (d < maxDecimals && (clashes(i, i - 1, d) || clashes(i, i + 1, d))) d++;
    out.set(r.entity.key, d);
  });
  return out;
}
