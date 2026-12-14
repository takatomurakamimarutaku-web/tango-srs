// 単語一覧の一括操作(章の移動・学習状況の変更)。DOM に依存しない純粋関数のみ。
// 変わる単語だけを返す(呼び出し側はそれを1つのトランザクションで保存する)。
import { addDays, type YMD } from './date';
import { isManualLevel } from './srs';
import type { Word } from './types';
import { progressOf, type Progress } from './wordEdit';

/** 一括操作の対象: ids に含まれ、かつ words にある単語(順序は words の順)。 */
export function pickSelected(words: readonly Word[], ids: ReadonlySet<string>): Word[] {
  return words.filter((w) => ids.has(w.id));
}

/** 章の移動。chapterId=null は「章なし」。すでにその章の単語は返さない。 */
export function bulkMoveChapter(words: readonly Word[], chapterId: string | null, nowIso: string): Word[] {
  return words.filter((w) => w.chapterId !== chapterId).map((w) => ({ ...w, chapterId, updatedAt: nowIso }));
}

/**
 * 学習状況の変更(編集画面の「学習状況」と同じ規則。§6 の4)。
 * - 未学習: level・lastReviewed・nextDue を null、mastered=false
 * - レベル(1〜15): mastered=false、level=指定値、nextDue=今日+レベルの日数(同じレベルのままの単語は変えない)。lastReviewed は変えない
 * - 習得済み: mastered=true、level・nextDue を null
 * 今と同じ学習状況の単語は返さない。不正なレベルは例外。
 */
export function bulkSetProgress(words: readonly Word[], progress: Progress, today: YMD, nowIso: string): Word[] {
  if (typeof progress === 'number' && !isManualLevel(progress)) throw new RangeError(`invalid level: ${progress}`);
  return words
    .filter((w) => progressOf(w) !== progress)
    .map((w): Word => {
      if (progress === 'mastered') return { ...w, mastered: true, level: null, nextDue: null, updatedAt: nowIso };
      if (progress === 'new') return { ...w, mastered: false, level: null, lastReviewed: null, nextDue: null, updatedAt: nowIso };
      return { ...w, mastered: false, level: progress, nextDue: addDays(today, progress), updatedAt: nowIso };
    });
}
