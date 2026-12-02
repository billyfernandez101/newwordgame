/**
 * The daily game as plain data plus pure transitions. All time comes in as `now` (ms since epoch),
 * so the UI, reloads, and tests all see the same rules.
 *
 * Deadlines: when a prompt is first shown we store shownAt and deadline = shownAt + 3s + 20s.
 * They are never reset. Reloading or switching tabs gives no extra time.
 */
import { CONFIG, TIERS, type Tier } from '../config';
import type { DateStr } from './dates';
import type { Score } from './scoring';

export interface PromptPlay {
  promptId: string;
  shownAt?: number;
  deadline?: number;
  /** Set once the prompt is resolved (valid answer locked in, or time ran out). */
  result?: PromptResult;
}

export interface PromptResult {
  entityKey: string | null;
  /** Canonical name of the answer, for display without loading the dataset. */
  answer: string | null;
  rank: number;
  n: number;
  tied: boolean;
  tierId: Tier['id'];
  points: number;
  resolvedAt: number;
  timedOut: boolean;
}

export interface GameInProgress {
  /** The date the game was started. The game always belongs to this date. */
  date: DateStr;
  index: number;
  prompts: PromptPlay[];
}

export interface CompletedGame {
  date: DateStr;
  total: number;
  max: number;
  results: (PromptResult & { promptId: string })[];
  completedAt: number;
}

export type PromptPhase = 'unseen' | 'reading' | 'answering' | 'expired' | 'resolved';

export function startGame(date: DateStr, promptIds: string[]): GameInProgress {
  return { date, index: 0, prompts: promptIds.map((promptId) => ({ promptId })) };
}

export function currentPlay(game: GameInProgress): PromptPlay {
  return game.prompts[game.index];
}

/** Mark the current prompt as shown. Idempotent: an existing deadline is never changed. */
export function showCurrent(game: GameInProgress, now: number): GameInProgress {
  const play = currentPlay(game);
  if (play.shownAt !== undefined) return game;
  const { readingMs, answerMs } = CONFIG.timing;
  return replaceCurrent(game, { ...play, shownAt: now, deadline: now + readingMs + answerMs });
}

export function phaseOf(play: PromptPlay, now: number): PromptPhase {
  if (play.result) return 'resolved';
  if (play.shownAt === undefined || play.deadline === undefined) return 'unseen';
  if (now >= play.deadline) return 'expired';
  if (now < play.shownAt + CONFIG.timing.readingMs) return 'reading';
  return 'answering';
}

/** Lock in a valid answer. Ignored (returns the game unchanged) unless the prompt is in its answer window. */
export function lockAnswer(
  game: GameInProgress,
  answer: { entityKey: string; name: string },
  score: Score,
  now: number,
): GameInProgress {
  const play = currentPlay(game);
  if (phaseOf(play, now) !== 'answering') return game;
  return replaceCurrent(game, {
    ...play,
    result: {
      entityKey: answer.entityKey,
      answer: answer.name,
      rank: score.rank,
      n: score.n,
      tied: score.tied,
      tierId: score.tier.id,
      points: score.points,
      resolvedAt: now,
      timedOut: false,
    },
  });
}

/** Resolve the current prompt with 0 points if its deadline has passed. */
export function expireIfDue(game: GameInProgress, n: number, now: number): GameInProgress {
  const play = currentPlay(game);
  if (phaseOf(play, now) !== 'expired') return game;
  return replaceCurrent(game, {
    ...play,
    result: {
      entityKey: null, answer: null, rank: 0, n, tied: false,
      tierId: TIERS.none.id, points: 0, resolvedAt: now, timedOut: true,
    },
  });
}

export function isLastPrompt(game: GameInProgress): boolean {
  return game.index === game.prompts.length - 1;
}

export function isFinished(game: GameInProgress): boolean {
  return game.prompts.every((p) => p.result);
}

/** Move to the next prompt. Only allowed once the current one is resolved and it isn't the last. */
export function advance(game: GameInProgress): GameInProgress {
  if (!currentPlay(game).result || isLastPrompt(game)) return game;
  return { ...game, index: game.index + 1 };
}

export function toCompleted(game: GameInProgress, now: number): CompletedGame {
  const results = game.prompts.map((p) => ({ promptId: p.promptId, ...p.result! }));
  return {
    date: game.date,
    total: results.reduce((n, r) => n + r.points, 0),
    max: game.prompts.length * TIERS.record.points,
    results,
    completedAt: now,
  };
}

function replaceCurrent(game: GameInProgress, play: PromptPlay): GameInProgress {
  const prompts = [...game.prompts];
  prompts[game.index] = play;
  return { ...game, prompts };
}
