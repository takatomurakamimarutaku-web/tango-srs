// 単語帳(Deck)の定義と既定値。DOMに依存しない。
import type { Deck } from './types';

/** スキーマ v1 から移行したデータと、初期データ(vocab_seed.json)が入る単語帳の id。 */
export const DEFAULT_DECK_ID = 'default';

/**
 * 既定の単語帳の名前。ユーザーのデータとして保存する値(あとで名前を変えられる)なので、
 * 画面の文言(src/i18n)ではなくここに置く。DB の移行処理からも使うため。
 */
export const DEFAULT_DECK_NAME = '日本語 → フランス語';

export function defaultDeck(nowIso: string): Deck {
  return {
    id: DEFAULT_DECK_ID,
    name: DEFAULT_DECK_NAME,
    front: 'ja',
    back: 'fr',
    order: 0,
    seed: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/** 単語帳を order の順に並べる(同じなら作成日時の順)。 */
export function sortDecks(decks: readonly Deck[]): Deck[] {
  return [...decks].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

/** 保存されている「開いている単語帳」の id が使えなければ、先頭の単語帳にする。 */
export function resolveActiveDeckId(decks: readonly Deck[], stored: unknown): string | null {
  if (typeof stored === 'string' && decks.some((d) => d.id === stored)) return stored;
  return sortDecks(decks)[0]?.id ?? null;
}

/** 単語帳で選べる言語(BCP 47 の言語部分)。表示名は src/i18n の langName_<code>。 */
export const DECK_LANGS = ['ja', 'fr', 'en', 'es', 'de', 'it', 'pt', 'zh', 'ko'] as const;
export type DeckLang = (typeof DECK_LANGS)[number];

export const isDeckLang = (v: unknown): v is DeckLang => typeof v === 'string' && (DECK_LANGS as readonly string[]).includes(v);

/** 読み上げ(Web Speech API)に渡す言語タグ。一覧に無い言語は、そのまま渡す。 */
const SPEECH_TAGS: Record<DeckLang, string> = {
  ja: 'ja-JP',
  fr: 'fr-FR',
  en: 'en-US',
  es: 'es-ES',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-BR',
  zh: 'zh-CN',
  ko: 'ko-KR',
};
export function speechTagOf(lang: string): string {
  return isDeckLang(lang) ? SPEECH_TAGS[lang] : lang;
}

/** 単語帳の名前の上限(文字数) */
export const DECK_NAME_MAX = 40;

export type DeckNameError = 'empty' | 'tooLong' | 'duplicate';

/** 名前の検証。前後の空白は除いて比べる。excludeId は名前を変える単語帳自身。 */
export function validateDeckName(name: string, decks: readonly Deck[], excludeId: string | null): DeckNameError | null {
  const n = name.trim();
  if (n === '') return 'empty';
  if ([...n].length > DECK_NAME_MAX) return 'tooLong';
  if (decks.some((d) => d.id !== excludeId && d.name.trim() === n)) return 'duplicate';
  return null;
}

/** 新しい単語帳。並び順は最後。 */
export function createDeck(decks: readonly Deck[], input: { name: string; front: string; back: string }, id: string, nowIso: string): Deck {
  const order = decks.reduce((m, d) => Math.max(m, d.order), -1) + 1;
  return { id, name: input.name.trim(), front: input.front, back: input.back, order, createdAt: nowIso, updatedAt: nowIso };
}

/** 名前・言語の変更。 */
export function updateDeck(deck: Deck, input: { name: string; front: string; back: string }, nowIso: string): Deck {
  return { ...deck, name: input.name.trim(), front: input.front, back: input.back, updatedAt: nowIso };
}
