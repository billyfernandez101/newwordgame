import type { Dataset, Entity, Filter, Prompt, Value } from './types';

export function passesFilter(entity: Entity, filter: Filter): boolean {
  const tags = entity.tags;
  if (filter.includeTags?.length && !filter.includeTags.some((t) => tags.includes(t))) return false;
  if (filter.excludeTags?.length && filter.excludeTags.some((t) => tags.includes(t))) return false;
  return true;
}

export interface RankedAnswer {
  entity: Entity;
  name: string;
  value: Value;
  /** Standard competition rank: 1, 2, 2, 4. */
  rank: number;
  tied: boolean;
}

function compareValues(a: Value, b: Value): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  // ISO date strings compare correctly as strings.
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/** Every valid answer for a prompt (after its filter), best first. Ties are ordered by name. */
export function rankAnswers(prompt: Prompt, dataset: Dataset): RankedAnswer[] {
  const sign = prompt.direction === 'max' ? -1 : 1;
  const rows = dataset.entities
    .filter((e) => passesFilter(e, prompt.filter))
    .map((entity) => ({ entity, name: entity.names[prompt.answerField], value: entity.values[prompt.attribute] }))
    .sort((a, b) => sign * compareValues(a.value, b.value) || a.name.localeCompare(b.name));

  const ranked: RankedAnswer[] = [];
  rows.forEach((row, i) => {
    const prev = ranked[i - 1];
    const sameAsPrev = prev !== undefined && compareValues(prev.value, row.value) === 0;
    ranked.push({ ...row, rank: sameAsPrev ? prev.rank : i + 1, tied: false });
  });
  for (let i = 0; i < ranked.length; i++) {
    const r = ranked[i];
    r.tied = ranked[i - 1]?.rank === r.rank || ranked[i + 1]?.rank === r.rank;
  }
  return ranked;
}

/** The answers the reveal ladder always shows: every answer ranked `topRanks` or better. */
export function displayedTop(ranked: RankedAnswer[], topRanks: number): RankedAnswer[] {
  return ranked.filter((r) => r.rank <= topRanks);
}
