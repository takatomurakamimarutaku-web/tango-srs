import { fr } from './fr';
import { ja, type MessageKey, type Messages } from './ja';

const catalogs: Record<'ja' | 'fr', Messages> = { ja, fr };
let current: Messages = ja;
let currentLang: 'ja' | 'fr' = 'ja';

export function setLang(lang: 'ja' | 'fr'): void {
  current = catalogs[lang] ?? ja;
  currentLang = catalogs[lang] ? lang : 'ja';
  document.documentElement.lang = lang;
}

export function getLang(): 'ja' | 'fr' {
  return currentLang;
}

/** 言語コード(例: 'ja')の表示名。一覧に無い言語はコードのまま。 */
export function langName(code: string): string {
  const key = `lang_${code}` as MessageKey;
  return current[key] ?? ja[key] ?? code;
}

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let s = current[key] ?? ja[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
