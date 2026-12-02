/**
 * npm run schedule [-- --days N] [--start YYYY-MM-DD] [--dry-run] [--rebuild-future]
 * Appends days to data/schedule.json. Never changes today or any past day.
 * --rebuild-future first drops the days AFTER today (e.g. after retiring prompts), then re-plans them.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BANK, DATASETS } from '../src/data/index';
import { checkSchedule, futureDays, planSchedule } from '../src/core/scheduler';
import { localDateStr } from '../src/core/dates';
import { CONFIG } from '../src/config';
import type { Schedule } from '../src/core/types';

const file = fileURLToPath(new URL('../data/schedule.json', import.meta.url));
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const days = Number(flag('--days') ?? 30);
const start = flag('--start');
const dryRun = args.includes('--dry-run');
const today = localDateStr();

if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) throw new Error('--start must be YYYY-MM-DD');

const rebuildFuture = args.includes('--rebuild-future');
const onDisk = JSON.parse(readFileSync(file, 'utf8')) as Schedule;
const dropped = rebuildFuture ? Object.keys(onDisk).filter((d) => d > today) : [];
const existing: Schedule = Object.fromEntries(Object.entries(onDisk).filter(([d]) => !dropped.includes(d)));
if (dropped.length) console.log(`--rebuild-future: dropped ${dropped.length} future day(s) (${dropped[0]} → ${dropped.at(-1)}); today and past days are kept.`);
const result = planSchedule(existing, BANK.prompts, DATASETS, { today, start, days });
const merged: Schedule = { ...existing, ...result.added };

const problems = checkSchedule(merged, BANK.prompts, DATASETS);
if (problems.length) {
  console.error('Refusing to write: the schedule breaks a hard rule.');
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

const addedDates = Object.keys(result.added);
console.log(`Today: ${today}. Existing days: ${Object.keys(existing).length}. Asked for up to ${days} new days.`);
console.log(`Added ${addedDates.length} day(s)${addedDates.length ? `: ${result.firstDate} → ${result.lastDate}` : ''}.`);
for (const d of addedDates) {
  const ids = result.added[d];
  console.log(`  ${d}  ${ids.map((id) => id.padEnd(15)).join(' ')}`);
}
if (result.spacingUsed !== null) console.log(`Spacing between related prompts: at least ${result.spacingUsed} day(s).`);

const verified = BANK.prompts.filter((p) => p.verified && !p.retired).length;
const warnings = [...result.warnings];
if (result.unused.length) {
  warnings.push(
    `${result.unused.length} of ${verified} schedulable (verified, not retired) prompt(s) couldn't be placed without breaking a rule: ${result.unused.join(', ')}.`,
  );
}
const remaining = futureDays(merged, today);
if (remaining < CONFIG.scheduler.warnWhenFutureDaysBelow) {
  warnings.push(
    `Only ${remaining} day(s) are scheduled from today on (fewer than ${CONFIG.scheduler.warnWhenFutureDaysBelow}). ` +
      `The bank is small: verify more prompts and run this again.`,
  );
}
for (const w of warnings) console.log(`Warning: ${w}`);

if (dryRun) {
  console.log('(dry run: nothing written)');
} else if (addedDates.length) {
  // One line per day keeps diffs readable.
  const lines = Object.keys(merged)
    .sort()
    .map((d) => `  ${JSON.stringify(d)}: ${JSON.stringify(merged[d])}`);
  writeFileSync(file, `{\n${lines.join(',\n')}\n}\n`);
  console.log(`Wrote ${file.split('/').slice(-2).join('/')}.`);
}
