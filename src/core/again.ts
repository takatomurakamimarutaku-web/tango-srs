// 「今日の単語をもう一度」(繰り返し練習)の出題ロジック。DOM に依存しない純粋関数のみ。
// 練習のみ: ○×は学習履歴に mode='again' で残すが、単語のレベル・次回日は変えない(苦手な単語の練習と同じ扱い)。
import { isoToLocalYmd, type YMD } from './date';
import type { AnswerResult } from './srs';
import { isLogCorrect } from './stats';
import { applyPractice } from './weak';
import type { ReviewLog, Word } from './types';

/** all = 今日の単語を全部、wrong = そのうち今いちばん新しい採点が×の単語だけ */
export type AgainVariant = 'all' | 'wrong';

export type TodayAgain = {
  /** 今日、通常の復習(mode なし)で採点した今ある単語。今日はじめて採点した順 */
  all: Word[];
  /** all のうち、今日の最新の採点(通常の復習か繰り返し練習)が×の単語 */
  wrong: Word[];
};

const byTime = (a: ReviewLog, b: ReviewLog) => (a.reviewedAt < b.reviewedAt ? -1 : a.reviewedAt > b.reviewedAt ? 1 : 0);

/**
 * 今日もう一度練習できる単語。
 * - 対象は今日(端末のローカル日付)通常の復習で採点した単語。習得済みの見直し・苦手な単語の練習だけで採点した単語は入れない
 * - 「間違えた単語だけ」は、今日の通常の復習と繰り返し練習のうち、いちばん新しい採点が×の単語(繰り返して正解すれば外れる)
 * - 削除した単語は出さない
 */
export function todayAgainWords(logs: readonly ReviewLog[], words: readonly Word[], today: YMD, dayOf: (iso: string) => YMD = isoToLocalYmd): TodayAgain {
  const byId = new Map(words.map((w) => [w.id, w]));
  const todays = logs.filter((l) => (l.mode == null || l.mode === 'again') && byId.has(l.wordId) && dayOf(l.reviewedAt) === today).sort(byTime);
  const order: string[] = [];
  const latest = new Map<string, ReviewLog>();
  for (const l of todays) {
    if (l.mode == null && !order.includes(l.wordId)) order.push(l.wordId);
    latest.set(l.wordId, l);
  }
  const all = order.map((id) => byId.get(id)!);
  const wrong = all.filter((w) => !isLogCorrect(latest.get(w.id)!));
  return { all, wrong };
}

/** 出題する単語。出題順は毎回変わるよう乱数で混ぜる。 */
export function selectAgainWords(pool: TodayAgain, variant: AgainVariant, rng: () => number = Math.random): Word[] {
  return (variant === 'wrong' ? pool.wrong : pool.all)
    .map((w) => ({ w, r: rng() }))
    .sort((a, b) => a.r - b.r)
    .map((k) => k.w);
}

/** 繰り返し練習での採点。単語は変えずに、mode='again' の履歴だけ作る。 */
export function applyAgainPractice(word: Word, readingOk: boolean | null, meaningOk: boolean, nowIso: string): AnswerResult {
  return applyPractice(word, readingOk, meaningOk, nowIso, 'again');
}
