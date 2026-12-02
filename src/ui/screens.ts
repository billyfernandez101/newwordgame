/** Start, no-game, and results screens. */
import { TIERS } from '../config';
import { formatDateStr, type DateStr } from '../core/dates';
import type { CompletedGame } from '../core/game';
import type { Stats } from '../core/stats';
import { shareText } from '../core/share';
import { esc } from './dom';
import { entityByKey, getPrompt, record, valueText } from './lookup';
import { countdownText } from './countdown';

const TIER_LIST = Object.values(TIERS);
const tierOf = (id: string) => TIER_LIST.find((t) => t.id === id)!;

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function statsHtml(s: Stats): string {
  const item = (label: string, value: string | number) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<dl class="stats">
      ${item('Played', s.played)}
      ${item('Current streak', s.currentStreak)}
      ${item('Best streak', s.bestStreak)}
      ${item('Average', s.averageScore ?? '–')}
      ${item('Best', s.bestScore ?? '–')}
    </dl>`;
}

/** Tier distribution: one series, so no legend; it's a real table, so it doubles as the table view. */
function tierChartHtml(s: Stats): string {
  const total = TIER_LIST.reduce((n, t) => n + s.tierCounts[t.id], 0);
  if (!total) return '';
  const max = Math.max(...TIER_LIST.map((t) => s.tierCounts[t.id]));
  const rows = TIER_LIST.map((t) => {
    const n = s.tierCounts[t.id];
    const pct = Math.round((n / total) * 100);
    const width = max ? (n / max) * 100 : 0;
    return `<tr title="${esc(t.label)}: ${plural(n, 'answer')} (${pct}%)">
        <th scope="row"><span class="tier-emoji" aria-hidden="true">${t.emoji}</span> ${esc(t.label)}</th>
        <td><span class="bar-wrap"><span class="bar" style="width:${width}%"></span><span class="bar-count">${n}</span></span></td>
      </tr>`;
  }).join('');
  return `<figure class="tier-chart">
      <figcaption>Where your answers landed (${plural(total, 'prompt')})</figcaption>
      <table><tbody>${rows}</tbody></table>
    </figure>`;
}

export function renderStart({ date, stats, count }: { date: DateStr; stats: Stats; count: number }): string {
  return `<section class="start">
      <h1 tabindex="-1">Uttermost</h1>
      <p class="date">${esc(formatDateStr(date))}</p>
      <div class="tape" aria-hidden="true"></div>
      <p class="how">${count} prompts. Name the most extreme answer you can. You get 3 seconds to read, then 20 to answer.</p>
      <p class="streak">Current streak: <strong>${plural(stats.currentStreak, 'day')}</strong></p>
      <button type="button" class="primary big" data-action="start">Start</button>
    </section>`;
}

export function renderNoGame({ date, stats }: { date: DateStr; stats: Stats }): string {
  return `<section class="no-game">
      <h1 tabindex="-1">Uttermost</h1>
      <p class="date">${esc(formatDateStr(date))}</p>
      <div class="tape" aria-hidden="true"></div>
      <p class="notice">No game scheduled today.</p>
      <h2>Stats</h2>
      ${statsHtml(stats)}
      ${tierChartHtml(stats)}
    </section>`;
}

export function renderResults({ game, stats }: { game: CompletedGame; stats: Stats; today: DateStr }): string {
  const rows = game.results
    .map((r) => {
      const p = getPrompt(r.promptId);
      if (!p) return '';
      const tier = tierOf(r.tierId);
      const rec = record(p);
      const e = r.entityKey ? entityByKey(p, r.entityKey) : undefined;
      const yours = e
        ? `${esc(r.answer)} · ${esc(valueText(p, e))} · <strong>${esc(tier.label)}</strong>, ${r.points}`
        : 'Time ran out, 0';
      return `<li>
          <span class="r-emoji" aria-hidden="true">${tier.emoji}</span>
          <div>
            <p class="r-prompt">${esc(p.text)} <span class="rules">${esc(p.rules)}</span></p>
            <p class="r-yours">${yours}</p>
            <p class="r-record">Record: ${esc(rec.name)} · ${esc(valueText(p, rec.entity))}</p>
          </div>
        </li>`;
    })
    .join('');
  return `<section class="results">
      <h1 tabindex="-1">${esc(formatDateStr(game.date))}</h1>
      <p class="total"><span class="total-num">${game.total}</span><span class="total-max">/${game.max}</span></p>
      <p class="emoji-row" aria-hidden="true">${game.results.map((r) => tierOf(r.tierId).emoji).join('')}</p>
      <div class="share">
        <button type="button" class="primary" data-action="share">Share result</button>
        <p class="message" data-share-msg role="status" aria-live="polite"></p>
        <textarea class="share-fallback" data-share-fallback readonly rows="2" hidden aria-label="Result text to copy"></textarea>
      </div>
      <ol class="result-list">${rows}</ol>
      <h2>Stats</h2>
      ${statsHtml(stats)}
      ${tierChartHtml(stats)}
      <p class="next-game">Next game in <span data-countdown>${countdownText()}</span></p>
    </section>`;
}

/** Copy the share text. Falls back to a selectable box when the clipboard isn't available. */
export function wireShare(root: HTMLElement, game: CompletedGame): void {
  const btn = root.querySelector<HTMLButtonElement>('[data-action=share]');
  const msg = root.querySelector<HTMLElement>('[data-share-msg]');
  const box = root.querySelector<HTMLTextAreaElement>('[data-share-fallback]');
  if (!btn || !msg || !box) return;
  const text = shareText(game);
  const say = (s: string) => {
    msg.textContent = '';
    requestAnimationFrame(() => (msg.textContent = s));
  };
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      say('Copied to clipboard.');
      return;
    } catch {
      // Clipboard API missing or blocked: try the old way, then show the text.
    }
    box.value = text;
    box.hidden = false;
    box.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    say(ok ? 'Copied to clipboard.' : 'Copy the text below.');
  });
}
