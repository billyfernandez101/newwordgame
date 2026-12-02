import { describe, expect, it } from 'vitest';
import { normalize } from '../src/core/normalize';
import { levenshtein } from '../src/core/levenshtein';

describe('normalize', () => {
  it.each([
    ['Reykjavík', 'reykjavik'],
    ['Tórshavn', 'torshavn'],
    ['St. Paul', 'st paul'],
    ['George H. W. Bush', 'george h w bush'],
    ['  Salt   Lake  City ', 'salt lake city'],
    ['Wilkes-Barre', 'wilkes barre'],
    ["Coeur d'Alene", 'coeur d alene'],
    ['Coeur d’Alene', 'coeur d alene'], // curly apostrophe from phone keyboards
    ['Trinidad & Tobago', 'trinidad and tobago'],
    ['Bosnia&Herzegovina', 'bosnia and herzegovina'],
    ['The Hague', 'hague'],
    ['THE BAHAMAS', 'bahamas'],
    ['Washington, D.C.', 'washington d c'],
    ['NYC', 'nyc'],
  ])('%s → %s', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });

  it('only drops "the" as a whole leading word', () => {
    expect(normalize('Theodore Roosevelt')).toBe('theodore roosevelt');
    expect(normalize('the')).toBe('the');
    expect(normalize('Ca the')).toBe('ca the');
  });

  it('returns empty for blank or punctuation-only input', () => {
    expect(normalize('   ')).toBe('');
    expect(normalize('...')).toBe('');
  });
});

describe('levenshtein', () => {
  it('computes edit distance with an early cutoff', () => {
    expect(levenshtein('juneau', 'juneau')).toBe(0);
    expect(levenshtein('juneu', 'juneau')).toBe(1);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('kitten', 'sitting', 1)).toBe(2); // gave up: > max
    expect(levenshtein('a', 'abcdef', 2)).toBe(3);
  });
});
