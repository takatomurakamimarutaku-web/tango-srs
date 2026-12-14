// 実行時エラーを捕まえて画面下部に赤い帯で表示する。直近のエラーは設定画面でコピーできる。
import { t } from '../i18n';
import { h } from './dom';
import { versionLabel } from './version';

export type ErrorEntry = { time: string; message: string; stack?: string };

const STORAGE_KEY = 'tango-srs:errors';
const MAX_ENTRIES = 20;

function load(): ErrorEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

let entries: ErrorEntry[] = load();

export function getErrors(): ErrorEntry[] {
  return [...entries];
}

export function clearErrors(): void {
  entries = [];
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 保存できなくても表示は続ける */
  }
}

function describe(err: unknown): { message: string; stack?: string } {
  if (err instanceof Error) return { message: `${err.name}: ${err.message}`, stack: err.stack };
  if (typeof err === 'string') return { message: err };
  try {
    return { message: JSON.stringify(err) };
  } catch {
    return { message: String(err) };
  }
}

export function reportError(err: unknown, context?: string): void {
  const d = describe(err);
  const entry: ErrorEntry = {
    time: new Date().toISOString(),
    message: context ? `[${context}] ${d.message}` : d.message,
    stack: d.stack,
  };
  entries = [entry, ...entries].slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* ignore */
  }
  showBanner(entry);
}

function showBanner(entry: ErrorEntry): void {
  const host = document.getElementById('error-banner');
  if (!host) return;
  const msg = h('div', { class: 'error-banner__msg' }, `${t('errorPrefix')}: ${entry.message}`);
  const sub = h('div', { class: 'error-banner__sub' }, t('errorDetails'));
  const close = h('button', { class: 'error-banner__close', type: 'button', onclick: () => host.replaceChildren() }, t('errorClose'));
  host.replaceChildren(h('div', { class: 'error-banner', role: 'alert' }, h('div', null, msg, sub), close));
}

export function installErrorHandlers(): void {
  window.addEventListener('error', (ev) => {
    reportError(ev.error ?? `${ev.message} (${ev.filename}:${ev.lineno}:${ev.colno})`);
  });
  window.addEventListener('unhandledrejection', (ev) => {
    reportError(ev.reason, 'unhandledrejection');
  });
}

export function debugInfoText(extra: Record<string, string> = {}): string {
  const lines = [
    `version: ${versionLabel()}`,
    `url: ${location.href}`,
    `userAgent: ${navigator.userAgent}`,
    `standalone: ${matchMedia('(display-mode: standalone)').matches}`,
    `serviceWorker: ${'serviceWorker' in navigator ? (navigator.serviceWorker.controller ? 'active' : 'none') : 'unsupported'}`,
    ...Object.entries(extra).map(([k, v]) => `${k}: ${v}`),
    '',
    `errors (${entries.length}):`,
    ...entries.flatMap((e) => [`- ${e.time} ${e.message}`, ...(e.stack ? [e.stack.split('\n').slice(0, 6).map((l) => `    ${l}`).join('\n')] : [])]),
  ];
  return lines.join('\n');
}
