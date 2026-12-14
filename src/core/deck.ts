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
