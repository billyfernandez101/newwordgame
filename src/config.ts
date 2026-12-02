/** Every tunable number in the game lives here. */

export interface Tier {
  id: 'record' | 'podium' | 'top' | 'upper' | 'board' | 'none';
  label: string;
  points: number;
  emoji: string;
}

export const TIERS = {
  record: { id: 'record', label: 'Record', points: 100, emoji: '🥇' },
  podium: { id: 'podium', label: 'Podium', points: 80, emoji: '🥈' },
  top: { id: 'top', label: 'Top tier', points: 50, emoji: '🟨' },
  upper: { id: 'upper', label: 'Upper half', points: 25, emoji: '🟦' },
  board: { id: 'board', label: 'On the board', points: 10, emoji: '⬜' },
  none: { id: 'none', label: 'No answer', points: 0, emoji: '❌' },
} as const satisfies Record<string, Tier>;

export const CONFIG = {
  appName: 'Uttermost',
  promptsPerDay: 5,

  /** Tier cutoffs. p = (rank − 1) / (N − 1). */
  scoring: {
    podiumMaxRank: 3,
    podiumMaxP: 0.05,
    topMaxP: 0.2,
    upperMaxP: 0.5,
  },

  timing: {
    readingMs: 3_000,
    answerMs: 20_000,
  },

  /** The reveal ladder always shows every answer ranked this high or better. The scheduler's spoiler rule uses the same number. */
  ladderTopRanks: 5,

  /** Fuzzy matching limits (the anti-autocorrect-abuse guard). */
  fuzzy: {
    minInputLength: 4,
    shortCandidateMaxLength: 5,
    shortMaxDistance: 1,
    longMaxDistance: 2,
  },

  /** Validation thresholds. */
  validation: {
    minValidAnswers: 8,
  },

  /**
   * Names that intentionally match several entities and open the "Which one?" chooser.
   * Normalized form. A dataset's `sharedSurnames` are added automatically.
   * Any other duplicate name/alias in a dataset fails validation.
   */
  sharedAliases: {
    us_presidents: ['george bush'],
    countries: ['congo', 'korea'],
  } as Record<string, string[]>,

  /** Tags that mean "a region". A prompt filtered by one of these must have `rulesDetail`. */
  regionTags: ['northeast', 'midwest', 'south', 'west'] as readonly string[],

  scheduler: {
    minSpacingDays: 7,
    repeatAfterDays: 180,
    warnWhenFutureDaysBelow: 14,
  },

  storage: {
    key: 'uttermost:v1',
    devKey: 'uttermost:dev',
    version: 1,
  },
} as const;

export const MAX_SCORE = CONFIG.promptsPerDay * TIERS.record.points;
