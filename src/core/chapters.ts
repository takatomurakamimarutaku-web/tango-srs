// 章の追加・名前の変更・並び替え。DOM に依存しない純粋関数のみ。
import type { Chapter, Word } from './types';
import { normalizeForSearch, sortChapters } from './wordFilter';

export type ChapterNameError = 'nameRequired' | 'nameDuplicate';

/** 章名のチェック。空、または表記ゆれを無視して同じ名前の章があればエラー。 */
export function validateChapterName(name: string, chapters: readonly Chapter[], excludeId: string | null): ChapterNameError | null {
  const key = normalizeForSearch(name);
  if (key === '') return 'nameRequired';
  if (chapters.some((c) => c.id !== excludeId && normalizeForSearch(c.name) === key)) return 'nameDuplicate';
  return null;
}

/** 表示順に並べ、order を 0,1,2… に振り直す(order が無い章も含めて順番を固定する)。 */
export function normalizeOrder(chapters: readonly Chapter[]): Chapter[] {
  return sortChapters(chapters).map((c, i) => ({ ...c, order: i }));
}

/** 章を最後に追加する。戻り値は order を振り直した全章。 */
export function addChapter(chapters: readonly Chapter[], name: string, id: string, deckId: string): Chapter[] {
  const sorted = normalizeOrder(chapters);
  return [...sorted, { id, deckId, name: name.trim(), order: sorted.length }];
}

export function renameChapter(chapters: readonly Chapter[], id: string, name: string): Chapter[] {
  return chapters.map((c) => (c.id === id ? { ...c, name: name.trim() } : c));
}

/** 章を1つ上(-1)・下(+1)へ動かす。端では何もしない。戻り値は order を振り直した全章。 */
export function moveChapter(chapters: readonly Chapter[], id: string, dir: -1 | 1): Chapter[] {
  const sorted = sortChapters(chapters);
  const i = sorted.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return normalizeOrder(sorted);
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  return sorted.map((c, k) => ({ ...c, order: k }));
}

/** 章ごとの単語数(章なしは null キー)。 */
export function countWordsByChapter(words: readonly Word[]): Map<string | null, number> {
  const m = new Map<string | null, number>();
  for (const w of words) m.set(w.chapterId, (m.get(w.chapterId) ?? 0) + 1);
  return m;
}

/** 章を削除するときの単語の更新: その章の単語を「章なし」にする(単語は消さない)。 */
export function detachWords(words: readonly Word[], chapterId: string, nowIso: string): Word[] {
  return words.filter((w) => w.chapterId === chapterId).map((w) => ({ ...w, chapterId: null, updatedAt: nowIso }));
}
