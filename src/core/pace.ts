// 目標日から逆算するペース(docs/01 §6 の10)。DOMに依存しない純粋関数のみ。
import { addDays, compareYmd, diffDays, isYmd, type YMD } from './date';
import { isNewWord } from './srs';
import type { Word } from './types';

export type PaceStatus =
  /** 目標日が今日より前 */
  | 'past'
  /** 新しい単語が無く、学習中の単語もすべて間に合う */
  | 'done'
  /** 新しい単語が残っているが、今日始めても最短日数に足りない */
  | 'tooLate'
  | 'ok';

export type Pace = {
  status: PaceStatus;
  target: YMD;
  /** 今日から目標日までの日数(目標日が今日なら 0) */
  daysLeft: number;
  /** 1語を習得するまでの最短日数(全部正解したとき)= LEVELS の合計。既定は 2+4+7+10+15 = 38 */
  minDays: number;
  /** まだ一度も学習していない単語の数 */
  newWords: number;
  /** 学習中(レベルがあり、習得済みでない)の単語の数 */
  learning: number;
  /** 学習中のうち、全部正解しても目標日までに習得できない単語の数 */
  learningLate: number;
  /** 新しい単語を始められる最後の日(目標日 − 最短日数) */
  lastStart: YMD;
  /** 今日から lastStart までに新しい単語を始められる日数(今日を含む)。0 以下なら間に合わない */
  startDays: number;
  /** 必要な1日の新しい単語の数(切り上げ)。新しい単語が無い・間に合わないときは null */
  perDay: number | null;
  /** 新しい単語を今日全部始めたときに習得できる最も早い日(= 今日 + 最短日数) */
  earliestTarget: YMD;
  /** perDay で進めたときの1日の採点数の目安(新しい単語1語につき、習得までに LEVELS の数 + 1 回採点する) */
  peakReviews: number | null;
};

/** 自動の段階(LEVELS)の合計 = 新しい単語を習得するまでの最短日数。 */
export function minDaysToMaster(levels: readonly number[]): number {
  return levels.reduce((s, n) => s + n, 0);
}

/**
 * 学習中の単語を全部正解したときに習得できる最も早い日。
 * 次の復習日(期限切れなら今日)に正解し、そこから今より大きい段階を順にたどる(§5 正解の規則)。
 * 新しい単語は今日始めたとき(今日 + 最短日数)、習得済みは null。
 */
export function earliestMastery(word: Pick<Word, 'mastered' | 'level' | 'nextDue'>, today: YMD, levels: readonly number[]): YMD | null {
  if (word.mastered) return null;
  if (isNewWord(word)) return addDays(today, minDaysToMaster(levels));
  const level = word.level as number;
  const start = word.nextDue && compareYmd(word.nextDue, today) > 0 ? word.nextDue : today;
  const rest = levels.filter((n) => n > level).reduce((s, n) => s + n, 0);
  return addDays(start, rest);
}

/** 単語帳の目標日に向けたペース。target は YYYY-MM-DD。 */
export function computePace(words: readonly Pick<Word, 'mastered' | 'level' | 'nextDue'>[], today: YMD, target: YMD, levels: readonly number[]): Pace {
  const minDays = minDaysToMaster(levels);
  const daysLeft = diffDays(today, target);
  let newWords = 0;
  let learning = 0;
  let learningLate = 0;
  for (const w of words) {
    if (w.mastered) continue;
    if (isNewWord(w)) {
      newWords++;
      continue;
    }
    learning++;
    const e = earliestMastery(w, today, levels);
    if (e && compareYmd(e, target) > 0) learningLate++;
  }
  const lastStart = addDays(target, -minDays);
  const startDays = daysLeft - minDays + 1;
  const status: PaceStatus =
    daysLeft < 0 ? 'past' : newWords === 0 ? (learningLate === 0 ? 'done' : 'ok') : startDays <= 0 ? 'tooLate' : 'ok';
  const perDay = status === 'ok' && newWords > 0 ? Math.ceil(newWords / startDays) : null;
  return {
    status,
    target,
    daysLeft,
    minDays,
    newWords,
    learning,
    learningLate,
    lastStart,
    startDays,
    perDay,
    earliestTarget: addDays(today, minDays),
    peakReviews: perDay == null ? null : perDay * (levels.length + 1),
  };
}

/** 入力された目標日の検証。空欄は「目標日なし」(null)。今日より前は受け付けない。 */
export function parseTargetDate(raw: string, today: YMD): { ok: true; value: YMD | null } | { ok: false; error: 'invalid' | 'past' } {
  const s = raw.trim();
  if (s === '') return { ok: true, value: null };
  if (!isYmd(s)) return { ok: false, error: 'invalid' };
  if (compareYmd(s, today) < 0) return { ok: false, error: 'past' };
  return { ok: true, value: s };
}
