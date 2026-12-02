/**
 * npm run build:countries [-- --write-prompts]
 * Builds data/datasets/countries.json (193 UN members: population and total area) from two English
 * Wikipedia tables. With --write-prompts, appends the country prompts (verified: false) to data/prompts.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPage, sleep } from './wiki';
import { buildCountries, parseTable } from './countries/build';
import { COUNTRY_NEAR_MISS_SETS, countryPrompts } from './countries/prompts';
import { localDateStr } from '../src/core/dates';
import type { PromptBank } from '../src/core/types';

const pop = await getPage('List of countries by population (United Nations)');
await sleep(1500);
const area = await getPage('List of countries and dependencies by area');

const { dataset, missing } = buildCountries({
  popRows: parseTable(pop.html, 0, 2), // columns: country, 2022, 2023, …
  areaRows: parseTable(area.html, 1, 2), // columns: rank, country, total km² (mi²), …
  popPage: { title: pop.title, revid: pop.revid },
  areaPage: { title: area.title, revid: area.revid },
  fetchedOn: localDateStr(),
});
if (missing.length) {
  console.error(`Could not match ${missing.length} row(s); add aliases in scripts/countries/build.ts:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
writeFileSync(fileURLToPath(new URL('../data/datasets/countries.json', import.meta.url)), JSON.stringify(dataset, null, 1));
console.log(`Wrote ${dataset.entities.length} countries to data/datasets/countries.json (${pop.title} rev ${pop.revid}; ${area.title} rev ${area.revid}).`);

if (process.argv.includes('--write-prompts')) {
  const bankFile = fileURLToPath(new URL('../data/prompts.json', import.meta.url));
  const bank = JSON.parse(readFileSync(bankFile, 'utf8')) as PromptBank;
  for (const [k, v] of Object.entries(COUNTRY_NEAR_MISS_SETS)) if (!bank.nearMissSets[k]) bank.nearMissSets[k] = v;
  for (const p of countryPrompts(dataset.entities.length)) if (!bank.prompts.some((x) => x.id === p.id)) bank.prompts.push(p);
  writeFileSync(bankFile, JSON.stringify(bank, null, 1));
  console.log('Added the country prompts (verified: false) to data/prompts.json.');
}
