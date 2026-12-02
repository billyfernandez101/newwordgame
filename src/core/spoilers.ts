import type { Dataset, Prompt } from './types';
import { displayedTop, rankAnswers } from './ranking';
import { normalize } from './normalize';

export interface SpoilerPair {
  /** `spoiler`'s reveal ladder shows `spoiled`'s record, so `spoiled` must be scheduled first. */
  spoiler: string;
  spoiled: string;
}

export function findSpoilers(
  prompts: Prompt[],
  datasets: Record<string, Dataset>,
  topRanks: number,
): SpoilerPair[] {
  const tops = new Map<string, Set<string>>();
  for (const p of prompts) {
    const ds = datasets[p.dataset];
    if (!ds) continue;
    tops.set(p.id, new Set(displayedTop(rankAnswers(p, ds), topRanks).map((r) => normalize(r.name))));
  }
  const pairs: SpoilerPair[] = [];
  for (const a of prompts) {
    for (const b of prompts) {
      if (a.id === b.id) continue;
      if (a.dataset !== b.dataset || a.attribute !== b.attribute || a.direction !== b.direction) continue;
      if (a.answerField !== b.answerField) continue;
      if (tops.get(a.id)?.has(normalize(b.expectedRecord))) pairs.push({ spoiler: a.id, spoiled: b.id });
    }
  }
  return pairs;
}

export function mutualSpoilers(pairs: SpoilerPair[]): [string, string][] {
  const key = (a: string, b: string) => `${a}\u0000${b}`;
  const set = new Set(pairs.map((p) => key(p.spoiler, p.spoiled)));
  const out: [string, string][] = [];
  for (const p of pairs) {
    if (p.spoiler < p.spoiled && set.has(key(p.spoiled, p.spoiler))) out.push([p.spoiler, p.spoiled]);
  }
  return out;
}
