import { describe, expect, it } from 'vitest';
import { formatValue } from '../src/core/format';
import { ageYearsDays, daysBetween } from '../src/core/dates';
import { DATASETS } from '../src/data/index';
import type { Entity } from '../src/core/types';

const e = (values: Entity['values'], extra: Partial<Entity> = {}): Entity => ({
  key: 'x', names: {}, aliases: {}, values, tags: [], ...extra,
});

describe('formatValue', () => {
  it('formats lat/lon with hemispheres', () => {
    expect(formatValue(e({ v: 47.0378 }), 'v', { type: 'lat' })).toBe('47.04° N');
    expect(formatValue(e({ v: -41.2865 }), 'v', { type: 'lat' })).toBe('41.29° S');
    expect(formatValue(e({ v: -122.9008 }), 'v', { type: 'lon' })).toBe('122.90° W');
    expect(formatValue(e({ v: 2.35 }), 'v', { type: 'lon' })).toBe('2.35° E');
    expect(formatValue(e({ v: 39.1581 }), 'v', { type: 'lat' }, 3)).toBe('39.158° N');
  });
  it('formats dates', () => {
    expect(formatValue(e({ v: '1959-08-21' }), 'v', { type: 'date' })).toBe('Aug 21, 1959');
  });
  it('formats numbers with prefix and unit', () => {
    expect(formatValue(e({ v: 1608139 }), 'v', { type: 'number', unit: 'people' })).toBe('1,608,139 people');
    expect(formatValue(e({ v: 118 }), 'v', { type: 'number', prefix: 'Atomic number ' })).toBe('Atomic number 118');
  });
  it('formats ageDays from the dataset dates, not by dividing by 365', () => {
    const tr = DATASETS.us_presidents.entities.find((p) => p.names.name === 'Theodore Roosevelt')!;
    expect(formatValue(tr, 'ageDays', { type: 'ageDays' })).toBe('42 years, 322 days');
  });
  it('handles a Feb 29 birthday', () => {
    expect(ageYearsDays('2000-02-29', '2001-03-01')).toEqual({ years: 1, days: 1 });
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });
});
