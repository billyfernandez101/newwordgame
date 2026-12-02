/** The prompt screen (reading window, timer, answer input, confirm/chooser) and the per-prompt reveal. */
import { CONFIG, TIERS } from '../config';
import { formatDateStr, type DateStr } from '../core/dates';
import { phaseOf, type PromptPlay } from '../core/game';
import type { FuzzyTarget, MatchResult } from '../core/matcher';
import type { Entity, Prompt } from '../core/types';
import { $, esc, hasFinePointer, prefersReducedMotion } from './dom';
import { entityByKey, matcher, ranked, valueText } from './lookup';
import { buildLadder } from '../core/ladder';

export interface Header {
  date: DateStr;
  index: number;
  total: number;
  score: number;
  stale: boolean;
}

function headerHtml(h: Header): string {
  const stale = h.stale ? `<p class="notice">Finishing your ${esc(formatDateStr(h.date))} game. It counts for that date.</p>` : '';
  return `<header class="game-header">
      <span>${esc(formatDateStr(h.date))}</span>
      <span>Prompt ${h.index + 1} of ${h.total}</span>
      <span>${h.score} pts</span>
    </header>${stale}`;
}

function promptHeading(p: Prompt): string {
  const detail = p.rulesDetail
    ? `<details class="rules-detail"><summary>Which states count?</summary><p>${esc(p.rulesDetail)}</p></details>`
    : '';
  return `<h1 class="prompt-text" tabindex="-1">${esc(p.text)}</h1>
    <p class="rules">${esc(p.rules)}</p>${detail}`;
}

export const renderPrompt = {
  html({ header, prompt }: { header: Header; prompt: Prompt; play: PromptPlay }): string {
    return `${headerHtml(header)}
    <section class="prompt" aria-labelledby="prompt-text">
      ${promptHeading(prompt)}
      <div class="timer" data-timer>
        <div class="timer-track"><div class="timer-fill" data-timer-fill></div></div>
        <span class="timer-text" data-timer-text aria-hidden="true"></span>
      </div>
      <form class="answer-form" data-form novalidate>
        <label class="sr-only" for="answer">Your answer</label>
        <input id="answer" name="answer" type="text" aria-disabled="true"
          autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"
          placeholder="Get ready…" />
        <button type="submit" class="primary" data-submit disabled>Submit</button>
      </form>
      <p class="message" data-message role="status" aria-live="polite"></p>
      <div class="panel" data-panel hidden></div>
      <p class="sr-only" data-time-announce aria-live="polite"></p>
    </section>`;
  },

  wire(
    root: HTMLElement,
    opts: { prompt: Prompt; play: PromptPlay; onLock: (e: Entity) => void; onExpire: () => void },
  ): () => void {
    const { prompt, play } = opts;
    const m = matcher(prompt);
    const field = prompt.answerField;
    const input = $(root, '#answer') as HTMLInputElement;
    const submit = $(root, '[data-submit]') as HTMLButtonElement;
    const form = $(root, '[data-form]') as HTMLFormElement;
    const message = $(root, '[data-message]');
    const panel = $(root, '[data-panel]');
    const fill = $(root, '[data-timer-fill]');
    const text = $(root, '[data-timer-text]');
    const announce = $(root, '[data-time-announce]');
    let unlocked = false;
    let done = false;
    let lastAnnounced = Infinity;

    const say = (msg: string) => {
      // Clear first so the same message is announced again on a repeat attempt.
      message.textContent = '';
      requestAnimationFrame(() => (message.textContent = msg));
    };

    const closePanel = () => {
      panel.hidden = true;
      panel.innerHTML = '';
      input.readOnly = false;
      submit.disabled = false;
      input.focus();
    };

    const openPanel = (html: string, onClick: (btn: HTMLButtonElement) => void) => {
      message.textContent = '';
      panel.innerHTML = html;
      panel.hidden = false;
      input.readOnly = true;
      submit.disabled = true;
      panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => onClick(b)));
      panel.querySelector<HTMLButtonElement>('button')?.focus();
    };

    const handle = (r: MatchResult) => {
      if (done) return;
      switch (r.kind) {
        case 'empty':
          return;
        case 'valid':
          done = true;
          opts.onLock(r.entity);
          return;
        case 'excluded':
        case 'nearMiss':
        case 'invalid':
          if (!panel.hidden) closePanel();
          say(r.message);
          input.select();
          return;
        case 'choose': {
          const buttons = r.entities
            .map((e, i) => `<button type="button" data-choice="${i}">${esc(e.names[field])}</button>`)
            .join('');
          openPanel(
            `<p class="panel-q" id="panel-q">Which one?</p>
             <div class="panel-actions" role="group" aria-labelledby="panel-q">${buttons}
               <button type="button" class="secondary" data-cancel>Cancel</button></div>`,
            (b) => {
              if (b.dataset.cancel !== undefined) return closePanel();
              const entity = r.entities[Number(b.dataset.choice)];
              const res = m.choose(entity);
              if (res.kind !== 'valid') closePanel();
              handle(res);
            },
          );
          return;
        }
        case 'confirm': {
          const target: FuzzyTarget = r.target;
          openPanel(
            `<p class="panel-q" id="panel-q">Did you mean ${esc(r.suggestion)}?</p>
             <div class="panel-actions" role="group" aria-labelledby="panel-q">
               <button type="button" data-yes>Yes</button>
               <button type="button" class="secondary" data-no>No</button></div>`,
            (b) => {
              if (b.dataset.no !== undefined) return closePanel();
              const res = m.acceptSuggestion(target);
              if (res.kind !== 'choose' && res.kind !== 'valid') closePanel();
              if (res.kind === 'choose') panel.hidden = true;
              handle(res);
            },
          );
          return;
        }
      }
    };

    // During the reading window the field is focusable (so a phone keyboard can open early) but takes no input.
    // Some mobile keyboards insert text in ways that can't be cancelled, so also wipe anything that gets in.
    input.addEventListener('beforeinput', (ev) => {
      if (!unlocked) ev.preventDefault();
    });
    input.addEventListener('input', () => {
      if (!unlocked && input.value) input.value = '';
    });
    // Keep the field visible above an on-screen keyboard.
    const keepVisible = () => {
      if (document.activeElement === input && !hasFinePointer()) form.scrollIntoView({ block: 'center' });
    };
    input.addEventListener('focus', () => window.setTimeout(keepVisible, 300));
    window.visualViewport?.addEventListener('resize', keepVisible);

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!unlocked || done || !panel.hidden) return;
      if (phaseOf(play, Date.now()) !== 'answering') return;
      handle(m.match(input.value));
    });

    panel.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closePanel();
      }
    });

    const { readingMs, answerMs } = CONFIG.timing;
    const tick = () => {
      if (done) return;
      const now = Date.now();
      const phase = phaseOf(play, now);
      if (phase === 'expired') {
        done = true;
        opts.onExpire();
        return;
      }
      if (phase === 'reading') {
        const left = Math.ceil((play.shownAt! + readingMs - now) / 1000);
        text.textContent = `Ready in ${left}`;
        fill.style.transform = 'scaleX(1)';
        return;
      }
      if (!unlocked) {
        unlocked = true;
        input.value = '';
        input.removeAttribute('aria-disabled');
        submit.disabled = false;
        input.placeholder = 'Type an answer';
        root.querySelector('[data-timer]')?.classList.add('running');
        if (hasFinePointer()) input.focus();
      }
      const leftMs = play.deadline! - now;
      const secs = Math.ceil(leftMs / 1000);
      text.textContent = `${secs}s`;
      fill.style.transform = `scaleX(${Math.max(0, leftMs / answerMs)})`;
      root.querySelector('[data-timer]')?.classList.toggle('low', secs <= 5);
      for (const mark of [10, 5]) {
        if (secs <= mark && lastAnnounced > mark) {
          announce.textContent = `${mark} seconds left`;
          lastAnnounced = mark;
        }
      }
    };
    tick();
    const interval = window.setInterval(tick, 100);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      window.visualViewport?.removeEventListener('resize', keepVisible);
    };
  },
};

function tierOf(id: string) {
  return Object.values(TIERS).find((t) => t.id === id)!;
}

function ladderHtml(prompt: Prompt, playerKey: string | null): string {
  const rows = buildLadder(ranked(prompt), playerKey, { topRanks: CONFIG.ladderTopRanks, neighbors: 1 });
  const items = rows
    .map((row) => {
      if (row.kind === 'gap') {
        const label = row.atBottom ? `${row.count} more below` : `${row.count} more`;
        return `<li class="rung-gap${row.atBottom ? ' at-bottom' : ''}">${label}</li>`;
      }
      const a = row.answer;
      const tags = [
        a.rank === 1 ? '<span class="tag tag-record">Record</span>' : '',
        a.tied ? '<span class="tag">tied</span>' : '',
        row.isPlayer ? '<span class="tag tag-you">You</span>' : '',
      ].join('');
      const seg = row.position % 2 ? 'seg-b' : 'seg-a';
      const cls = ['rung', seg, a.rank === 1 ? 'is-record' : '', row.isPlayer ? 'is-player' : ''].filter(Boolean).join(' ');
      return `<li class="${cls}"${row.isPlayer ? ' aria-current="true"' : ''}>
          <span class="rung-rank">#${a.rank}</span>
          <span class="rung-name">${esc(a.name)}${tags ? `<span class="rung-tags">${tags}</span>` : ''}</span>
          <span class="rung-value">${esc(valueText(prompt, a.entity))}</span>
          ${row.isPlayer ? '<span class="marker" aria-hidden="true"></span>' : ''}
        </li>`;
    })
    .join('');
  return `<ol class="ladder" aria-label="All ${ranked(prompt).length} valid answers, record at the top">${items}</ol>`;
}

export function renderReveal({ header, prompt, play, last }: { header: Header; prompt: Prompt; play: PromptPlay; last: boolean }): string {
  const r = play.result!;
  const tier = tierOf(r.tierId);
  let verdict: string;
  if (r.timedOut || !r.entityKey) {
    verdict = `<p class="tier tier-none">Time ran out</p><p class="your-answer">No answer, 0 points.</p>`;
  } else {
    const e = entityByKey(prompt, r.entityKey)!;
    verdict = `<p class="tier tier-${tier.id}">${esc(tier.label)} <span class="pts">+${r.points}</span></p>
      <p class="your-answer">${esc(r.answer)} · ${esc(valueText(prompt, e))} · #${r.rank} of ${r.n}${r.tied ? ' (tied)' : ''}</p>`;
  }
  return `${headerHtml(header)}
    <section class="reveal">
      <h1 class="prompt-text" tabindex="-1">${esc(prompt.text)}</h1>
      <p class="rules">${esc(prompt.rules)}</p>
      <div class="verdict" role="status">${verdict}</div>
      ${ladderHtml(prompt, r.timedOut ? null : r.entityKey)}
      <button type="button" class="primary" data-action="next">${last ? 'See results' : 'Next'}</button>
    </section>`;
}

/**
 * The one animation: the player's marker slides up the rod to its rung.
 * On a phone the rung can be below the fold, so bring it into view first.
 */
export function animateReveal(root: HTMLElement): void {
  const reduced = prefersReducedMotion();
  const ladder = root.querySelector<HTMLElement>('.ladder');
  const row = root.querySelector<HTMLElement>('.rung.is-player');
  if (!ladder || !row) return;
  const offscreen = row.getBoundingClientRect().bottom > window.innerHeight - 16;
  if (offscreen) row.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  const marker = row.querySelector<HTMLElement>('.marker');
  if (reduced || !marker || typeof marker.animate !== 'function') return;
  const from = ladder.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom;
  if (from <= 0) return;
  const duration = Math.min(1100, 450 + from * 1.5);
  const delay = offscreen ? 350 : 0; // let the scroll settle so the slide is seen
  marker.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], {
    duration, delay, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards',
  });
  row.animate([{ boxShadow: 'none' }, { boxShadow: 'none', offset: 0.85 }, {}], { duration, delay, fill: 'backwards' });
}
