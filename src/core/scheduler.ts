/**
 * Builds new days for data/schedule.json. Pure: takes the existing schedule and returns days to append.
 *
 * Hard rules: append-only (existing days never change), verified non-retired prompts only, five per day,
 * no two prompts on a day with the same dataset + attribute, spoiler order (first use only),
 * no repeats while any verified prompt is unused, repeats only after 180 days.
 * Soft rule: prompts with the same dataset + attribute + direction ≥ 7 days apart. Relaxed
 * (with a warning) only as far as needed to schedule the most days.
 */
import type { Dataset, Prompt, Schedule } from './types';
import { CONFIG } from '../config';
import { addDays, daysBetween, type DateStr } from './dates';
import { findSpoilers } from './spoilers';

export interface SchedulerOptions {
  /** Local date the script runs on. Never changes this day or earlier days that already exist. */
  today: DateStr;
  /** First date to fill when nothing later is scheduled. Defaults to today. */
  start?: DateStr;
  /** How many days to try to add. Capped at the repeat window so a plan never uses a prompt twice. */
  days: number;
  promptsPerDay?: number;
  minSpacingDays?: number;
  repeatAfterDays?: number;
  /** Search budget per attempt; the planner keeps the best plan found if it runs out. */
  nodeBudget?: number;
  /** Seed for tie-breaking so the order of the bank file doesn't dictate the order of days. */
  seed?: number;
}

export interface SchedulerResult {
  added: Schedule;
  firstDate: DateStr | null;
  lastDate: DateStr | null;
  spacingUsed: number | null;
  warnings: string[];
  /** Verified prompts that are still unused after this run. */
  unused: string[];
}

const groupKey = (p: Prompt) => `${p.dataset}|${p.attribute}`;
const spacingKey = (p: Prompt) => `${p.dataset}|${p.attribute}|${p.direction}`;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  // murmur3 finalizer: nearby inputs (consecutive dates) must give unrelated seeds.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function planSchedule(
  existing: Schedule,
  allPrompts: Prompt[],
  datasets: Record<string, Dataset>,
  opts: SchedulerOptions,
): SchedulerResult {
  const perDay = opts.promptsPerDay ?? CONFIG.promptsPerDay;
  const maxSpacing = opts.minSpacingDays ?? CONFIG.scheduler.minSpacingDays;
  const repeatAfter = opts.repeatAfterDays ?? CONFIG.scheduler.repeatAfterDays;
  const budget = opts.nodeBudget ?? 200_000;
  const warnings: string[] = [];

  const prompts = allPrompts.filter((p) => p.verified && !p.retired);
  const byId = new Map(prompts.map((p) => [p.id, p]));
  const allById = new Map(allPrompts.map((p) => [p.id, p]));

  // History: every existing day, in date order.
  const existingDates = Object.keys(existing).sort();
  const lastUse = new Map<string, DateStr>(); // promptId → last date used
  const lastSpacingUse = new Map<string, DateStr>(); // spacingKey → last date used
  for (const d of existingDates) {
    for (const id of existing[d]) {
      lastUse.set(id, d);
      const p = allById.get(id);
      if (p) lastSpacingUse.set(spacingKey(p), d);
    }
  }

  // First new date: after the last existing day, never before today (append-only, no past days).
  const lastExisting = existingDates.at(-1);
  let first = opts.start ?? opts.today;
  if (first < opts.today) first = opts.today;
  if (lastExisting && first <= lastExisting) first = addDays(lastExisting, 1);

  const days = Math.max(0, Math.min(opts.days, repeatAfter));
  const dates = Array.from({ length: days }, (_, i) => addDays(first, i));

  // Spoilers among verified prompts: spoiled must come (first) before spoiler.
  const pairs = findSpoilers(prompts, datasets, CONFIG.ladderTopRanks);
  const mustPrecede = new Map<string, string[]>(); // spoiler → [spoiled...]
  const blocks = new Map<string, number>(); // spoiled → how many spoilers wait on it
  for (const { spoiler, spoiled } of pairs) {
    mustPrecede.set(spoiler, [...(mustPrecede.get(spoiler) ?? []), spoiled]);
    blocks.set(spoiled, (blocks.get(spoiled) ?? 0) + 1);
  }
  // Append-only can make spoiler order impossible: the spoiler already ran, the spoiled hasn't.
  for (const { spoiler, spoiled } of pairs) {
    if (lastUse.has(spoiler) && !lastUse.has(spoiled)) {
      warnings.push(`Spoiler order can't be kept: ${spoiler} already ran, so ${spoiled}'s record has been shown.`);
    }
  }

  const groupSize = new Map<string, number>();
  for (const p of prompts) groupSize.set(groupKey(p), (groupSize.get(groupKey(p)) ?? 0) + 1);

  // Candidate order: spoiled-first, then the most crowded groups, then a seeded shuffle.
  const rand = mulberry32(opts.seed ?? hashString(first));
  const jitter = new Map(prompts.map((p) => [p.id, rand()]));
  const ordered = [...prompts].sort(
    (a, b) =>
      (blocks.get(b.id) ?? 0) - (blocks.get(a.id) ?? 0) ||
      groupSize.get(groupKey(b))! - groupSize.get(groupKey(a))! ||
      jitter.get(a.id)! - jitter.get(b.id)!,
  );

  function attempt(spacing: number, target: number): { plan: string[][]; complete: boolean } {
    const plan: string[][] = [];
    const used = new Set<string>(); // used within this plan
    const planUse = new Map<string, DateStr>();
    const planSpacing = new Map<string, DateStr>();
    let best: string[][] = [];
    let nodes = 0;
    let outOfBudget = false;

    const unusedEver = (id: string) => !lastUse.has(id) && !used.has(id);
    const lastDateOf = (id: string) => planUse.get(id) ?? lastUse.get(id);

    function eligible(p: Prompt, date: DateStr, day: Set<string>, dayGroups: Set<string>): boolean {
      if (used.has(p.id) || day.has(p.id)) return false;
      if (dayGroups.has(groupKey(p))) return false;
      const last = lastDateOf(p.id);
      if (last !== undefined && daysBetween(last, date) < repeatAfter) return false;
      const lastSp = planSpacing.get(spacingKey(p)) ?? lastSpacingUse.get(spacingKey(p));
      if (lastSp !== undefined && daysBetween(lastSp, date) < spacing) return false;
      if (last === undefined) {
        // First use: everything it spoils must already have run.
        for (const s of mustPrecede.get(p.id) ?? []) {
          if (!lastUse.has(s) && !planUse.has(s)) return false;
        }
      }
      return true;
    }

    // Upper bound on slots fillable from day index d on (each group gives at most one per day).
    function capacityOk(d: number, filledToday: number, dayGroups: Set<string>): boolean {
      const daysLeft = target - d;
      const need = daysLeft * perDay - filledToday;
      if (need <= 0) return true;
      const horizonEnd = dates[target - 1];
      // Available prompts per spacing key (same dataset + attribute + direction).
      const perSpacing = new Map<string, { group: string; n: number }>();
      for (const p of prompts) {
        if (used.has(p.id)) continue;
        const last = lastDateOf(p.id);
        if (last !== undefined && daysBetween(last, horizonEnd) < repeatAfter) continue;
        const entry = perSpacing.get(spacingKey(p)) ?? { group: groupKey(p), n: 0 };
        entry.n++;
        perSpacing.set(spacingKey(p), entry);
      }
      // A spacing key fits at most one prompt every `spacing` days in what's left of the horizon.
      const fitPerSpacing = spacing > 0 ? Math.floor((daysLeft - 1) / spacing) + 1 : Infinity;
      const perGroup = new Map<string, number>();
      for (const { group, n } of perSpacing.values()) {
        perGroup.set(group, (perGroup.get(group) ?? 0) + Math.min(n, fitPerSpacing));
      }
      let cap = 0;
      for (const [g, n] of perGroup) cap += Math.min(n, dayGroups.has(g) ? daysLeft - 1 : daysLeft);
      return cap >= need;
    }

    function fillDay(d: number, day: string[], dayGroups: Set<string>, from: number, cands: Prompt[]): boolean {
      if (++nodes > budget) {
        outOfBudget = true;
        return false;
      }
      if (day.length === perDay) {
        // No repeats while any verified prompt is unused.
        const hasRepeat = day.some((id) => lastUse.has(id));
        if (hasRepeat && prompts.some((p) => unusedEver(p.id) && !day.includes(p.id))) return false;
        const date = dates[d];
        plan.push([...day]);
        const savedSpacing = new Map(planSpacing);
        for (const id of day) {
          used.add(id);
          planUse.set(id, date);
          planSpacing.set(spacingKey(byId.get(id)!), date);
        }
        if (plan.length > best.length) best = plan.map((x) => [...x]);
        if (plan.length === target || startDay(d + 1)) return true;
        plan.pop();
        for (const id of day) {
          used.delete(id);
          planUse.delete(id);
        }
        planSpacing.clear();
        for (const [k, v] of savedSpacing) planSpacing.set(k, v);
        return false;
      }
      if (!capacityOk(d, day.length, dayGroups)) return false;
      const date = dates[d];
      const daySet = new Set(day);
      for (let i = from; i < cands.length; i++) {
        const p = cands[i];
        if (!eligible(p, date, daySet, dayGroups)) continue;
        dayGroups.add(groupKey(p));
        day.push(p.id);
        if (fillDay(d, day, dayGroups, i + 1, cands)) return true;
        day.pop();
        dayGroups.delete(groupKey(p));
        if (outOfBudget) return false;
      }
      return false;
    }

    function startDay(d: number): boolean {
      // Unused prompts first, then repeats; each list keeps the planner's priority order.
      const cands = [...ordered.filter((p) => unusedEver(p.id)), ...ordered.filter((p) => !unusedEver(p.id))];
      return fillDay(d, [], new Set(), 0, cands);
    }

    if (target === 0) return { plan: [], complete: true };
    const complete = startDay(0);
    return { plan: complete ? plan : best, complete };
  }

  // 1) The most days we can schedule at all (spacing fully relaxed). Infeasible targets fail fast on the capacity bound.
  let chosen: string[][] = [];
  for (let target = dates.length; target >= 1; target--) {
    const r = attempt(0, target);
    if (r.complete) {
      chosen = r.plan;
      break;
    }
    if (r.plan.length > chosen.length) chosen = r.plan; // out of budget: keep the best partial plan
  }
  const maxDays = chosen.length;
  let spacingUsed: number | null = maxDays ? 0 : null;
  // 2) The widest spacing that still schedules that many days.
  if (maxDays > 0) {
    for (let s = maxSpacing; s >= 1; s--) {
      const r = attempt(s, maxDays);
      if (r.complete) {
        chosen = r.plan;
        spacingUsed = s;
        break;
      }
    }
  }
  if (spacingUsed !== null && spacingUsed < maxSpacing) {
    warnings.push(
      `Spacing relaxed: prompts with the same dataset, attribute and direction are only ${spacingUsed} day(s) apart ` +
        `(target ${maxSpacing}). The verified bank is too small.`,
    );
  }

  const added: Schedule = {};
  // Order within a day doesn't affect any rule; shuffle it (seeded by date) so days don't all open the same way.
  chosen.forEach((ids, i) => {
    const r = mulberry32(hashString(dates[i]));
    const keyed = ids.map((id) => ({ id, k: r() }));
    added[dates[i]] = keyed.sort((a, b) => a.k - b.k).map((x) => x.id);
  });
  const usedAfter = new Set([...lastUse.keys(), ...chosen.flat()]);
  const unused = prompts.filter((p) => !usedAfter.has(p.id)).map((p) => p.id);

  return {
    added,
    firstDate: chosen.length ? dates[0] : null,
    lastDate: chosen.length ? dates[chosen.length - 1] : null,
    spacingUsed,
    warnings,
    unused,
  };
}

/** Scheduled days on or after `today`. */
export function futureDays(schedule: Schedule, today: DateStr): number {
  return Object.keys(schedule).filter((d) => d >= today).length;
}

/** Check a full schedule against the hard rules. Used by tests and by the schedule script as a final guard. */
export function checkSchedule(schedule: Schedule, allPrompts: Prompt[], datasets: Record<string, Dataset>): string[] {
  const problems: string[] = [];
  const byId = new Map(allPrompts.map((p) => [p.id, p]));
  const firstUse = new Map<string, DateStr>();
  for (const date of Object.keys(schedule).sort()) {
    const ids = schedule[date];
    const groups = new Set<string>();
    for (const id of ids) {
      const p = byId.get(id);
      if (!p) {
        problems.push(`${date}: unknown prompt ${id}`);
        continue;
      }
      if (groups.has(groupKey(p))) problems.push(`${date}: two prompts share ${groupKey(p)}`);
      groups.add(groupKey(p));
      if (!firstUse.has(id)) firstUse.set(id, date);
    }
  }
  for (const { spoiler, spoiled } of findSpoilers(allPrompts, datasets, CONFIG.ladderTopRanks)) {
    const a = firstUse.get(spoiler);
    const b = firstUse.get(spoiled);
    if (a && b && b >= a) problems.push(`${spoiled} must come before ${spoiler} (first used ${b} vs ${a})`);
  }
  return problems;
}
