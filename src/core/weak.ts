// 「苦手な単語の練習」モードの出題ロジック。DOM に依存しない純粋関数のみ。
// 練習のみ: ○×は学習履歴に mode='weak' で残すが、単語のレベル・次回日は変えない。
import { hasReading, type AnswerResult } from './srs';
import { isLogCorrect } from './stats';
import type { ReviewLog, Word } from './types';

/** 直近この回数続けて正解したら、苦手から外す(卒業)。 */
export const WEAK_GRADUATE_STREAK = 2;

export type WeakEntry = { word: Word; wrong: number; reviews: number };

const byTime = (a: Pick<ReviewLog, 'reviewedAt'>, b: Pick<ReviewLog, 'reviewedAt'>) => (a.reviewedAt < b.reviewedAt ? -1 : a.reviewedAt > b.reviewedAt ? 1 : 0);

/**
 * 練習の対象になる苦手な単語。
 * - 今ある単語のうち、一度でも×になったことがある(採点のモードは問わない。ただし「今日の単語をもう一度」(mode='again')の採点は使わない)
 * - ただし最新の採点から WEAK_GRADUATE_STREAK 回続けて正解していれば外す
 * 並び順は間違えた回数の多い順 → 採点回数の少ない順 → 見出し語順。
 */
export function weakPracticeWords(logs: readonly ReviewLog[], words: readonly Word[]): WeakEntry[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const perWord = new Map<string, ReviewLog[]>();
  for (const l of logs) {
    // 繰り返し練習は答えを見た直後のくり返しなので、×も○も苦手の判定に使わない(×で増えず、○で外れない)
    if (!byId.has(l.wordId) || l.mode === 'again') continue;
    const list = perWord.get(l.wordId);
    if (list) list.push(l);
    else perWord.set(l.wordId, [l]);
  }
  const out: WeakEntry[] = [];
  for (const [id, list] of perWord) {
    const wrong = list.filter((l) => !isLogCorrect(l)).length;
    if (wrong === 0) continue;
    const latest = [...list].sort(byTime).slice(-WEAK_GRADUATE_STREAK);
    if (latest.length === WEAK_GRADUATE_STREAK && latest.every(isLogCorrect)) continue;
    out.push({ word: byId.get(id)!, wrong, reviews: list.length });
  }
  return out.sort((a, b) => b.wrong - a.wrong || a.reviews - b.reviews || a.word.word.localeCompare(b.word.word, 'ja'));
}

/** 苦手な単語から limit 語を選ぶ(苦手な順に上から)。出題順は毎回変わるよう乱数で混ぜる。 */
export function selectWeakWords(entries: readonly WeakEntry[], limit: number, rng: () => number = Math.random): Word[] {
  return entries
    .slice(0, Math.max(0, Math.floor(limit)))
    .map((e) => ({ w: e.word, r: rng() }))
    .sort((a, b) => a.r - b.r)
    .map((k) => k.w);
}

/** 練習での採点。単語は変えずに(レベル・次回日・最終学習日そのまま)、mode='weak' の履歴だけ作る。 */
export function applyWeakPractice(word: Word, readingOk: boolean | null, meaningOk: boolean, nowIso: string): AnswerResult {
  return applyPractice(word, readingOk, meaningOk, nowIso, 'weak');
}

/** 練習のみの採点(苦手な単語の練習・今日の単語をもう一度で共通)。単語は変えずに、指定した mode の履歴だけ作る。 */
export function applyPractice(word: Word, readingOk: boolean | null, meaningOk: boolean, nowIso: string, mode: 'weak' | 'again'): AnswerResult {
  const rOk = hasReading(word) ? readingOk : null;
  return {
    word,
    log: {
      deckId: word.deckId,
      wordId: word.id,
      reviewedAt: nowIso,
      readingOk: rOk,
      meaningOk,
      levelBefore: word.level,
      levelAfter: word.level,
      masteredAfter: word.mastered,
      mode,
    },
  };
}
