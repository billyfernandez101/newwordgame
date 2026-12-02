import { CONFIG, TIERS, type Tier } from '../config';
import type { Entity } from './types';
import type { RankedAnswer } from './ranking';

const EPS = 1e-9;

/** Tier for rank r of N valid answers (spec "Scoring"). */
export function tierFor(rank: number, n: number): Tier {
  if (rank < 1 || n < 1 || rank > n) throw new Error(`Bad rank ${rank} of ${n}`);
  if (rank === 1) return TIERS.record;
  const p = (rank - 1) / (n - 1);
  const s = CONFIG.scoring;
  if (rank <= s.podiumMaxRank || p <= s.podiumMaxP + EPS) return TIERS.podium;
  if (p <= s.topMaxP + EPS) return TIERS.top;
  if (p <= s.upperMaxP + EPS) return TIERS.upper;
  return TIERS.board;
}

export interface Score {
  rank: number;
  n: number;
  tied: boolean;
  tier: Tier;
  points: number;
}

/** Score a locked-in entity against a prompt's ranked ladder. */
export function scoreEntity(ranked: RankedAnswer[], entity: Entity): Score {
  const row = ranked.find((r) => r.entity.key === entity.key);
  if (!row) throw new Error(`Entity ${entity.key} is not a valid answer for this prompt`);
  const tier = tierFor(row.rank, ranked.length);
  return { rank: row.rank, n: ranked.length, tied: row.tied, tier, points: tier.points };
}

export function noAnswerScore(n: number): Score {
  return { rank: 0, n, tied: false, tier: TIERS.none, points: 0 };
}
