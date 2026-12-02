import { describe, expect, it } from 'vitest';
import { checkSchedule, planSchedule } from '../src/core/scheduler';
import { findSpoilers } from '../src/core/spoilers';
import { BANK, DATASETS } from '../src/data/index';
import { CONFIG } from '../src/config';
import type { Prompt, Schedule } from '../src/core/types';

const TODAY = '2026-12-01';
const groupKey = (p: Prompt) => `${p.dataset}|${p.attribute}`;
const byId = new Map(BANK.prompts.map((p) => [p.id, p]));
const plan = (existing: Schedule = {}, prompts = BANK.prompts, extra = {}) =>
  planSchedule(existing, prompts, DATASETS, { today: TODAY, days: 30, ...extra });

// The original 31-prompt bank (before the Census-region prompts were retired): the tight 6-day case.
const ORIGINAL = BANK.prompts.filter((p) => p.verified).map((p) => ({ ...p, retired: false }));

describe('scheduler with the original 31-prompt bank', () => {
  const r = plan({}, ORIGINAL);

  it('fills 6 days of 5 and warns that the bank is small', () => {
    expect(Object.keys(r.added)).toHaveLength(6);
    for (const ids of Object.values(r.added)) expect(ids).toHaveLength(CONFIG.promptsPerDay);
    expect(r.firstDate).toBe(TODAY);
    expect(r.unused).toHaveLength(1);
    expect(r.warnings.join()).toMatch(/Spacing relaxed/);
  });

  it('never puts two prompts with the same dataset and attribute on one day', () => {
    for (const [date, ids] of Object.entries(r.added)) {
      const groups = ids.map((id) => groupKey(byId.get(id)!));
      expect(new Set(groups).size, date).toBe(groups.length);
    }
  });

  it('schedules every spoiled prompt before the prompt that spoils it', () => {
    const dateOf = new Map(Object.entries(r.added).flatMap(([d, ids]) => ids.map((id) => [id, d] as const)));
    const pairs = findSpoilers(ORIGINAL, DATASETS, CONFIG.ladderTopRanks);
    expect(pairs.length).toBeGreaterThan(0);
    for (const { spoiler, spoiled } of pairs) {
      const a = dateOf.get(spoiler);
      if (!a) continue; // spoiler not scheduled yet: nothing to violate
      const b = dateOf.get(spoiled);
      expect(b, `${spoiled} must be scheduled if ${spoiler} is`).toBeDefined();
      expect(b! < a, `${spoiled} (${b}) before ${spoiler} (${a})`).toBe(true);
    }
    expect(checkSchedule(r.added, ORIGINAL, DATASETS)).toEqual([]);
  });

  it('has no repeats', () => {
    const all = Object.values(r.added).flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it('leaves out a prompt that blocks nothing (not one that must come first)', () => {
    const pairs = findSpoilers(ORIGINAL, DATASETS, CONFIG.ladderTopRanks);
    const mustComeFirst = new Set(pairs.map((p) => p.spoiled));
    for (const id of r.unused) expect(mustComeFirst.has(id)).toBe(false);
  });
});

describe('scheduler rules', () => {
  it('is append-only: existing days (including today and the past) are never changed', () => {
    const first = plan();
    const existing: Schedule = { '2026-11-30': first.added['2026-12-01'], ...first.added };
    const again = plan(existing);
    expect(Object.keys(again.added)).toEqual([]);
    // Adding verified prompts later appends after the last existing day.
    const more = BANK.prompts.map((p) => ({ ...p, id: `${p.id}-v2` }));
    const grown = plan(first.added, [...BANK.prompts, ...more]);
    for (const d of Object.keys(grown.added)) expect(d > first.lastDate!).toBe(true);
  });

  it('never schedules a day before today, even if the schedule ran out in the past', () => {
    const old: Schedule = { '2026-11-01': ['cap-north-c', 'cap-east', 'cap-high', 'join-early', 'elem-heavy'] };
    const r = plan(old);
    expect(r.firstDate).toBe(TODAY);
  });

  it('never schedules retired prompts', () => {
    const prompts = BANK.prompts.map((p) => (p.id === 'elem-heavy' ? { ...p, retired: true } : p));
    expect(Object.values(plan({}, prompts).added).flat()).not.toContain('elem-heavy');
    // The shipped bank's retired Census-region prompts never appear either.
    const retired = new Set(BANK.prompts.filter((p) => p.retired).map((p) => p.id));
    expect(retired.size).toBe(15);
    expect(Object.values(plan().added).flat().filter((id) => retired.has(id))).toEqual([]);
  });

  it('uses verified prompts only', () => {
    const prompts = BANK.prompts.map((p) => (p.dataset === 'elements' ? { ...p, verified: false } : p));
    const r = plan({}, prompts);
    expect(Object.values(r.added).flat()).not.toContain('elem-heavy');
  });

  it('enforces the no-shared-attribute rule even when it costs days', () => {
    // Ten verified prompts, all on capital latitude: no two can share a day, so no 5-prompt day exists.
    const lat = BANK.prompts.filter((p) => p.attribute === 'capLat');
    const r = plan({}, lat);
    expect(Object.keys(r.added)).toHaveLength(0);
  });

  it('keeps spoiler order when it has to choose what to leave out', () => {
    // A tiny bank where cap-north-c must come before cap-north.
    const ids = ['cap-north', 'cap-north-c', 'cap-east', 'cap-high', 'join-early', 'elem-heavy',
      'cap-west-c', 'cap-bigpop', 'join-late', 'pres-young'];
    const r = plan({}, ids.map((id) => byId.get(id)!));
    const dateOf = new Map(Object.entries(r.added).flatMap(([d, x]) => x.map((id) => [id, d] as const)));
    expect(dateOf.get('cap-north-c')! < dateOf.get('cap-north')!).toBe(true);
  });

  it('warns when append-only makes spoiler order impossible', () => {
    const existing: Schedule = { '2026-11-30': ['cap-north', 'cap-east', 'cap-high', 'join-early', 'elem-heavy'] };
    expect(plan(existing).warnings.join()).toMatch(/cap-north already ran, so cap-north-c/);
  });

  it('spreads related prompts as far apart as the bank allows', () => {
    // Three days' worth: five prompts, five unrelated prompts, and "twins" of the first five.
    // Days are consecutive, so the best possible spacing for the twins is 2 days (first and last day).
    const base = ['cap-north-c', 'cap-east', 'cap-high', 'join-early', 'elem-heavy'].map((id) => byId.get(id)!);
    const others = ['cap-bigpop', 'pres-young', 'join-late', 'cap-west-c', 'orig13-big'].map((id) => byId.get(id)!);
    // Distinct records so the twins aren't mutual spoilers of the originals.
    const twins = base.map((p) => ({ ...p, id: `${p.id}-twin`, expectedRecord: `not-${p.expectedRecord}` }));
    const r = plan({}, [...base, ...others, ...twins], { days: 3 });
    expect(Object.keys(r.added)).toHaveLength(3);
    expect(r.spacingUsed).toBe(2);
    expect(r.added['2026-12-02'].sort()).toEqual(others.map((p) => p.id).sort());
    expect(r.warnings.join()).toMatch(/only 2 day\(s\) apart/);
  });

  it('allows a repeat only after every verified prompt has run and 180 days have passed', () => {
    const five = ['cap-north-c', 'cap-east', 'cap-high', 'join-early', 'elem-heavy'];
    const prompts = five.map((id) => byId.get(id)!);
    const recent: Schedule = { '2026-11-01': five };
    expect(Object.keys(plan(recent, prompts).added)).toHaveLength(0);
    const longAgo: Schedule = { '2026-06-01': five }; // 183 days before today
    const r = plan(longAgo, prompts, { days: 1 });
    expect(r.added[TODAY]?.sort()).toEqual([...five].sort());
    // A sixth, never-used prompt blocks repeats until it has been used too.
    const withNew = [...prompts, byId.get('pres-young')!];
    expect(Object.values(plan(longAgo, withNew, { days: 1 }).added).flat()).toContain('pres-young');
  });
});
