/** Read-only views over the static data, cached per prompt. */
import { BANK, DATASETS } from '../data/index';
import type { Entity, Prompt } from '../core/types';
import { rankAnswers, type RankedAnswer } from '../core/ranking';
import { createMatcher, type Matcher } from '../core/matcher';
import { formatValue } from '../core/format';
import { displayDecimals } from '../core/ladder';

const promptsById = new Map(BANK.prompts.map((p) => [p.id, p]));
const rankedCache = new Map<string, RankedAnswer[]>();
const matcherCache = new Map<string, Matcher>();

export function getPrompt(id: string): Prompt | undefined {
  return promptsById.get(id);
}

export function ranked(p: Prompt): RankedAnswer[] {
  let r = rankedCache.get(p.id);
  if (!r) rankedCache.set(p.id, (r = rankAnswers(p, DATASETS[p.dataset])));
  return r;
}

export function matcher(p: Prompt): Matcher {
  let m = matcherCache.get(p.id);
  if (!m) matcherCache.set(p.id, (m = createMatcher(p, DATASETS[p.dataset], BANK.nearMissSets)));
  return m;
}

export function entityByKey(p: Prompt, key: string): Entity | undefined {
  return DATASETS[p.dataset].entities.find((e) => e.key === key);
}

const decimalsCache = new Map<string, Map<string, number>>();

/** The display value for an answer, with extra decimals only where neighbors would otherwise look identical. */
export function valueText(p: Prompt, e: Entity): string {
  let d = decimalsCache.get(p.id);
  if (!d) decimalsCache.set(p.id, (d = displayDecimals(p, ranked(p))));
  return formatValue(e, p.attribute, p.format, d.get(e.key));
}

export function record(p: Prompt): RankedAnswer {
  return ranked(p)[0];
}
