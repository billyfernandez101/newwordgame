/** npm run try -- <prompt-id> "<answer>" ["<answer>" ...]  — run answers through the matcher and scorer. */
import { BANK, DATASETS } from '../src/data/index';
import { createMatcher } from '../src/core/matcher';
import { rankAnswers } from '../src/core/ranking';
import { scoreEntity } from '../src/core/scoring';
import { formatValue } from '../src/core/format';
import type { Entity } from '../src/core/types';

const [id, ...answers] = process.argv.slice(2);
const prompt = BANK.prompts.find((p) => p.id === id);
if (!prompt || !answers.length) {
  console.log('Usage: npm run try -- <prompt-id> "<answer>" ...');
  console.log(`Prompt ids: ${BANK.prompts.map((p) => p.id).join(', ')}`);
  process.exit(1);
}
const ds = DATASETS[prompt.dataset];
const matcher = createMatcher(prompt, ds, BANK.nearMissSets);
const ranked = rankAnswers(prompt, ds);
console.log(`${prompt.text} ${prompt.rules}`);

const scored = (e: Entity) => {
  const s = scoreEntity(ranked, e);
  const v = formatValue(e, prompt.attribute, prompt.format);
  return `${e.names[prompt.answerField]} · ${v} · #${s.rank} of ${s.n}${s.tied ? ' (tied)' : ''} → ${s.tier.label}, ${s.points} pts`;
};

for (const a of answers) {
  const r = matcher.match(a);
  let line: string;
  switch (r.kind) {
    case 'valid': line = `VALID     ${scored(r.entity)}`; break;
    case 'excluded': line = `EXCLUDED  ${r.message}`; break;
    case 'choose': line = `CHOOSER   Which one? ${r.entities.map((e) => e.names[prompt.answerField]).join(' / ')}`; break;
    case 'nearMiss': line = `NEAR-MISS ${r.message}`; break;
    case 'confirm': {
      const yes = matcher.acceptSuggestion(r.target);
      const after = yes.kind === 'valid' ? scored(yes.entity) : 'message' in yes ? yes.message : yes.kind;
      line = `CONFIRM   Did you mean ${r.suggestion}?  (Yes → ${after})`;
      break;
    }
    case 'invalid': line = `INVALID   ${r.message}`; break;
    case 'empty': line = 'EMPTY     (ignored)'; break;
  }
  console.log(`  ${JSON.stringify(a).padEnd(18)} ${line}`);
}
