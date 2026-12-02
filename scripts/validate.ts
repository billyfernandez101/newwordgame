/** npm run validate — checks /data and prints a human-scannable report. Exits 1 on any error. */
import { BANK, DATASETS } from '../src/data/index';
import { validateBank } from '../src/core/validate';
import { formatValue } from '../src/core/format';
import { CONFIG } from '../src/config';

const report = validateBank(BANK, DATASETS);
const byId = new Map(BANK.prompts.map((p) => [p.id, p]));
const out: string[] = [];
const verifiedCount = BANK.prompts.filter((p) => p.verified).length;

out.push(`${CONFIG.appName} data validation`);
out.push(`Datasets: ${Object.values(DATASETS).map((d) => `${d.id} (${d.entities.length})`).join(', ')}`);
out.push(`Prompts:  ${BANK.prompts.length} (${verifiedCount} verified, ${BANK.prompts.length - verifiedCount} unverified, ${BANK.prompts.filter((p) => p.retired).length} retired)`);
out.push('');
out.push('PROMPTS  (top 3 by value)');

for (const r of report.prompts) {
  const p = byId.get(r.id)!;
  const mark = r.errors.length ? '✗' : r.warnings.length ? '!' : '✓';
  const tag = (r.verified ? '' : '  [unverified]') + (p.retired ? '  [retired]' : '');
  out.push(`${mark} ${r.id.padEnd(16)} ${String(r.count).padStart(3)} answers  ${p.rules}${tag}`);
  for (const a of r.top) {
    const tie = a.tied ? '  (tied)' : '';
    out.push(`      ${String(a.rank).padStart(2)}. ${a.name.padEnd(20)} ${formatValue(a.entity, p.attribute, p.format)}${tie}`);
  }
  for (const e of r.errors) out.push(`      ERROR: ${e}`);
  for (const w of r.warnings) out.push(`      warning: ${w}`);
}

out.push('');
out.push('SHARED NAMES  (open the "Which one?" chooser)');
if (!report.sharedNames.length) out.push('  none');
for (const s of report.sharedNames) {
  out.push(`  ${s.allowed ? '✓' : '✗'} ${s.dataset}.${s.field}  "${s.name}" → ${s.entities.join(', ')}`);
}

out.push('');
out.push(`SPOILERS  (left must be scheduled before right; right's top ${CONFIG.ladderTopRanks} shows left's record)`);
if (!report.spoilers.length) out.push('  none');
for (const s of report.spoilers) {
  out.push(`  ${s.spoiled.padEnd(16)} before ${s.spoiler.padEnd(16)} (${byId.get(s.spoiled)!.expectedRecord})`);
}
out.push(`  mutual spoilers: ${report.mutualSpoilers.length ? report.mutualSpoilers.map((m) => m.join(' ↔ ')).join(', ') : 'none'}`);

if (report.datasetErrors.length) {
  out.push('');
  out.push('DATASET ERRORS');
  for (const e of report.datasetErrors) out.push(`  ERROR: ${e}`);
}

out.push('');
out.push(`${report.errorCount === 0 ? 'PASS' : 'FAIL'}: ${report.errorCount} errors, ${report.warningCount} warnings`);
console.log(out.join('\n'));
process.exit(report.errorCount === 0 ? 0 : 1);
