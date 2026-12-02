/** Pure parts of the world-capitals build: turn the curated list + Wikipedia API answers into a dataset. */
import type { Dataset, Entity } from '../../src/core/types';
import { COUNTRIES, SHARED, type CapitalSpec, type CountrySpec } from './capitals';

/** What the Wikipedia API told us about one article. */
export interface WikiCoords {
  title: string; // final title after redirects
  lat: number;
  lon: number;
  revid: number;
  /** 'api' = the article's primary coordinates (GeoData); 'page' = the coordinates displayed on the rendered article. */
  via?: 'api' | 'page';
}

/**
 * Coordinates displayed on a rendered article: the first {{coord}} output (`<span class="geo">lat; lon</span>`),
 * which is the infobox/title coordinate. Used only when the API has no primary coordinates.
 */
export function parseGeoFromHtml(html: string): { lat: number; lon: number } | null {
  const m = /<span class="geo">\s*(-?\d+(?:\.\d+)?)\s*;\s*(-?\d+(?:\.\d+)?)\s*<\/span>/.exec(html);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

/** Wikipedia API (formatversion=2) response, the parts we read. */
export interface WikiApiResponse {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: { title: string; missing?: boolean; lastrevid?: number; coordinates?: { lat: number; lon: number; primary?: boolean }[] }[];
  };
}

/** Map each requested title to its coordinates, following normalization and redirects. */
export function parseWikiResponse(requested: string[], res: WikiApiResponse): Map<string, WikiCoords | null> {
  const q = res.query ?? {};
  const norm = new Map((q.normalized ?? []).map((n) => [n.from, n.to]));
  const redir = new Map((q.redirects ?? []).map((r) => [r.from, r.to]));
  const pages = new Map((q.pages ?? []).map((p) => [p.title, p]));
  const out = new Map<string, WikiCoords | null>();
  for (const t of requested) {
    let title = norm.get(t) ?? t;
    title = redir.get(title) ?? title;
    const page = pages.get(title);
    const co = page?.coordinates?.find((c) => c.primary !== false) ?? page?.coordinates?.[0];
    out.set(t, page && !page.missing && co ? { title, lat: co.lat, lon: co.lon, revid: page.lastrevid ?? 0, via: 'api' } : null);
  }
  return out;
}

export function allWikiTitles(): string[] {
  return [...new Set([...COUNTRIES.flatMap((c) => c.capitals.map((x) => x.wiki)), ...SHARED.map((s) => s.capital.wiki)])];
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export interface BuildResult {
  dataset: Dataset;
  missing: string[];
  notes: string[];
}

export function buildDataset(coords: Map<string, WikiCoords | null>, fetchedOn: string): BuildResult {
  const missing: string[] = [];
  const notes: string[] = [];
  const entities: (Entity & Record<string, unknown>)[] = [];
  const byIso = new Map(COUNTRIES.map((c) => [c.iso, c]));

  const make = (cap: CapitalSpec, countries: CountrySpec[]): void => {
    const co = coords.get(cap.wiki);
    if (!co) {
      missing.push(`${cap.name} (${cap.wiki})`);
      return;
    }
    const tags = [...countries.map((c) => `country:${c.iso}`), ...new Set(countries.map((c) => c.status))];
    if (cap.role) {
      tags.push('multi-capital');
      notes.push(`${countries.map((c) => c.country).join(' / ')}: ${cap.name} (${cap.role})`);
    }
    entities.push({
      key: `${countries.map((c) => c.iso).join('-')}-${slug(cap.name)}`,
      names: { capital: cap.name },
      aliases: { capital: cap.aliases ?? [] },
      values: { lat: round4(co.lat), lon: round4(co.lon) },
      tags,
      countries: countries.map((c) => c.country),
      ...(cap.role ? { role: cap.role } : {}),
      wikipedia: { title: co.title, revid: co.revid, ...(co.via === 'page' ? { coordinatesFrom: 'rendered page' } : {}) },
    });
  };

  for (const country of COUNTRIES) for (const cap of country.capitals) make(cap, [country]);
  for (const s of SHARED) make(s.capital, s.isos.map((iso) => byIso.get(iso)!));

  const dataset: Dataset & Record<string, unknown> = {
    id: 'world_capitals',
    source:
      `Capital coordinates from each city's English Wikipedia article (primary coordinates via the MediaWiki API), ` +
      `fetched ${fetchedOn}; the revision id is stored per entity. Capital choices are curated in ` +
      `scripts/world-capitals/capitals.ts. NOT YET VERIFIED by a human.`,
    fields: { capital: 'Capital city' },
    attributes: { lat: 'Latitude (decimal degrees, + = north)', lon: 'Longitude (decimal degrees, − = west)' },
    tagsInfo: {
      'country:XX': 'ISO 3166-1 alpha-2 code of the country (or countries) this is a capital of',
      un: 'Capital of a UN member state',
      observer: 'Capital of a UN observer state (Vatican City, Palestine)',
      'multi-capital': 'One of several capitals of its country',
    },
    entities: entities.sort((a, b) => a.names.capital.localeCompare(b.names.capital)),
  };
  return { dataset, missing, notes };
}

/** Coverage checks on the curated list itself (no network needed). */
export function checkCuratedList(): string[] {
  const problems: string[] = [];
  const unCount = COUNTRIES.filter((c) => c.status === 'un').length;
  if (unCount !== 193) problems.push(`expected 193 UN members, found ${unCount}`);
  const isos = COUNTRIES.map((c) => c.iso);
  const dupIso = isos.filter((x, i) => isos.indexOf(x) !== i);
  if (dupIso.length) problems.push(`duplicate ISO codes: ${dupIso.join(', ')}`);
  const sharedIsos = new Set(SHARED.flatMap((s) => s.isos));
  for (const c of COUNTRIES) {
    if (!c.capitals.length && !sharedIsos.has(c.iso)) problems.push(`${c.country} has no capital`);
  }
  for (const iso of sharedIsos) if (!isos.includes(iso)) problems.push(`shared capital names unknown country ${iso}`);
  return problems;
}
