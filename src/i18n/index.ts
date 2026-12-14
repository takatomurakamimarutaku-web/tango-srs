import type { UiLang } from '../core/types';
import { en } from './en';
import { fr } from './fr';
import { ja, type MessageKey, type Messages } from './ja';

const catalogs: Record<UiLang, Messages> = { ja, fr, en };
let current: Messages = ja;
let currentLang: UiLang = 'ja';

export function setLang(lang: UiLang): void {
  current = catalogs[lang] ?? ja;
  currentLang = catalogs[lang] ? lang : 'ja';
  document.documentElement.lang = lang;
}

export function getLang(): UiLang {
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

/**
 * 入力欄の例(答えの言語で書いた語)。画面の言語によらず同じ。一覧に無い言語は例を出さない(null)。
 * 意味の例は単語帳の裏の言語、読みの例は表の言語のローマ字表記(日本語はローマ字の欄で別に出す)。
 */
const MEANING_EXAMPLES: Record<string, string> = {
  ja: '黒い猫',
  fr: 'un chat noir',
  en: 'a black cat',
  es: 'un gato negro',
  de: 'eine schwarze Katze',
  it: 'un gatto nero',
  pt: 'um gato preto',
  zh: '黑猫',
  ko: '검은 고양이',
};
const READING_EXAMPLES: Record<string, string> = { zh: 'nǐ hǎo', ko: 'annyeong' };

export function meaningExample(lang: string): string | null {
  return MEANING_EXAMPLES[lang] ?? null;
}

export function readingExample(lang: string): string | null {
  return READING_EXAMPLES[lang] ?? null;
}
