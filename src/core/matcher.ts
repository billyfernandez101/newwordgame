/**
 * Answer matching for one prompt. Pure: no timers, no DOM, no storage.
 *
 * Lookup order (spec "Answer matching"):
 *   1. exact name/alias over EVERY entity in the dataset → valid / excluded / chooser
 *   2. exact near-miss → that set's message
 *   3. fuzzy (tight limits, exactly one candidate) → "Did you mean …?" — never auto-scored
 *   4. anything else → invalid
 */
import type { Dataset, Entity, NearMissSet, Prompt } from './types';
import { CONFIG } from '../config';
import { normalize } from './normalize';
import { buildNameIndex, type NameIndex } from './names';
import { passesFilter } from './ranking';
import { levenshtein } from './levenshtein';
import { COPY, fillAnswer } from './copy';

/** What a fuzzy suggestion points at, so "Yes" can replay it as an exact match. */
export type FuzzyTarget =
  | { type: 'name'; key: string } // normalized name/alias in the name index (may name several entities)
  | { type: 'nearMiss'; key: string }; // normalized near-miss

export type MatchResult =
  | { kind: 'empty' }
  | { kind: 'valid'; entity: Entity }
  | { kind: 'excluded'; entity: Entity; message: string }
  | { kind: 'choose'; entities: Entity[] }
  | { kind: 'nearMiss'; answer: string; message: string }
  | { kind: 'confirm'; suggestion: string; target: FuzzyTarget }
  | { kind: 'invalid'; message: string };

export interface Matcher {
  /** Match raw player input. */
  match(input: string): MatchResult;
  /** The player said "Yes" to "Did you mean …?": treat it as an exact match of that candidate. */
  acceptSuggestion(target: FuzzyTarget): MatchResult;
  /** The player picked one entity from the "Which one?" chooser. */
  choose(entity: Entity): MatchResult;
}

interface NearMissEntry {
  answer: string; // canonical spelling, shown in the message
  message: string; // the set's template
}

interface FuzzyCandidate {
  text: string; // normalized
  target: FuzzyTarget;
  /** Two candidates with the same identity count as one (aliases of one entity; "Washington DC" vs "Washington D.C."). */
  identity: string;
  display: string;
}

function titleCase(s: string): string {
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

export function createMatcher(
  prompt: Prompt,
  dataset: Dataset,
  nearMissSets: Record<string, NearMissSet>,
): Matcher {
  const field = prompt.answerField;
  const index: NameIndex = buildNameIndex(dataset, field);

  const nearMisses = new Map<string, NearMissEntry>();
  for (const setId of prompt.nearMissSets) {
    const set = nearMissSets[setId];
    if (!set) continue;
    for (const answer of set.answers) {
      const key = normalize(answer);
      // A name always wins over a near-miss (the validator rejects collisions anyway).
      if (key && !index.has(key) && !nearMisses.has(key)) nearMisses.set(key, { answer, message: set.message });
    }
  }

  // Display text for shared names: the surname as written in the dataset, else the alias title-cased.
  const sharedDisplay = new Map<string, string>();
  for (const s of dataset.sharedSurnames ?? []) sharedDisplay.set(normalize(s), s);

  const candidates: FuzzyCandidate[] = [];
  for (const [text, entities] of index) {
    if (entities.length === 1) {
      const e = entities[0];
      candidates.push({ text, target: { type: 'name', key: text }, identity: `entity:${e.key}`, display: e.names[field] });
    } else {
      candidates.push({
        text,
        target: { type: 'name', key: text },
        identity: `shared:${text}`,
        display: sharedDisplay.get(text) ?? titleCase(text),
      });
    }
  }
  for (const [text, nm] of nearMisses) {
    candidates.push({ text, target: { type: 'nearMiss', key: text }, identity: `near:${text.replace(/ /g, '')}`, display: nm.answer });
  }

  function resolveEntity(entity: Entity): MatchResult {
    if (passesFilter(entity, prompt.filter)) return { kind: 'valid', entity };
    const template = prompt.excludedMessage ?? COPY.excludedDefault;
    return { kind: 'excluded', entity, message: fillAnswer(template, entity.names[field]) };
  }

  function resolveName(key: string): MatchResult | null {
    const entities = index.get(key);
    if (!entities?.length) return null;
    if (entities.length === 1) return resolveEntity(entities[0]);
    return { kind: 'choose', entities: [...entities] };
  }

  function resolveNearMiss(key: string): MatchResult | null {
    const nm = nearMisses.get(key);
    if (!nm) return null;
    return { kind: 'nearMiss', answer: nm.answer, message: fillAnswer(nm.message, nm.answer) };
  }

  function fuzzy(input: string): MatchResult | null {
    const f = CONFIG.fuzzy;
    if (input.length < f.minInputLength) return null;
    const hits = new Map<string, FuzzyCandidate>();
    for (const c of candidates) {
      if (c.text[0] !== input[0]) continue;
      const max = c.text.length <= f.shortCandidateMaxLength ? f.shortMaxDistance : f.longMaxDistance;
      if (levenshtein(input, c.text, max) <= max && !hits.has(c.identity)) hits.set(c.identity, c);
    }
    if (hits.size !== 1) return null;
    const [hit] = hits.values();
    return { kind: 'confirm', suggestion: hit.display, target: hit.target };
  }

  return {
    match(raw) {
      const input = normalize(raw);
      if (!input) return { kind: 'empty' };
      return (
        resolveName(input) ??
        resolveNearMiss(input) ??
        fuzzy(input) ?? { kind: 'invalid', message: COPY.invalid }
      );
    },
    acceptSuggestion(target) {
      const r = target.type === 'name' ? resolveName(target.key) : resolveNearMiss(target.key);
      return r ?? { kind: 'invalid', message: COPY.invalid };
    },
    choose(entity) {
      return resolveEntity(entity);
    },
  };
}
