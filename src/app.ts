/**
 * App controller: decides which screen to show and owns the save. Screens render into #app.
 *
 * Routing, in order:
 *   1. A game in progress (even one started on an earlier date) → resume it.
 *   2. Today's game is completed → results.
 *   3. Today has a scheduled game → start screen.
 *   4. Otherwise → "No game scheduled today" with stats.
 */
import { SCHEDULE } from './data/index';
import { CONFIG } from './config';
import { formatDateStr, localDateStr, type DateStr } from './core/dates';
import { createStore, type Save, type Store } from './core/storage';
import { computeStats } from './core/stats';
import {
  advance, currentPlay, expireIfDue, isFinished, isLastPrompt, lockAnswer, phaseOf, showCurrent, startGame,
  toCompleted, type GameInProgress,
} from './core/game';
import { scoreEntity } from './core/scoring';
import type { Entity } from './core/types';
import { getPrompt, ranked } from './ui/lookup';
import { animateReveal, renderPrompt, renderReveal } from './ui/play';
import { renderNoGame, renderResults, renderStart, wireShare } from './ui/screens';
import { esc } from './ui/dom';
import { countdownText } from './ui/countdown';

export interface AppContext {
  dev: { day: DateStr } | null;
  today(): DateStr;
  save(): Save;
}

export class App {
  private store: Store;
  private data: Save;
  private teardown: (() => void) | null = null;
  private lastRouteDay: DateStr;

  constructor(private root: HTMLElement, private ctx: { dev: { day: DateStr } | null }) {
    this.store = createStore(window.localStorage, !!ctx.dev);
    this.data = this.store.load();
    this.lastRouteDay = this.today();
    // Re-route when the day changes while the tab sits open (midnight), but never mid-prompt.
    const recheck = () => {
      if (this.today() !== this.lastRouteDay && !this.data.current) this.route();
    };
    document.addEventListener('visibilitychange', recheck);
    window.setInterval(recheck, 30_000);
  }

  today(): DateStr {
    return this.ctx.dev?.day ?? localDateStr();
  }

  private persist(): void {
    this.data = this.store.save(this.data, this.today());
  }

  private mount(html: string, after?: (root: HTMLElement) => (() => void) | void, opts: { brand?: boolean; title?: string } = {}): void {
    this.teardown?.();
    this.teardown = null;
    const brand = opts.brand === false ? '' : `<div class="brand"><span class="rod-icon" aria-hidden="true"></span>${esc(CONFIG.appName)}</div>`;
    this.root.innerHTML = this.devBanner() + brand + html;
    document.title = opts.title ? `${opts.title} · ${CONFIG.appName}` : CONFIG.appName;
    this.wireDevBanner();
    const cleanup = after?.(this.root);
    if (cleanup) this.teardown = cleanup;
    // Move focus to the new screen's heading for screen readers, unless a screen focused something itself.
    if (!this.root.contains(document.activeElement) || document.activeElement === document.body) {
      this.root.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true });
    }
  }

  route(): void {
    this.lastRouteDay = this.today();
    const today = this.today();
    let game = this.data.current;
    // Dev previews always show the requested day; a preview game from another day is dropped.
    if (game && this.ctx.dev && game.date !== this.ctx.dev.day) {
      this.data.current = game = null;
      this.persist();
    }
    if (game) {
      if (game.prompts.every((p) => getPrompt(p.promptId))) return this.showGame();
      // The prompt bank changed under a saved game (should never happen in production): drop it.
      this.data.current = null;
      this.persist();
    }
    if (this.data.completed[today]) return this.showResults(today);
    if (SCHEDULE[today]?.length) return this.showStart(today);
    this.showNoGame(today);
  }

  private stats() {
    return computeStats(this.data.completed, this.today());
  }

  private showStart(today: DateStr): void {
    this.mount(renderStart({ date: today, stats: this.stats(), count: SCHEDULE[today].length }), (root) => {
      root.querySelector('[data-action=start]')?.addEventListener('click', () => {
        this.data.current = startGame(today, SCHEDULE[today]);
        this.persist();
        this.showGame();
      });
    }, { brand: false });
  }

  private showNoGame(today: DateStr): void {
    this.mount(renderNoGame({ date: today, stats: this.stats() }), undefined, { brand: false });
  }

  private showResults(date: DateStr): void {
    const game = this.data.completed[date];
    this.mount(renderResults({ game, stats: this.stats(), today: this.today() }), (root) => {
      wireShare(root, game);
      const timer = window.setInterval(() => {
        const el = root.querySelector('[data-countdown]');
        if (el) el.textContent = countdownText();
        if (this.today() !== this.lastRouteDay) this.route();
      }, 1000);
      return () => window.clearInterval(timer);
    }, { title: `Results ${formatDateStr(date)}` });
  }

  private showGame(): void {
    let game = this.data.current!;
    const now = Date.now();
    const play = currentPlay(game);
    const prompt = getPrompt(play.promptId)!;

    if (phaseOf(play, now) === 'unseen') {
      game = showCurrent(game, now);
      this.saveGame(game);
    }
    if (phaseOf(currentPlay(game), now) === 'expired') {
      game = expireIfDue(game, ranked(prompt).length, now);
      this.saveGame(game);
    }

    const p = currentPlay(game);
    const header = { date: game.date, index: game.index, total: game.prompts.length, score: runningScore(game), stale: game.date !== this.today() };

    if (p.result) {
      this.mount(renderReveal({ header, prompt, play: p, last: isLastPrompt(game) }), (root) => {
        const next = root.querySelector<HTMLButtonElement>('[data-action=next]')!;
        next.focus({ preventScroll: true });
        animateReveal(root);
        next.addEventListener('click', () => this.next());
      }, { title: `Prompt ${game.index + 1} of ${game.prompts.length}` });
      return;
    }

    this.mount(renderPrompt.html({ header, prompt, play: p }), (root) =>
      renderPrompt.wire(root, {
        prompt,
        play: p,
        onLock: (entity) => this.lock(entity),
        onExpire: () => this.showGame(),
      }),
      { title: `Prompt ${game.index + 1} of ${game.prompts.length}` },
    );
  }

  private lock(entity: Entity): void {
    const game = this.data.current!;
    const prompt = getPrompt(currentPlay(game).promptId)!;
    const now = Date.now();
    const score = scoreEntity(ranked(prompt), entity);
    const locked = lockAnswer(game, { entityKey: entity.key, name: entity.names[prompt.answerField] }, score, now);
    // If the deadline passed in the meantime, lockAnswer refuses and showGame scores the prompt 0.
    if (locked !== game) this.saveGame(locked);
    this.showGame();
  }

  private next(): void {
    const game = this.data.current!;
    if (isLastPrompt(game)) {
      this.data.current = null;
      this.persist();
      this.route();
      // A game started on an earlier date shows that date's results.
      if (game.date !== this.today()) this.showResults(game.date);
      return;
    }
    this.data.current = advance(game);
    this.persist();
    this.showGame();
  }

  /** Save after every change. When the last prompt resolves, the day is recorded as completed right away. */
  private saveGame(game: GameInProgress): void {
    this.data.current = game;
    if (isFinished(game) && !this.data.completed[game.date]) {
      this.data.completed = { ...this.data.completed, [game.date]: toCompleted(game, Date.now()) };
    }
    this.persist();
  }

  private devBanner(): string {
    if (!this.ctx.dev) return '';
    return `<div class="dev-banner" role="note">Dev preview of ${esc(formatDateStr(this.ctx.dev.day))}. Uses a separate save.
      <button type="button" class="link" data-action="dev-reset">Reset preview</button></div>`;
  }

  private wireDevBanner(): void {
    this.root.querySelector('[data-action=dev-reset]')?.addEventListener('click', () => {
      window.localStorage.removeItem(this.store.key);
      this.data = this.store.load();
      this.route();
    });
  }
}

function runningScore(game: GameInProgress): number {
  return game.prompts.reduce((n, p) => n + (p.result?.points ?? 0), 0);
}

export function parseDevDay(search: string): { day: DateStr } | null | 'invalid' {
  const day = new URLSearchParams(search).get('day');
  if (day === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'invalid';
  return { day };
}

export const APP_NAME = CONFIG.appName;
