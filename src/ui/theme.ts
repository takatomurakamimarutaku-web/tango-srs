// 画面の色(ダークモード)を <html data-theme> に反映する。
// 表示前の色は index.html のスクリプトが localStorage の写しから決め、ここで IndexedDB の設定に合わせ直す。
import { resolveTheme, THEME_COLORS, THEME_STORAGE_KEY } from '../core/theme';
import type { ThemePref } from '../core/types';

const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let current: ThemePref = 'system';
let listening = false;

function paint(): void {
  const theme = resolveTheme(current, media?.matches ?? false);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

export function applyTheme(pref: ThemePref): void {
  current = pref;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // 保存できない環境では毎回 IndexedDB の設定で塗り直すだけ
  }
  paint();
  if (media && !listening) {
    listening = true;
    // 「端末に合わせる」のとき、端末側の切り替え(夜に自動でダークなど)にすぐ追従する
    media.addEventListener('change', () => {
      if (current === 'system') paint();
    });
  }
}
