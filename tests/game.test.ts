import { describe, expect, it } from 'vitest';
import {
  advance, expireIfDue, isFinished, lockAnswer, phaseOf, showCurrent, startGame, toCompleted, currentPlay,
} from '../src/core/game';
import { createStore, migrate, type KeyValue } from '../src/core/storage';
import { TIERS } from '../src/config';

const score = { rank: 2, n: 48, tied: false, tier: TIERS.podium, points: 80 };
const T0 = 1_000_000;

describe('game deadlines', () => {
  it('stores deadline = shownAt + 3s + 20s and never resets it', () => {
    let g = startGame('2026-12-01', ['a', 'b']);
    g = showCurrent(g, T0);
    expect(currentPlay(g)).toMatchObject({ shownAt: T0, deadline: T0 + 23_000 });
    const again = showCurrent(g, T0 + 10_000); // a reload 10 s later
    expect(currentPlay(again).deadline).toBe(T0 + 23_000);
  });

  it('phases: reading → answering → expired', () => {
    const g = showCurrent(startGame('2026-12-01', ['a']), T0);
    const p = currentPlay(g);
    expect(phaseOf(p, T0 + 2_999)).toBe('reading');
    expect(phaseOf(p, T0 + 3_000)).toBe('answering');
    expect(phaseOf(p, T0 + 22_999)).toBe('answering');
    expect(phaseOf(p, T0 + 23_000)).toBe('expired');
  });

  it('cannot answer during the reading window or after the deadline', () => {
    const g = showCurrent(startGame('2026-12-01', ['a']), T0);
    expect(lockAnswer(g, { entityKey: 'ND', name: 'Bismarck' }, score, T0 + 1_000)).toBe(g);
    expect(lockAnswer(g, { entityKey: 'ND', name: 'Bismarck' }, score, T0 + 23_000)).toBe(g);
    const ok = lockAnswer(g, { entityKey: 'ND', name: 'Bismarck' }, score, T0 + 5_000);
    expect(currentPlay(ok).result).toMatchObject({ answer: 'Bismarck', points: 80, timedOut: false });
  });

  it('returning after the deadline scores 0', () => {
    const g = showCurrent(startGame('2026-12-01', ['a']), T0);
    expect(expireIfDue(g, 48, T0 + 22_000)).toBe(g);
    const late = expireIfDue(g, 48, T0 + 60 * 60_000);
    expect(currentPlay(late).result).toMatchObject({ points: 0, tierId: 'none', timedOut: true });
  });

  it('advances only after a prompt is resolved, and completes with the start date', () => {
    let g = showCurrent(startGame('2026-12-01', ['a', 'b']), T0);
    expect(advance(g)).toBe(g);
    g = lockAnswer(g, { entityKey: 'ND', name: 'Bismarck' }, score, T0 + 5_000);
    g = advance(g);
    expect(g.index).toBe(1);
    expect(currentPlay(g).shownAt).toBeUndefined(); // next prompt's clock hasn't started
    g = showCurrent(g, T0 + 90_000_000); // the next day, after midnight
    g = expireIfDue(g, 48, T0 + 90_100_000);
    expect(isFinished(g)).toBe(true);
    const done = toCompleted(g, T0 + 90_100_000);
    expect(done).toMatchObject({ date: '2026-12-01', total: 80, max: 200 });
  });
});

describe('storage', () => {
  const fakeKv = (): KeyValue & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    };
  };

  it('round-trips through one versioned key and recomputes stats', () => {
    const kv = fakeKv();
    const store = createStore(kv, false);
    const g = showCurrent(startGame('2026-12-01', ['a']), T0);
    store.save({ version: 1, current: g, completed: {}, stats: null }, '2026-12-01');
    expect([...kv.data.keys()]).toEqual(['uttermost:v1']);
    const loaded = store.load();
    expect(loaded.current).toEqual(g);
    expect(loaded.stats?.played).toBe(0);
  });

  it('dev mode uses a separate key and never touches real data', () => {
    const kv = fakeKv();
    createStore(kv, false).save({ version: 1, current: null, completed: {}, stats: null }, '2026-12-01');
    const before = kv.data.get('uttermost:v1');
    createStore(kv, true).save({ version: 1, current: startGame('2026-12-03', ['a']), completed: {}, stats: null }, '2026-12-01');
    expect(kv.data.get('uttermost:v1')).toBe(before);
    expect(kv.data.has('uttermost:dev')).toBe(true);
  });

  it('starts fresh on corrupt or unknown data', () => {
    const kv = fakeKv();
    kv.setItem('uttermost:v1', '{not json');
    expect(createStore(kv, false).load().completed).toEqual({});
    expect(migrate({ version: 99 }).version).toBe(1);
    expect(migrate(null).current).toBeNull();
  });
});
