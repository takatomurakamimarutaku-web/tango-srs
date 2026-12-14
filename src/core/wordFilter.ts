// 単語一覧の検索・絞り込み・並び替え。DOM に依存しない純粋関数のみ。
import type { YMD } from './date';
import { isDue } from './srs';
import type { Chapter, Word } from './types';

/** 章の絞り込み: 'all' = すべて、'none' = 章なし、それ以外は章ID */
export type ChapterFilter = 'all' | 'none' | string;
/** レベルの絞り込み: 'all' = すべて、'new' = 未学習、'mastered' = 習得済み、数値 = そのレベル */
export type LevelFilter = 'all' | 'new' | 'mastered' | number;

export type WordQuery = {
  text: string;
  chapter: ChapterFilter;
  level: LevelFilter;
  needsFixOnly: boolean;
  dueOnly: boolean;
};

export const EMPTY_QUERY: WordQuery = { text: '', chapter: 'all', level: 'all', needsFixOnly: false, dueOnly: false };

/**
 * 検索用の正規化。全角・半角(NFKC)、大文字・小文字、アクセント記号(é→e)、
 * カタカナ・ひらがなの違いを無視し、空白を1つにまとめる。
 */
export function normalizeForSearch(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    // 結合用のアクセント記号を除く(ただし日本語の濁点・半濁点 U+3099/U+309A は残す)
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .normalize('NFC')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function haystack(w: Word): string {
  return normalizeForSearch([w.word, w.focus, w.reading, w.meaning, w.memo].filter(Boolean).join(' \n '));
}

/** 未学習(新規語): 習得済みでなく、レベルが無い単語(一度でも採点すればレベルが付く) */
export function isNewWord(w: Word): boolean {
  return !w.mastered && w.level == null;
}

export function matchesQuery(w: Word, q: WordQuery, today: YMD): boolean {
  if (q.chapter === 'none') {
    if (w.chapterId != null) return false;
  } else if (q.chapter !== 'all' && w.chapterId !== q.chapter) return false;

  if (q.level === 'mastered') {
    if (!w.mastered) return false;
  } else if (q.level === 'new') {
    if (!isNewWord(w)) return false;
  } else if (typeof q.level === 'number') {
    if (w.mastered || w.level !== q.level) return false;
  }

  if (q.needsFixOnly && !w.needsFix) return false;
  if (q.dueOnly && !isDue(w, today)) return false;

  // 空白区切りの複数語は AND 検索
  const terms = normalizeForSearch(q.text).split(' ').filter(Boolean);
  if (terms.length > 0) {
    const hay = haystack(w);
    if (!terms.every((term) => hay.includes(term))) return false;
  }
  return true;
}

/** 章の並び順(order、無ければ名前順)。章なしは最後。 */
export function sortChapters(chapters: readonly Chapter[]): Chapter[] {
  return [...chapters].sort((a, b) => {
    const oa = a.order ?? Number.MAX_SAFE_INTEGER;
    const ob = b.order ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name);
  });
}

/**
 * 検索・絞り込みをして、章の順 → 追加日の順 → 見出し語の順に並べる。
 */
export function filterWords(words: readonly Word[], chapters: readonly Chapter[], q: WordQuery, today: YMD): Word[] {
  const rank = new Map(sortChapters(chapters).map((c, i) => [c.id, i]));
  const chapterRank = (w: Word) => (w.chapterId == null ? Number.MAX_SAFE_INTEGER : (rank.get(w.chapterId) ?? Number.MAX_SAFE_INTEGER - 1));
  return words
    .filter((w) => matchesQuery(w, q, today))
    .sort((a, b) => {
      const ca = chapterRank(a) - chapterRank(b);
      if (ca !== 0) return ca;
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
      return a.word.localeCompare(b.word, 'ja');
    });
}

/** 絞り込みが既定から変わっているか(「条件をクリア」の表示判定)。 */
export function isQueryActive(q: WordQuery): boolean {
  return q.text.trim() !== '' || q.chapter !== 'all' || q.level !== 'all' || q.needsFixOnly || q.dueOnly;
}
