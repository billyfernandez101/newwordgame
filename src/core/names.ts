import type { Dataset, Entity } from './types';
import { normalize } from './normalize';

/**
 * normalized string → every entity it names, for one answer field.
 * Covers names, aliases, and the dataset's `sharedSurnames` (which map to several entities on purpose).
 */
export type NameIndex = Map<string, Entity[]>;

export function buildNameIndex(dataset: Dataset, field: string): NameIndex {
  const index: NameIndex = new Map();
  const add = (raw: string, entity: Entity) => {
    const key = normalize(raw);
    if (!key) return;
    const list = index.get(key) ?? [];
    if (!list.includes(entity)) list.push(entity);
    index.set(key, list);
  };
  for (const e of dataset.entities) {
    const name = e.names[field];
    if (name) add(name, e);
    for (const alias of e.aliases?.[field] ?? []) add(alias, e);
  }
  for (const surname of dataset.sharedSurnames ?? []) {
    for (const e of dataset.entities) {
      if (e.surname && normalize(e.surname) === normalize(surname)) add(surname, e);
    }
  }
  return index;
}

/** Normalized strings that name more than one entity. */
export function sharedNames(index: NameIndex): [string, Entity[]][] {
  return [...index].filter(([, list]) => list.length > 1).sort(([a], [b]) => a.localeCompare(b));
}
