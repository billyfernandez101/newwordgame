/** Pure parts of the countries build: parse Wikipedia tables and join them to the UN member list. */
import type { Dataset, Entity } from '../../src/core/types';
import { COUNTRIES } from '../world-capitals/capitals';
import { normalize } from '../../src/core/normalize';

/** Display-name overrides and accepted alternative names, keyed by ISO code. */
export const COUNTRY_NAMES: Record<string, { name?: string; aliases?: string[] }> = {
  US: { aliases: ['usa', 'us', 'united states of america', 'america'] },
  GB: { aliases: ['uk', 'great britain', 'britain'] },
  AE: { aliases: ['uae'] },
  CG: { name: 'Republic of the Congo', aliases: ['congo', 'congo brazzaville', 'congo republic'] },
  CD: { aliases: ['democratic republic of the congo', 'drc', 'congo kinshasa', 'congo'] },
  KP: { aliases: ['dprk', 'korea'] },
  KR: { aliases: ['korea'] },
  CI: { aliases: ['ivory coast'] },
  CZ: { aliases: ['czech republic'] },
  TR: { aliases: ['turkey'] },
  TL: { aliases: ['east timor'] },
  CV: { aliases: ['cape verde'] },
  SZ: { aliases: ['swaziland'] },
  MK: { aliases: ['macedonia'] },
  MM: { aliases: ['burma'] },
  FM: { aliases: ['federated states of micronesia'] },
  RU: { aliases: ['russian federation'] },
  LA: { aliases: ['lao'] },
  BA: { aliases: ['bosnia'] },
  VC: { aliases: ['st vincent and the grenadines', 'st vincent'] },
  KN: { aliases: ['st kitts and nevis', 'st kitts'] },
  LC: { aliases: ['st lucia'] },
  ST: { aliases: ['sao tome'] },
  GW: { aliases: ['guinea bissau'] },
  PG: { aliases: ['png'] },
  BN: { aliases: ['brunei darussalam'] },
  VN: { aliases: ['viet nam'] },
};

/** Names that intentionally match two countries (they open the "Which one?" chooser). */
export const SHARED_COUNTRY_ALIASES = ['congo', 'korea'];

export interface TableRow {
  name: string;
  value: number;
}

const strip = (s: string) =>
  s
    .replace(/<sup[^>]*>.*?<\/sup>/gs, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Rows of the first wikitable: [name from column nameCol, number from column valueCol]. */
export function parseTable(html: string, nameCol: number, valueCol: number): TableRow[] {
  const table = /<table class="wikitable[^"]*"[^>]*>(.*?)<\/table>/s.exec(html)?.[1] ?? '';
  const rows: TableRow[] = [];
  for (const [, row] of table.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
    if (!/<td/.test(row)) continue; // header rows
    const cells = [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map((m) => strip(m[1]));
    if (cells.length <= Math.max(nameCol, valueCol)) continue;
    const num = /^[\d,]+(?:\.\d+)?/.exec(cells[valueCol].replace(/\s/g, ''))?.[0];
    if (!num) continue;
    rows.push({ name: cells[nameCol], value: Number(num.replace(/,/g, '')) });
  }
  return rows;
}

/** How the Wikipedia tables spell names that are ambiguous for players ("Congo" there means the Republic). */
const WIKI_TABLE_NAMES: Record<string, string> = { congo: 'CG' };

/** normalized Wikipedia row name → ISO code, for UN members only. */
export function unNameIndex(): Map<string, string> {
  const idx = new Map<string, string>(Object.entries(WIKI_TABLE_NAMES));
  for (const c of COUNTRIES.filter((x) => x.status === 'un')) {
    const extra = COUNTRY_NAMES[c.iso];
    for (const n of [c.country, extra?.name, ...(extra?.aliases ?? [])]) {
      if (n && !SHARED_COUNTRY_ALIASES.includes(normalize(n))) idx.set(normalize(n), c.iso);
    }
  }
  return idx;
}

export interface CountriesSource {
  popRows: TableRow[];
  areaRows: TableRow[];
  popPage: { title: string; revid: number };
  areaPage: { title: string; revid: number };
  fetchedOn: string;
}

export interface CountriesBuild {
  dataset: Dataset;
  missing: string[];
}

export function buildCountries(src: CountriesSource): CountriesBuild {
  const idx = unNameIndex();
  const pop = new Map<string, number>();
  const area = new Map<string, number>();
  for (const r of src.popRows) {
    const iso = idx.get(normalize(r.name));
    if (iso && !pop.has(iso)) pop.set(iso, r.value);
  }
  for (const r of src.areaRows) {
    const iso = idx.get(normalize(r.name));
    if (iso && !area.has(iso)) area.set(iso, r.value);
  }
  const missing: string[] = [];
  const entities: Entity[] = [];
  for (const c of COUNTRIES.filter((x) => x.status === 'un')) {
    const p = pop.get(c.iso);
    const a = area.get(c.iso);
    if (p === undefined) missing.push(`${c.country}: no population row`);
    if (a === undefined) missing.push(`${c.country}: no area row`);
    if (p === undefined || a === undefined) continue;
    const extra = COUNTRY_NAMES[c.iso];
    entities.push({
      key: c.iso,
      names: { country: extra?.name ?? c.country },
      aliases: { country: extra?.aliases ?? [] },
      values: { pop2023: p, areaKm2: a },
      tags: ['un'],
    });
  }
  const dataset: Dataset & Record<string, unknown> = {
    id: 'countries',
    source:
      `The 193 UN member states. Population: "${src.popPage.title}" (UN World Population Prospects, 1 July 2023), ` +
      `revision ${src.popPage.revid}. Total area: "${src.areaPage.title}", revision ${src.areaPage.revid}. ` +
      `English Wikipedia, fetched ${src.fetchedOn}. NOT YET VERIFIED by a human.`,
    fields: { country: 'Country' },
    attributes: { pop2023: 'Population, 1 July 2023 (UN estimate)', areaKm2: 'Total area in km² (land and inland water)' },
    tagsInfo: { un: 'UN member state' },
    entities: entities.sort((x, y) => x.names.country.localeCompare(y.names.country)),
  };
  return { dataset, missing };
}
