/**
 * World-capitals build, tested without the network. Coordinates here are FIXTURE values
 * (only Reykjavík and Wellington are set realistically, so the record checks are meaningful);
 * the real file comes from Wikipedia via `npm run build:world-capitals`.
 */
import { describe, expect, it } from 'vitest';
import { allWikiTitles, buildDataset, checkCuratedList, parseGeoFromHtml, parseWikiResponse, type WikiCoords } from '../scripts/world-capitals/build';
import { NEAR_MISS_SETS, worldCapitalPrompts } from '../scripts/world-capitals/prompts';
import { validateBank } from '../src/core/validate';
import { createMatcher } from '../src/core/matcher';
import type { PromptBank } from '../src/core/types';

const FIXTURE: Record<string, [number, number]> = { 'Reykjavík': [64.1475, -21.935], Wellington: [-41.2889, 174.7772], Helsinki: [60.17, 24.94], Canberra: [-35.29, 149.13] };
const fixtureCoords = () => {
  const m = new Map<string, WikiCoords | null>();
  allWikiTitles().forEach((t, i) => {
    const [lat, lon] = FIXTURE[t] ?? [((i * 7) % 95) - 40, 0]; // stays between -40 and 54: never beats the records
    m.set(t, { title: t, lat, lon, revid: 1 });
  });
  return m;
};

describe('curated capital list', () => {
  it('covers all 193 UN members plus Vatican City and Palestine, no duplicates', () => {
    expect(checkCuratedList()).toEqual([]);
  });
});

describe('parseWikiResponse', () => {
  it('follows normalization and redirects, and reports missing coordinates', () => {
    const res = {
      query: {
        normalized: [{ from: 'kyiv', to: 'Kyiv' }],
        redirects: [{ from: 'Nur-Sultan', to: 'Astana' }],
        pages: [
          { title: 'Kyiv', lastrevid: 11, coordinates: [{ lat: 50.45, lon: 30.52, primary: true }] },
          { title: 'Astana', lastrevid: 12, coordinates: [{ lat: 51.17, lon: 71.43, primary: true }] },
          { title: 'Nowhere', missing: true },
        ],
      },
    };
    const out = parseWikiResponse(['kyiv', 'Nur-Sultan', 'Nowhere'], res);
    expect(out.get('kyiv')).toEqual({ title: 'Kyiv', lat: 50.45, lon: 30.52, revid: 11, via: 'api' });
    expect(out.get('Nur-Sultan')?.title).toBe('Astana');
    expect(out.get('Nowhere')).toBeNull();
  });
});

describe('buildDataset (fixture coordinates)', () => {
  const { dataset, missing, notes } = buildDataset(fixtureCoords(), '2026-12-01');

  it('makes one entity per capital, Jerusalem once for Israel and Palestine', () => {
    expect(missing).toEqual([]);
    expect(dataset.entities).toHaveLength(204); // 193 + Vatican City + 10 extra capitals (Ramallah pending a source)
    const jlm = dataset.entities.filter((e) => e.names.capital === 'Jerusalem');
    expect(jlm).toHaveLength(1);
    expect(jlm[0].tags).toEqual(expect.arrayContaining(['country:IL', 'country:PS', 'un', 'observer']));
    expect(notes.join('\n')).toMatch(/Bolivia: La Paz \(seat of government\)/);
  });

  it('passes the validator with the wcap prompts, including the near-miss collision check', () => {
    const bank: PromptBank = { nearMissSets: NEAR_MISS_SETS, prompts: worldCapitalPrompts(dataset.entities.length) };
    const r = validateBank(bank, { world_capitals: dataset });
    expect(r.prompts.flatMap((p) => p.errors)).toEqual([]);
    expect(r.datasetErrors).toEqual([]);
    expect(r.prompts.map((p) => p.top[0].name)).toEqual(['Reykjavík', 'Wellington']);
    expect(r.prompts.every((p) => !p.verified)).toBe(true);
  });

  it('matches common spellings and gives the spec’s near-miss messages', () => {
    const [north] = worldCapitalPrompts(dataset.entities.length);
    const m = createMatcher(north, dataset, NEAR_MISS_SETS);
    const name = (s: string) => { const r = m.match(s); return r.kind === 'valid' ? r.entity.names.capital : r.kind; };
    expect(name('Reykjavik')).toBe('Reykjavík');
    expect(name('Kiev')).toBe('Kyiv');
    expect(name('Washington DC')).toBe('Washington, D.C.');
    expect(name('the hague')).toBe('The Hague');
    expect(name('Den Haag')).toBe('The Hague');
    expect(name('St Johns')).toBe("St. John's");
    expect(name('Nukualofa')).toBe("Nuku'alofa");
    expect(m.match('Nuuk')).toMatchObject({ kind: 'nearMiss', message: "Greenland isn't an independent country." });
    expect(m.match('Torshavn')).toMatchObject({ kind: 'nearMiss', message: "The Faroe Islands aren't an independent country." });
    expect(m.match('Stanley')).toMatchObject({ kind: 'nearMiss', message: "The Falklands aren't an independent country." });
    expect(m.match('Longyearbyen')).toMatchObject({ kind: 'nearMiss', message: "That isn't a national capital." });
    expect(m.match('Kingstn').kind).toBe('invalid'); // Kingston and Kingstown are both in range: no suggestion
  });
});

describe('parseGeoFromHtml', () => {
  it('reads the first displayed coordinate', () => {
    const html = '<span class="geo-dec">31.9°N 35.2°E</span><span class="geo">31.9; 35.2</span> … <span class="geo">1; 2</span>';
    expect(parseGeoFromHtml(html)).toEqual({ lat: 31.9, lon: 35.2 });
    expect(parseGeoFromHtml('<p>no coordinates</p>')).toBeNull();
  });
});
