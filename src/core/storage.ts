/**
 * One versioned localStorage key holding the game in progress, completed games by date,
 * and stats. Stats are recomputed from the completed games on every save, so they can
 * never drift out of sync.
 */
import { CONFIG } from '../config';
import type { DateStr } from './dates';
import type { CompletedGame, GameInProgress } from './game';
import { computeStats, type Stats } from './stats';

export interface SaveV1 {
  version: 1;
  current: GameInProgress | null;
  completed: Record<DateStr, CompletedGame>;
  stats: Stats | null;
}

export type Save = SaveV1;

export function emptySave(): Save {
  return { version: 1, current: null, completed: {}, stats: null };
}

/**
 * Migration hook. Each future version adds one step (v1 → v2, v2 → v3, ...).
 * Unknown or corrupt data starts fresh rather than crashing the game.
 */
export function migrate(raw: unknown): Save {
  if (!raw || typeof raw !== 'object') return emptySave();
  const data = raw as { version?: unknown };
  switch (data.version) {
    case 1: {
      const v1 = data as Partial<SaveV1>;
      return {
        version: 1,
        current: v1.current ?? null,
        completed: v1.completed && typeof v1.completed === 'object' ? v1.completed : {},
        stats: v1.stats ?? null,
      };
    }
    // case 2: return migrate(v1ToV2(data)) — add steps here.
    default:
      return emptySave();
  }
}

export interface Store {
  key: string;
  load(): Save;
  save(data: Save, today: DateStr): Save;
}

/** Minimal Storage interface so tests can pass a fake. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createStore(kv: KeyValue, dev: boolean): Store {
  const key = dev ? CONFIG.storage.devKey : CONFIG.storage.key;
  return {
    key,
    load() {
      try {
        const text = kv.getItem(key);
        return text ? migrate(JSON.parse(text)) : emptySave();
      } catch {
        return emptySave();
      }
    },
    save(data, today) {
      const withStats: Save = { ...data, stats: computeStats(data.completed, today) };
      try {
        kv.setItem(key, JSON.stringify(withStats));
      } catch {
        // Storage full or blocked (private mode): the game still works for this visit.
      }
      return withStats;
    },
  };
}
