/**
 * npm run build:world-capitals [-- --write-prompts]
 *
 * Reads each capital's coordinates from English Wikipedia (MediaWiki API) and writes
 * data/datasets/world_capitals.json. With --write-prompts, also appends the wcap-north and
 * wcap-south prompts and their near-miss lists to data/prompts.json (verified: false), leaving
 * every existing entry untouched. Needs network access to en.wikipedia.org.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { allWikiTitles, buildDataset, checkCuratedList, parseGeoFromHtml, parseWikiResponse, type WikiCoords } from './world-capitals/build';
import { NEAR_MISS_SETS, worldCapitalPrompts } from './world-capitals/prompts';
import { localDateStr } from '../src/core/dates';
import type { PromptBank } from '../src/core/types';

const API = 'https://en.wikipedia.org/w/api.php';
const UA = 'uttermost-data-build/0.1 (static trivia game; one-off coordinate fetch)';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET JSON from the MediaWiki API, politely: one request at a time, backing off on 429. */
async function apiGet(params: Record<string, string>): Promise<any> {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429 || res.status === 503) {
      const wait = Number(res.headers.get('retry-after')) * 1000 || 5000 * 2 ** attempt;
      console.log(`  Wikipedia asked us to slow down; waiting ${Math.round(wait / 1000)} s…`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`Wikipedia API returned ${res.status}`);
    return res.json();
  }
  throw new Error('Wikipedia kept rate-limiting; try again later');
}

async function fetchCoords(titles: string[]): Promise<Map<string, WikiCoords | null>> {
  const out = new Map<string, WikiCoords | null>();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const json = await apiGet({ action: 'query', redirects: '1', prop: 'coordinates|info', coprimary: 'primary', colimit: 'max', titles: batch.join('|') });
    for (const [k, v] of parseWikiResponse(batch, json)) out.set(k, v);
    await sleep(1500);
  }
  // Fallback: a few articles carry coordinates only in their rendered infobox, not in the coordinates API.
  for (const [title, v] of out) {
    if (v) continue;
    const json = await apiGet({ action: 'parse', page: title, redirects: '1', prop: 'text|revid' });
    const geo = json.parse?.text ? parseGeoFromHtml(json.parse.text) : null;
    if (geo) out.set(title, { title: json.parse.title, ...geo, revid: json.parse.revid ?? 0, via: 'page' });
    await sleep(1500);
  }
  return out;
}

const problems = checkCuratedList();
if (problems.length) {
  console.error('The curated capital list has problems:\n  ' + problems.join('\n  '));
  process.exit(1);
}

const titles = allWikiTitles();
console.log(`Fetching coordinates for ${titles.length} Wikipedia articles…`);
let coords: Map<string, WikiCoords | null>;
try {
  coords = await fetchCoords(titles);
} catch (e) {
  console.error(`Could not reach Wikipedia: ${(e as Error).message}`);
  console.error('This script needs network access to en.wikipedia.org.');
  process.exit(1);
}

const { dataset, missing, notes } = buildDataset(coords, localDateStr());
const fromPage = [...coords.values()].filter((v) => v?.via === 'page').map((v) => v!.title);
if (fromPage.length) console.log(`Coordinates read from the rendered article (no API coordinates): ${fromPage.join(', ')}`);
if (missing.length) {
  console.error(`No coordinates for ${missing.length} article(s); fix their titles in capitals.ts:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
const outFile = fileURLToPath(new URL('../data/datasets/world_capitals.json', import.meta.url));
writeFileSync(outFile, JSON.stringify(dataset, null, 1));
console.log(`Wrote ${dataset.entities.length} capitals to data/datasets/world_capitals.json.`);
console.log('Countries with several capitals (each is its own entity):');
for (const n of notes) console.log(`  ${n}`);

if (process.argv.includes('--write-prompts')) {
  const bankFile = fileURLToPath(new URL('../data/prompts.json', import.meta.url));
  const bank = JSON.parse(readFileSync(bankFile, 'utf8')) as PromptBank;
  for (const [k, v] of Object.entries(NEAR_MISS_SETS)) if (!bank.nearMissSets[k]) bank.nearMissSets[k] = v;
  for (const p of worldCapitalPrompts(dataset.entities.length)) {
    const existing = bank.prompts.find((x) => x.id === p.id);
    if (!existing) bank.prompts.push(p);
    else if (!existing.verified) Object.assign(existing, { validAnswers: p.validAnswers });
  }
  writeFileSync(bankFile, JSON.stringify(bank, null, 1));
  console.log('Added wcap-north and wcap-south (verified: false) to data/prompts.json.');
}
console.log('Next: register the dataset in src/data/index.ts, then run npm run validate.');
