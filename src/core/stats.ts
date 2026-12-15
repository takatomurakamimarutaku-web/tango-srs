// 学習履歴(reviewLogs)からの統計。DOMに依存しない。
import { addDays, compareYmd, diffDays, isoToLocalYmd, type YMD } from './date';
import { isAnswerCorrect } from './srs';
import type { ReviewLog, Word } from './types';

export type DayOf = (iso: string) => YMD;

export const isLogCorrect = (l: ReviewLog) => isAnswerCorrect(l.readingOk, l.meaningOk);

export type Accuracy = { reviews: number; correct: number; /** 0〜100 の整数。採点が無ければ null */ rate: number | null };

function accuracy(logs: readonly ReviewLog[]): Accuracy {
  const correct = logs.filter(isLogCorrect).length;
  return { reviews: logs.length, correct, rate: logs.length ? Math.round((correct / logs.length) * 100) : null };
}

/** 今日を含む直近 days 日の記録だけにする。 */
function withinDays(logs: readonly ReviewLog[], today: YMD, days: number, dayOf: DayOf) {
  return logs.filter((l) => {
    const d = diffDays(dayOf(l.reviewedAt), today);
    return d >= 0 && d < days;
  });
}

export type DailyCount = { day: YMD; reviews: number; correct: number; words: number };

/** 今日を含む直近 days 日の日別の学習数(古い日から順)。採点の無い日も 0 で入れる。 */
export function dailyCounts(logs: readonly ReviewLog[], today: YMD, days: number, dayOf: DayOf = isoToLocalYmd): DailyCount[] {
  const map = new Map<YMD, { reviews: number; correct: number; words: Set<string> }>();
  for (let i = days - 1; i >= 0; i--) map.set(addDays(today, -i), { reviews: 0, correct: 0, words: new Set() });
  for (const l of logs) {
    const e = map.get(dayOf(l.reviewedAt));
    if (!e) continue;
    e.reviews++;
    if (isLogCorrect(l)) e.correct++;
    e.words.add(l.wordId);
  }
  return [...map].map(([day, e]) => ({ day, reviews: e.reviews, correct: e.correct, words: e.words.size }));
}

/** 連続学習日数。今日まだ学習していなければ昨日までの連続を数える。 */
export function studyStreak(logs: readonly ReviewLog[], today: YMD, dayOf: DayOf = isoToLocalYmd): number {
  const days = new Set(logs.map((l) => dayOf(l.reviewedAt)));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export type StatsSummary = {
  all: Accuracy;
  last7: Accuracy;
  last30: Accuracy;
  /** 学習した日の数 */
  studyDays: number;
  streak: number;
  /** 一度でも採点した単語の数(削除した単語を含む) */
  wordsStudied: number;
  firstDay: YMD | null;
};

export function summarize(logs: readonly ReviewLog[], today: YMD, dayOf: DayOf = isoToLocalYmd): StatsSummary {
  const days = [...new Set(logs.map((l) => dayOf(l.reviewedAt)))].sort(compareYmd);
  return {
    all: accuracy(logs),
    last7: accuracy(withinDays(logs, today, 7, dayOf)),
    last30: accuracy(withinDays(logs, today, 30, dayOf)),
    studyDays: days.length,
    streak: studyStreak(logs, today, dayOf),
    wordsStudied: new Set(logs.map((l) => l.wordId)).size,
    firstDay: days[0] ?? null,
  };
}

export type LevelBucket = { key: 'new' | 'mastered' | number; count: number };

/**
 * 学習状況の内訳: 未学習 → レベルの小さい順 → 習得済み。
 * 自動の段階(levels)は0語でも行を出し、手動で指定したそれ以外のレベル(例: 5)は単語があるときだけ出す。
 */
export function levelDistribution(words: readonly Word[], levels: readonly number[]): LevelBucket[] {
  const byLevel = new Map<number, number>(levels.map((l): [number, number] => [l, 0]));
  let fresh = 0;
  let mastered = 0;
  for (const w of words) {
    if (w.mastered) mastered++;
    else if (w.level == null) fresh++;
    else byLevel.set(w.level, (byLevel.get(w.level) ?? 0) + 1);
  }
  const mid = [...byLevel].sort((a, b) => a[0] - b[0]).map(([key, count]) => ({ key, count }));
  return [{ key: 'new', count: fresh }, ...mid, { key: 'mastered', count: mastered }];
}

export type WeakWord = { word: Word; wrong: number; reviews: number };

/** 間違えた回数の多い単語(今ある単語のみ)。同数なら採点回数が少ない=正答率が低い順、さらに見出し語順。 */
export function weakWords(logs: readonly ReviewLog[], words: readonly Word[], limit: number): WeakWord[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const tally = new Map<string, { wrong: number; reviews: number }>();
  for (const l of logs) {
    // 「今日の単語をもう一度」の採点は数えない(苦手な単語の練習の対象 weakPracticeWords とそろえる)
    if (!byId.has(l.wordId) || l.mode === 'again') continue;
    const e = tally.get(l.wordId) ?? { wrong: 0, reviews: 0 };
    e.reviews++;
    if (!isLogCorrect(l)) e.wrong++;
    tally.set(l.wordId, e);
  }
  return [...tally]
    .filter(([, e]) => e.wrong > 0)
    .map(([id, e]) => ({ word: byId.get(id)!, ...e }))
    .sort((a, b) => b.wrong - a.wrong || a.reviews - b.reviews || a.word.word.localeCompare(b.word.word, 'ja'))
    .slice(0, limit);
}

/** 新しい順の採点記録。 */
export function recentLogs(logs: readonly ReviewLog[], limit: number): ReviewLog[] {
  return [...logs].sort((a, b) => (a.reviewedAt < b.reviewedAt ? 1 : a.reviewedAt > b.reviewedAt ? -1 : 0)).slice(0, limit);
}
