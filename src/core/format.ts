import type { Entity, Format, Value } from './types';
import { ageYearsDays, formatDateStr } from './dates';

const numberFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * Format an entity's value for display. `decimals` applies to lat/lon only
 * (the ladder raises it when two different values would otherwise look identical).
 */
export function formatValue(entity: Entity, attribute: string, format: Format, decimals = 2): string {
  const v: Value = entity.values[attribute];
  switch (format.type) {
    case 'lat': {
      const n = Number(v);
      return `${Math.abs(n).toFixed(decimals)}° ${n < 0 ? 'S' : 'N'}`;
    }
    case 'lon': {
      const n = Number(v);
      return `${Math.abs(n).toFixed(decimals)}° ${n > 0 ? 'E' : 'W'}`;
    }
    case 'date':
      return formatDateStr(String(v));
    case 'number': {
      const body = numberFmt.format(Number(v));
      return `${format.prefix ?? ''}${body}${format.unit ? ` ${format.unit}` : ''}`;
    }
    case 'ageDays': {
      if (!entity.birth || !entity.firstInauguration) {
        throw new Error(`Entity ${entity.key} needs birth and firstInauguration for the ageDays format`);
      }
      const { years, days } = ageYearsDays(entity.birth, entity.firstInauguration);
      return `${plural(years, 'year')}, ${plural(days, 'day')}`;
    }
  }
}
