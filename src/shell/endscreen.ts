/**
 * The end sheet, in plain DOM over the canvas. Real buttons and a real link
 * behave correctly in every in-app browser, and the funnel lives here.
 *
 * Order, top to bottom, is the funnel order and should not be shuffled:
 *   1. Result            the number, nothing above it
 *   2. Share             the primary button
 *   3. Return hook       countdown to the next daily, and the streak
 *   4. Locked Endless    the member unlock, at the moment "one more" is wanted
 *   5. Vote strip        what members decide
 * The same sheet is used for a win and a KIA. Retry is free and unranked.
 */
import { clock } from '../kit/daily';
import { PATREON_URL } from './config';
import { shareResult } from './share';

export interface Vote {
  question: string;
  options: { name: string; percent: number }[];
}

export interface EndInfo {
  won: boolean;
  percent: number;
  score: number;
  best: number;
  /** False when `best` is a par and not a proven optimum. */
  exact: boolean;
  /** "Tower Raid #1" */
  heading: string;
  /** True when this run was the day's ranked one. */
  ranked: boolean;
  /** Streak to show, or 0 to hide the line. */
  streak: number;
  shareText: string;
  member: boolean;
  /** Seconds until the next daily, read live for the countdown. Null hides it. */
  secondsToNext: (() => number) | null;
  others: { path: string; title: string }[];
  vote: Vote | null;
  onRetry(): void;
  onEndless(): void;
  /** Resolves true when the code unlocked this device. */
  onCode(code: string): Promise<boolean>;
}

type Child = Node | string | null | false;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const child of children) {
    if (child === null || child === false) continue;
    node.append(child);
  }
  return node;
}

let timer = 0;

export function hideEnd(): void {
  const sheet = document.getElementById('sheet');
  if (sheet) {
    sheet.hidden = true;
    sheet.replaceChildren();
  }
  window.clearInterval(timer);
}

export function toast(message: string): void {
  const node = el('div', { class: 'toast', role: 'status' }, message);
  document.body.append(node);
  window.setTimeout(() => node.remove(), 2600);
}

export function showEnd(info: EndInfo): void {
  const sheet = document.getElementById('sheet');
  if (!sheet) return;
  window.clearInterval(timer);

  const measure = info.exact ? 'Optimal Power' : 'of par';
  const result = el(
    'div',
    { class: 'result' },
    el('p', { class: 'kicker' }, info.heading + (info.ranked ? '' : ' · unranked')),
    el('p', { class: 'big' }, info.won ? `${info.percent}%` : 'KIA'),
    el('p', { class: 'sub' }, info.won ? `${measure} · ${info.score} of ${info.best}` : `Best possible was ${info.best}`),
  );

  const shareButton = el('button', { class: 'primary', type: 'button' }, 'Share');
  const manual = el('textarea', { class: 'manual', readonly: '', rows: '3', hidden: '' });
  shareButton.addEventListener('click', () => {
    void shareResult(info.shareText).then((outcome) => {
      if (outcome === 'copied') toast('Copied. Paste it anywhere.');
      if (outcome === 'manual') {
        manual.hidden = false;
        manual.value = info.shareText;
        manual.select();
      }
    });
  });

  const countdown = el('span', { class: 'mono' });
  const hook = el(
    'p',
    { class: 'hook' },
    info.streak > 0 ? `Streak ${info.streak} · ` : '',
    info.secondsToNext ? 'Next raid in ' : '',
    info.secondsToNext ? countdown : null,
  );
  if (info.secondsToNext) {
    const tick = info.secondsToNext;
    const paint = (): void => {
      countdown.textContent = clock(tick());
    };
    paint();
    timer = window.setInterval(paint, 1000);
  }

  // The unlock entry point. For a member it is simply the Endless button.
  const endless = el('button', { class: 'secondary', type: 'button' }, info.member ? 'Endless' : 'Endless \u{1F512}');
  const unlock = el('div', { class: 'unlock', hidden: '' });
  const codeInput = el('input', { type: 'text', placeholder: 'three word code', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Member code' });
  const codeButton = el('button', { class: 'secondary', type: 'submit' }, 'Unlock');
  const codeForm = el('form', { class: 'code' }, codeInput, codeButton);
  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    codeButton.disabled = true;
    void info.onCode(codeInput.value).then((ok) => {
      codeButton.disabled = false;
      if (ok) {
        toast('Unlocked. Welcome aboard.');
        info.onEndless();
      } else {
        toast('That code did not match.');
      }
    });
  });
  unlock.append(
    el('a', { class: 'primary link', href: PATREON_URL, target: '_blank', rel: 'noopener' }, 'Join free on Patreon'),
    el('p', { class: 'fine' }, 'Arcade Member, $3 a month, unlocks Endless and every game that follows. The daily stays free.'),
    el('p', { class: 'fine' }, 'Have a code?'),
    codeForm,
  );
  endless.addEventListener('click', () => {
    if (info.member) info.onEndless();
    else unlock.hidden = !unlock.hidden;
  });

  const retry = el('button', { class: 'quiet', type: 'button' }, info.ranked ? 'Retry (unranked)' : 'Retry');
  retry.addEventListener('click', () => info.onRetry());

  const others = info.others.map((other) => el('a', { class: 'quiet link', href: `/${other.path}` }, `Also today: ${other.title} ›`));

  let voteLine: HTMLElement | null = null;
  if (info.vote && info.vote.options.length > 0) {
    const counted = info.vote.options.some((option) => option.percent > 0);
    const names = info.vote.options.map((option) => (counted ? `${option.name} ${option.percent}%` : option.name)).join(counted ? ', ' : ' or ');
    voteLine = el('p', { class: 'fine vote' }, `${info.vote.question}: ${names}${counted ? '.' : '?'} Members decide.`);
  }

  sheet.replaceChildren(el('div', { class: 'card' }, result, shareButton, manual, hook, endless, unlock, retry, ...others, voteLine));
  sheet.hidden = false;
}
