import { describe, expect, it } from 'vitest';
import { createMatcher, type MatchResult } from '../src/core/matcher';
import { BANK, DATASETS } from '../src/data/index';

const matcherFor = (id: string) => {
  const p = BANK.prompts.find((x) => x.id === id)!;
  return createMatcher(p, DATASETS[p.dataset], BANK.nearMissSets);
};
const nameOf = (r: MatchResult, field = 'capital') =>
  r.kind === 'valid' || r.kind === 'excluded' ? r.entity.names[field] : undefined;

describe('matcher: exact match', () => {
  const m = matcherFor('cap-north-c');

  it('valid name locks in', () => {
    const r = m.match('Olympia');
    expect(r.kind).toBe('valid');
    expect(nameOf(r)).toBe('Olympia');
  });

  it('valid alias and normalization ("St. Paul", "SLC")', () => {
    expect(nameOf(m.match('St. Paul'))).toBe('Saint Paul');
    expect(nameOf(m.match('  slc '))).toBe('Salt Lake City');
  });

  it('excluded entity gets the prompt’s excludedMessage, not "invalid"', () => {
    const r = m.match('juneau');
    expect(r).toMatchObject({ kind: 'excluded', message: 'Juneau is outside the contiguous US.' });
  });

  it('excluded via includeTags filter (region prompt)', () => {
    expect(matcherFor('ne-cap-south').match('Annapolis')).toMatchObject({
      kind: 'excluded',
      message: "Annapolis isn't in the Northeast.",
    });
  });

  it('empty input does nothing', () => {
    expect(m.match('   ').kind).toBe('empty');
  });
});

describe('matcher: chooser', () => {
  const m = matcherFor('pres-young');

  it.each(['Roosevelt', 'roosevelt', 'Bush', 'George Bush', 'Adams', 'Johnson', 'Harrison'])(
    '"%s" opens a chooser with just the matching entities',
    (input) => {
      const r = m.match(input);
      expect(r.kind).toBe('choose');
      if (r.kind === 'choose') expect(r.entities).toHaveLength(2);
    },
  );

  it('the choice is treated as an exact match', () => {
    const r = m.match('Roosevelt');
    if (r.kind !== 'choose') throw new Error('expected chooser');
    expect(r.entities.map((e) => e.names.name)).toEqual(['Theodore Roosevelt', 'Franklin D. Roosevelt']);
    expect(m.choose(r.entities[0])).toMatchObject({ kind: 'valid' });
  });

  it('a full name does not open the chooser', () => {
    expect(m.match('Theodore Roosevelt').kind).toBe('valid');
    expect(m.match('TR').kind).toBe('valid');
    expect(m.match('george w. bush').kind).toBe('valid');
  });
});

describe('matcher: near-miss', () => {
  it('shows the set message with the canonical spelling', () => {
    const m = matcherFor('cap-north');
    expect(m.match('seattle')).toMatchObject({ kind: 'nearMiss', message: "Seattle isn't a state capital." });
    expect(m.match('st louis')).toMatchObject({ kind: 'nearMiss', message: "St. Louis isn't a state capital." });
  });

  it('works for messages without {answer}', () => {
    expect(matcherFor('join-early').match('Puerto Rico')).toMatchObject({
      kind: 'nearMiss',
      message: 'Only the 50 states count.',
    });
  });

  it('a real name in the answer field beats a near-miss in another field', () => {
    // "New York" is a near-miss on capital prompts but a real answer on state prompts.
    expect(matcherFor('cap-north').match('New York').kind).toBe('nearMiss');
    expect(matcherFor('ne-area-big').match('New York').kind).toBe('valid');
  });
});

describe('matcher: fuzzy', () => {
  const m = matcherFor('cap-north-c');

  it('suggests a close spelling but never auto-scores it', () => {
    const r = m.match('Olimpia');
    expect(r).toMatchObject({ kind: 'confirm', suggestion: 'Olympia' });
  });

  it('Yes → treated as an exact match (valid)', () => {
    const r = m.match('Olimpia');
    if (r.kind !== 'confirm') throw new Error('expected confirm');
    expect(nameOf(m.acceptSuggestion(r.target))).toBe('Olympia');
  });

  it('Yes → treated as an exact match (excluded)', () => {
    const r = m.match('Juneu');
    expect(r).toMatchObject({ kind: 'confirm', suggestion: 'Juneau' });
    if (r.kind !== 'confirm') throw new Error('expected confirm');
    expect(m.acceptSuggestion(r.target)).toMatchObject({ kind: 'excluded', message: 'Juneau is outside the contiguous US.' });
  });

  it('Yes → treated as an exact match (near-miss)', () => {
    const r = m.match('Seatle');
    expect(r).toMatchObject({ kind: 'confirm', suggestion: 'Seattle' });
    if (r.kind !== 'confirm') throw new Error('expected confirm');
    expect(m.acceptSuggestion(r.target)).toMatchObject({ kind: 'nearMiss', message: "Seattle isn't a state capital." });
  });

  it('Yes → shared surname opens the chooser', () => {
    const p = matcherFor('pres-young');
    const r = p.match('Rosevelt');
    expect(r).toMatchObject({ kind: 'confirm', suggestion: 'Roosevelt' });
    if (r.kind !== 'confirm') throw new Error('expected confirm');
    expect(p.acceptSuggestion(r.target).kind).toBe('choose');
  });

  it('No → nothing is locked in; the matcher keeps no state and the next guess works', () => {
    expect(m.match('Olimpia').kind).toBe('confirm');
    // Declining is a UI action that just returns to the input; the next submission matches normally.
    expect(m.match('Bismarck').kind).toBe('valid');
    expect(m.match('Olimpia').kind).toBe('confirm');
  });

  it('suggests the canonical name when the typo is of an alias', () => {
    expect(matcherFor('pres-young').match('Teddy Rosevelt')).toMatchObject({ kind: 'confirm', suggestion: 'Theodore Roosevelt' });
  });

  it('treats "Washington DC" and "Washington D.C." as one near-miss', () => {
    expect(m.match('Washingtn DC')).toMatchObject({ kind: 'confirm' });
  });

  describe('tight limits (anti-autocorrect-abuse guard)', () => {
    it('needs at least 4 characters', () => {
      expect(m.match('Sal').kind).toBe('invalid'); // would be close to "slc"/"salem" otherwise
    });
    it('needs the same first letter', () => {
      expect(m.match('Klympia').kind).toBe('invalid');
    });
    it('allows distance 1 for candidates of 5 characters or fewer', () => {
      expect(m.match('Dovr')).toMatchObject({ kind: 'confirm', suggestion: 'Dover' });
      expect(m.match('Dvoer').kind).toBe('invalid'); // distance 2 from a 5-letter name
    });
    it('allows distance 2 for longer candidates, not 3', () => {
      expect(m.match('Sacramentoo')).toMatchObject({ kind: 'confirm', suggestion: 'Sacramento' });
      expect(m.match('Sacrmnto')).toMatchObject({ kind: 'confirm' }); // distance 2
      expect(m.match('Scrmnto').kind).toBe('invalid'); // distance 3
    });
    it('needs exactly one entity in range', () => {
      // "thurium" is one edit from both thulium and thorium.
      expect(matcherFor('elem-heavy').match('Thurium').kind).toBe('invalid');
    });
  });
});

describe('matcher: invalid', () => {
  it('anything else is "Not a valid answer for this prompt."', () => {
    const m = matcherFor('cap-north');
    expect(m.match('Paris')).toEqual({ kind: 'invalid', message: 'Not a valid answer for this prompt.' });
    expect(m.match('Washington')).toMatchObject({ kind: 'invalid' }); // a state, not a capital
  });

  it('element symbols are not names', () => {
    expect(matcherFor('elem-heavy').match('Og').kind).toBe('invalid');
  });
});

describe('matcher: no message reveals an answer the player did not type', () => {
  it('excluded and near-miss messages only name what was matched', () => {
    const m = matcherFor('cap-north-c');
    const r = m.match('Juneau');
    if (r.kind !== 'excluded') throw new Error('expected excluded');
    expect(r.message).not.toMatch(/Olympia|Bismarck/);
    expect(m.match('xyzzy')).toMatchObject({ message: 'Not a valid answer for this prompt.' });
  });
});
