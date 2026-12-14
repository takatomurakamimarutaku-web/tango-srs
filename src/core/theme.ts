// 画面の色(ライト / ダーク)の決定。DOMに依存しない。
import type { ThemePref } from './types';

export type ResolvedTheme = 'light' | 'dark';

/** localStorage に保存する、表示前に色を決めるための写し(本体は IndexedDB の設定)。index.html のスクリプトと同じ名前。 */
export const THEME_STORAGE_KEY = 'oboe.theme';

/** ブラウザのアドレスバー・ステータスバーの色(各テーマの背景色)。style.css の --bg と合わせる。 */
export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: '#fbf3f1',
  dark: '#13254a',
};

export function isThemePref(v: unknown): v is ThemePref {
  return v === 'system' || v === 'light' || v === 'dark';
}

/** 設定値と端末のダークモードから、実際に使う色を決める。 */
export function resolveTheme(pref: ThemePref, systemDark: boolean): ResolvedTheme {
  if (pref === 'light' || pref === 'dark') return pref;
  return systemDark ? 'dark' : 'light';
}
