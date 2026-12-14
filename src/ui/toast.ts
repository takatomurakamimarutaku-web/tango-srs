// 短いお知らせ(「保存しました」など)を、画面の下(下のタブの上)に数秒だけ出す。
// 画面の描き直しで消えないよう #app の外(body)に置き、スクロール位置は動かさない。
// エラーには使わない(エラーは消えない表示にする: 画面内の赤い案内、または画面下の赤い帯)。
import { h } from './dom';

const SHOW_MS = 2800;
let current: HTMLElement | null = null;
let timer: number | undefined;

function hide(): void {
  window.clearTimeout(timer);
  current?.remove();
  current = null;
}

export function showToast(message: string): void {
  hide();
  const el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite', 'data-testid': 'toast', onclick: hide }, message);
  current = el;
  document.body.appendChild(el);
  timer = window.setTimeout(hide, SHOW_MS);
}
