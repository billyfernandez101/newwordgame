import { describe, expect, it } from 'vitest';
import { BANK, DATASETS } from '../src/data/index';
import { validateBank } from '../src/core/validate';
import type { PromptBank } from '../src/core/types';

const clone = <T>(x: T): T => structuredClone(x);
const promptErrors = (bank: PromptBank, id: string) =>
  validateBank(bank, DATASETS).prompts.find((p) => p.id === id)!.errors.join('\n');

describe('validateBank', () => {
  it('passes the shipped data', () => {
    const r = validateBank(BANK, DATASETS);
    expect(r.errorCount).toBe(0);
    expect(r.mutualSpoilers).toEqual([]);
  });

  it('catches a wrong expectedRecord', () => {
    const bank = clone(BANK);
    bank.prompts.find((p) => p.id === 'cap-north')!.expectedRecord = 'Olympia';
    expect(promptErrors(bank, 'cap-north')).toMatch(/computed record is "Juneau"/);
  });

  it('catches a wrong validAnswers count', () => {
    const bank = clone(BANK);
    bank.prompts.find((p) => p.id === 'cap-north-c')!.validAnswers = 50;
    expect(promptErrors(bank, 'cap-north-c')).toMatch(/48 pass the filter/);
  });

  it('catches a tie at rank 1', () => {
    const datasets = clone(DATASETS);
    datasets.us_states.entities.find((e) => e.key === 'WY')!.values.capElevFt = 6998;
    const r = validateBank(BANK, datasets).prompts.find((p) => p.id === 'cap-high')!;
    expect(r.errors.join()).toMatch(/record is tied: Cheyenne, Santa Fe/);
  });

  it('requires rulesDetail on region prompts', () => {
    const bank = clone(BANK);
    delete bank.prompts.find((p) => p.id === 'ne-cap-south')!.rulesDetail;
    expect(promptErrors(bank, 'ne-cap-south')).toMatch(/rulesDetail/);
  });

  it('catches a near-miss that shadows a real answer in the same field', () => {
    const bank = clone(BANK);
    bank.nearMissSets.not_a_capital.answers.push('Saint Paul');
    expect(promptErrors(bank, 'cap-north')).toMatch(/near-miss "Saint Paul"/);
  });

  it('allows a near-miss that only matches a different field (New York on capital prompts)', () => {
    expect(promptErrors(BANK, 'cap-north')).toBe('');
  });

  it('fails on an accidental shared alias but lists intentional ones', () => {
    const ok = validateBank(BANK, DATASETS);
    expect(ok.sharedNames.map((s) => s.name)).toContain('george bush');
    const datasets = clone(DATASETS);
    datasets.us_presidents.entities.find((e) => e.key === '2')!.aliases.name.push('jefferson');
    const r = validateBank(BANK, datasets);
    expect(r.datasetErrors.join()).toMatch(/"jefferson" names several entities/);
  });

  it('fails on mutual spoilers', () => {
    const bank = clone(BANK);
    // Same ladder twice with different records listed: each shows the other's record.
    const a = clone(bank.prompts.find((p) => p.id === 'cap-north-c')!);
    a.id = 'dup-a';
    const b = clone(a);
    b.id = 'dup-b';
    bank.prompts.push(a, b);
    const r = validateBank(bank, DATASETS);
    expect(r.mutualSpoilers).toContainEqual(['dup-a', 'dup-b']);
  });

  it('rejects unknown filter tags (typos)', () => {
    const bank = clone(BANK);
    bank.prompts.find((p) => p.id === 'mw-cap-east')!.filter = { includeTags: ['midwset'] };
    expect(promptErrors(bank, 'mw-cap-east')).toMatch(/filter tag "midwset"/);
  });
});
