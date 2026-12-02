import { describe, expect, it } from 'vitest';
import { buildCountries, parseTable } from '../scripts/countries/build';
import { createMatcher } from '../src/core/matcher';
import { BANK, DATASETS } from '../src/data/index';

describe('parseTable', () => {
  it('reads names and numbers, dropping footnotes and the mi² part', () => {
    const html = `<table class="wikitable sortable"><tr><th>Country</th><th>2022</th><th>2023</th></tr>
      <tr><td><a href="#">China</a><sup class="reference">[a]</sup></td><td>1,425,179,569</td><td>1,422,584,933</td></tr>
      <tr><td>Monaco[x]</td><td>2.0 (0.77)</td><td>2.0 (0.77)</td></tr></table>`;
    expect(parseTable(html, 0, 2)).toEqual([{ name: 'China', value: 1422584933 }, { name: 'Monaco', value: 2 }]);
  });
});

describe('buildCountries', () => {
  it('reports UN members it could not find', () => {
    const r = buildCountries({
      popRows: [{ name: 'India', value: 1 }], areaRows: [{ name: 'India', value: 2 }],
      popPage: { title: 'p', revid: 1 }, areaPage: { title: 'a', revid: 2 }, fetchedOn: '2026-12-02',
    });
    expect(r.dataset.entities.map((e) => e.key)).toEqual(['IN']);
    expect(r.missing.length).toBe(192 * 2);
  });
});

describe('countries dataset (built from Wikipedia)', () => {
  const ds = DATASETS.countries;
  const prompt = BANK.prompts.find((p) => p.id === 'country-pop-small')!;
  const m = createMatcher(prompt, ds, BANK.nearMissSets);

  it('has the 193 UN members', () => {
    expect(ds.entities).toHaveLength(193);
  });

  it('accepts common names, asks which Congo or Korea, and rejects non-members', () => {
    const name = (s: string) => { const r = m.match(s); return r.kind === 'valid' ? r.entity.names.country : r.kind; };
    expect(name('USA')).toBe('United States');
    expect(name('Ivory Coast')).toBe("Côte d'Ivoire");
    expect(name('Turkey')).toBe('Türkiye');
    expect(name('the Bahamas')).toBe('Bahamas');
    expect(m.match('Congo').kind).toBe('choose');
    expect(m.match('Korea').kind).toBe('choose');
    expect(m.match('Taiwan')).toMatchObject({ kind: 'nearMiss', message: 'Only UN member states count.' });
    expect(m.match('Vatican City')).toMatchObject({ kind: 'nearMiss' });
  });
});
