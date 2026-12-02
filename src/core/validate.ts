import type { Dataset, Prompt, PromptBank } from './types';
import { CONFIG } from '../config';
import { normalize } from './normalize';
import { buildNameIndex, sharedNames } from './names';
import { passesFilter, rankAnswers, type RankedAnswer } from './ranking';
import { findSpoilers, mutualSpoilers, type SpoilerPair } from './spoilers';
import { daysBetween } from './dates';

export interface PromptReport {
  id: string;
  verified: boolean;
  count: number;
  top: RankedAnswer[];
  errors: string[];
  warnings: string[];
}

export interface SharedNameReport {
  dataset: string;
  field: string;
  name: string;
  entities: string[];
  allowed: boolean;
}

export interface ValidationReport {
  prompts: PromptReport[];
  datasetErrors: string[];
  sharedNames: SharedNameReport[];
  spoilers: SpoilerPair[];
  mutualSpoilers: [string, string][];
  errorCount: number;
  warningCount: number;
}

const REQUIRED: (keyof Prompt)[] = [
  'id', 'text', 'rules', 'dataset', 'answerField', 'attribute', 'direction', 'filter',
  'nearMissSets', 'format', 'expectedRecord', 'validAnswers', 'verified',
];
const FORMAT_TYPES = ['lat', 'lon', 'date', 'number', 'ageDays'];

function validatePrompt(p: Prompt, bank: PromptBank, datasets: Record<string, Dataset>): PromptReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const report: PromptReport = { id: p.id, verified: p.verified === true, count: 0, top: [], errors, warnings };

  for (const field of REQUIRED) {
    if (p[field] === undefined) errors.push(`missing required field "${field}"`);
  }
  if (errors.length) return report;

  const ds = datasets[p.dataset];
  if (!ds) {
    errors.push(`dataset "${p.dataset}" does not exist`);
    return report;
  }
  if (!(p.answerField in ds.fields)) errors.push(`answer field "${p.answerField}" is not a field of ${ds.id}`);
  if (p.direction !== 'max' && p.direction !== 'min') errors.push(`direction must be "max" or "min", got "${p.direction}"`);
  if (!FORMAT_TYPES.includes(p.format.type)) errors.push(`unknown format type "${p.format.type}"`);
  if (ds.attributes && !(p.attribute in ds.attributes)) errors.push(`attribute "${p.attribute}" is not listed in ${ds.id}.attributes`);

  const allTags = new Set(ds.entities.flatMap((e) => e.tags));
  for (const t of [...(p.filter.includeTags ?? []), ...(p.filter.excludeTags ?? [])]) {
    if (!allTags.has(t)) errors.push(`filter tag "${t}" is not used by any entity in ${ds.id}`);
  }
  for (const set of p.nearMissSets) {
    if (!bank.nearMissSets[set]) errors.push(`near-miss set "${set}" does not exist`);
  }

  const passing = ds.entities.filter((e) => passesFilter(e, p.filter));
  for (const e of passing) {
    if (!e.names[p.answerField]) errors.push(`entity ${e.key} has no "${p.answerField}" name`);
    const v = e.values[p.attribute];
    if (v === undefined || v === null) errors.push(`entity ${e.key} has no value for "${p.attribute}"`);
    else if (p.format.type === 'date' && typeof v !== 'string') errors.push(`entity ${e.key}: date value must be a string`);
    else if (p.format.type !== 'date' && typeof v !== 'number') errors.push(`entity ${e.key}: "${p.attribute}" must be a number`);
    if (p.format.type === 'ageDays') {
      if (!e.birth || !e.firstInauguration) errors.push(`entity ${e.key} needs birth and firstInauguration for the ageDays format`);
      else if (daysBetween(e.birth, e.firstInauguration) !== v) {
        errors.push(`entity ${e.key}: ageDays ${v} disagrees with its dates (${daysBetween(e.birth, e.firstInauguration)})`);
      }
    }
  }
  if (errors.length) return report;

  const ranked = rankAnswers(p, ds);
  report.count = ranked.length;
  report.top = ranked.slice(0, 3);

  if (ranked.length < CONFIG.validation.minValidAnswers) {
    errors.push(`only ${ranked.length} valid answers (need at least ${CONFIG.validation.minValidAnswers})`);
  }
  if (ranked.length !== p.validAnswers) errors.push(`validAnswers is ${p.validAnswers}, but ${ranked.length} pass the filter`);
  if (ranked.length > 0) {
    if (ranked[0].name !== p.expectedRecord) {
      errors.push(`computed record is "${ranked[0].name}", expectedRecord is "${p.expectedRecord}"`);
    }
    const tiedAtTop = ranked.filter((r) => r.rank === 1);
    if (tiedAtTop.length > 1) errors.push(`record is tied: ${tiedAtTop.map((r) => r.name).join(', ')}`);
  }

  const filterTags = [...(p.filter.includeTags ?? []), ...(p.filter.excludeTags ?? [])];
  if (filterTags.some((t) => CONFIG.regionTags.includes(t)) && !p.rulesDetail) {
    errors.push('filtered by region but has no rulesDetail');
  }
  if (filterTags.length && !p.excludedMessage) {
    warnings.push('has a filter but no excludedMessage (excluded answers will get a generic message)');
  }

  // Near-misses must never shadow a real name in this prompt's answer field.
  const index = buildNameIndex(ds, p.answerField);
  for (const setId of p.nearMissSets) {
    for (const answer of bank.nearMissSets[setId]?.answers ?? []) {
      const hit = index.get(normalize(answer));
      if (hit) errors.push(`near-miss "${answer}" (${setId}) matches ${hit.map((e) => e.names[p.answerField]).join(', ')}`);
    }
  }
  return report;
}

export function validateBank(bank: PromptBank, datasets: Record<string, Dataset>): ValidationReport {
  const datasetErrors: string[] = [];
  const shared: SharedNameReport[] = [];

  const ids = new Set<string>();
  for (const p of bank.prompts) {
    if (ids.has(p.id)) datasetErrors.push(`duplicate prompt id "${p.id}"`);
    ids.add(p.id);
  }

  for (const ds of Object.values(datasets)) {
    const keys = new Set<string>();
    for (const e of ds.entities) {
      if (keys.has(e.key)) datasetErrors.push(`${ds.id}: duplicate entity key "${e.key}"`);
      keys.add(e.key);
    }
    for (const surname of ds.sharedSurnames ?? []) {
      const n = ds.entities.filter((e) => e.surname && normalize(e.surname) === normalize(surname)).length;
      if (n < 2) datasetErrors.push(`${ds.id}: shared surname "${surname}" matches ${n} entities (need 2+)`);
    }
    const allowed = new Set([
      ...(CONFIG.sharedAliases[ds.id] ?? []).map(normalize),
      ...(ds.sharedSurnames ?? []).map(normalize),
    ]);
    for (const field of Object.keys(ds.fields)) {
      for (const [name, entities] of sharedNames(buildNameIndex(ds, field))) {
        const ok = allowed.has(name);
        shared.push({ dataset: ds.id, field, name, entities: entities.map((e) => e.names[field]), allowed: ok });
        if (!ok) datasetErrors.push(`${ds.id}.${field}: "${name}" names several entities and is not an intentional shared alias`);
      }
    }
  }

  const prompts = bank.prompts.map((p) => validatePrompt(p, bank, datasets));
  const spoilers = findSpoilers(bank.prompts.filter((p) => datasets[p.dataset]), datasets, CONFIG.ladderTopRanks);
  const mutual = mutualSpoilers(spoilers);
  for (const [a, b] of mutual) datasetErrors.push(`mutual spoilers: ${a} and ${b} each show the other's record`);

  const errorCount = datasetErrors.length + prompts.reduce((n, p) => n + p.errors.length, 0);
  const warningCount = prompts.reduce((n, p) => n + p.warnings.length, 0);
  return { prompts, datasetErrors, sharedNames: shared, spoilers, mutualSpoilers: mutual, errorCount, warningCount };
}
