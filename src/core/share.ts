import { CONFIG, TIERS } from '../config';
import { formatDateStr } from './dates';
import type { CompletedGame } from './game';

/**
 * Uttermost Dec 4, 2026: 340/500
 * 🥇🥈🟨⬜🥇
 */
export function shareText(game: CompletedGame): string {
  const emoji = game.results.map((r) => Object.values(TIERS).find((t) => t.id === r.tierId)?.emoji ?? TIERS.none.emoji);
  return `${CONFIG.appName} ${formatDateStr(game.date)}: ${game.total}/${game.max}\n${emoji.join('')}`;
}
