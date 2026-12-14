// SRS(間隔反復)の学習ロジック。DOM に依存しない純粋関数のみ。
import { addDays, compareYmd, diffDays, isoToLocalYmd, type YMD } from './date';
import type { OnWrong, ReviewLog, Word } from './types';

export type SrsOptions = {
  levels: readonly number[];
  onWrong: OnWrong;
};

/** 読みと意味の採点から総合の正誤を決める。読みが無い単語は意味だけで判定する。 */
export function isAnswerCorrect(readingOk: boolean | null, meaningOk: boolean): boolean {
  return meaningOk && readingOk !== false;
}

/** 単語に読みがあり、読みも採点する必要があるか。 */
export function hasReading(word: Pick<Word, 'reading'>): boolean {
  return word.reading != null && word.reading.trim() !== '';
}

/** 現在のレベルの LEVELS 上の位置。LEVELS に無い値は、それ以下で最大のレベルの位置とみなす(どれより小さければ -1)。 */
function levelIndex(level: number | null, levels: readonly number[]): number {
  if (level == null) return -1;
  const exact = levels.indexOf(level);
  if (exact >= 0) return exact;
  let idx = -1;
  levels.forEach((l, i) => {
    if (l <= level) idx = i;
  });
  return idx;
}

export type LevelChange = { level: number | null; mastered: boolean };

/** 正解・不正解によるレベルの変化(通常の復習)。 */
export function nextLevel(
  current: number | null,
  correct: boolean,
  opts: SrsOptions,
): LevelChange {
  const { levels } = opts;
  if (levels.length === 0) throw new Error('levels is empty');
  const idx = levelIndex(current, levels);
  if (correct) {
    const next = idx + 1;
    if (next >= levels.length) return { level: null, mastered: true };
    return { level: levels[next], mastered: false };
  }
  if (opts.onWrong === 'down') {
    return { level: levels[Math.max(0, idx - 1)], mastered: false };
  }
  return { level: levels[0], mastered: false };
}

export type AnswerResult = { word: Word; log: Omit<ReviewLog, 'id'> };

/**
 * 通常の復習で採点したときの単語の更新。
 * 更新後は lastReviewed=今日、nextDue=今日+level(mastered なら null)。
 */
export function applyAnswer(
  word: Word,
  readingOk: boolean | null,
  meaningOk: boolean,
  today: YMD,
  nowIso: string,
  opts: SrsOptions,
): AnswerResult {
  const rOk = hasReading(word) ? readingOk : null;
  const correct = isAnswerCorrect(rOk, meaningOk);
  const change = nextLevel(word.mastered ? null : word.level, correct, opts);
  const updated: Word = {
    ...word,
    level: change.level,
    mastered: change.mastered,
    lastReviewed: today,
    nextDue: change.mastered || change.level == null ? null : addDays(today, change.level),
    updatedAt: nowIso,
  };
  return {
    word: updated,
    log: {
      wordId: word.id,
      deckId: word.deckId,
      reviewedAt: nowIso,
      readingOk: rOk,
      meaningOk,
      levelBefore: word.level,
      levelAfter: updated.level,
      masteredAfter: updated.mastered,
    },
  };
}

/**
 * 「習得済みの見直し」モードでの更新。○ならレベルを変えない(lastReviewed のみ更新)。
 * ×なら mastered を解除し、最初のレベル(既定2)に戻す。
 */
export function applyMasteredReview(
  word: Word,
  readingOk: boolean | null,
  meaningOk: boolean,
  today: YMD,
  nowIso: string,
  opts: Pick<SrsOptions, 'levels'>,
): AnswerResult {
  const rOk = hasReading(word) ? readingOk : null;
  const correct = isAnswerCorrect(rOk, meaningOk);
  const first = opts.levels[0];
  const updated: Word = correct
    ? { ...word, lastReviewed: today, updatedAt: nowIso }
    : {
        ...word,
        mastered: false,
        level: first,
        lastReviewed: today,
        nextDue: addDays(today, first),
        updatedAt: nowIso,
      };
  return {
    word: updated,
    log: {
      wordId: word.id,
      deckId: word.deckId,
      reviewedAt: nowIso,
      readingOk: rOk,
      meaningOk,
      levelBefore: word.level,
      levelAfter: updated.level,
      masteredAfter: updated.mastered,
      mode: 'mastered',
    },
  };
}

/**
 * 1日の上限に数える「その日に採点した単語の数」(同じ単語は1回)。
 * 習得済みの見直し(mode='mastered')・苦手な単語の練習(mode='weak')の採点は自主的な追加学習なので数えない。
 */
export function countQuotaReviews(
  logs: readonly Pick<ReviewLog, 'wordId' | 'reviewedAt' | 'mode'>[],
  day: YMD,
  dayOf: (iso: string) => YMD = isoToLocalYmd,
): number {
  const ids = new Set<string>();
  for (const l of logs) if (l.mode == null && dayOf(l.reviewedAt) === day) ids.add(l.wordId);
  return ids.size;
}

/** 習得済みの見直しで選べる語数: 10・20 のうち習得済みの数より少ないもの + 「すべて」(=習得済みの数)。 */
export function masteredSessionSizes(masteredCount: number): number[] {
  const n = Math.max(0, Math.floor(masteredCount));
  if (n === 0) return [];
  return [...[10, 20].filter((x) => x < n), n];
}

/** 出題対象か: mastered=false かつ nextDue ≦ 今日(nextDue が無い新規語も対象)。 */
export function isDue(word: Word, today: YMD): boolean {
  if (word.mastered) return false;
  if (word.nextDue == null) return true;
  return compareYmd(word.nextDue, today) <= 0;
}

/** 期限切れ日数。今日が期限なら 0、nextDue が無ければ 0。 */
export function overdueDays(word: Word, today: YMD): number {
  if (word.nextDue == null) return 0;
  return Math.max(0, diffDays(word.nextDue, today));
}

/** 1日の上限から、今日すでに復習した件数を引いた残り。 */
export function remainingQuota(dailyLimit: number, reviewedToday: number): number {
  return Math.max(0, Math.floor(dailyLimit) - reviewedToday);
}

/**
 * 出題する単語を選ぶ。並び順は「期限切れ日数の多い順、同じなら乱数」。limit 件までに絞る。
 * rng は 0 以上 1 未満を返す関数(テストで固定できるように注入する)。
 */
export function selectDueWords(
  words: readonly Word[],
  today: YMD,
  limit: number,
  rng: () => number = Math.random,
): Word[] {
  const keyed = words
    .filter((w) => isDue(w, today))
    .map((w) => ({ w, overdue: overdueDays(w, today), r: rng() }));
  keyed.sort((a, b) => b.overdue - a.overdue || a.r - b.r);
  return keyed.slice(0, Math.max(0, Math.floor(limit))).map((k) => k.w);
}

/** 習得済みの見直し用に、習得済みの単語を乱数順で limit 件まで選ぶ。 */
export function selectMasteredWords(
  words: readonly Word[],
  limit: number,
  rng: () => number = Math.random,
): Word[] {
  return words
    .filter((w) => w.mastered)
    .map((w) => ({ w, r: rng() }))
    .sort((a, b) => a.r - b.r)
    .slice(0, Math.max(0, Math.floor(limit)))
    .map((k) => k.w);
}

export type Stats = {
  total: number;
  due: number; // 出題対象(今日が期限 + 期限切れ + 新規)
  overdue: number; // nextDue < 今日
  mastered: number;
};

export function computeStats(words: readonly Word[], today: YMD): Stats {
  let due = 0;
  let overdue = 0;
  let mastered = 0;
  for (const w of words) {
    if (w.mastered) mastered++;
    if (isDue(w, today)) due++;
    if (!w.mastered && w.nextDue != null && compareYmd(w.nextDue, today) < 0) overdue++;
  }
  return { total: words.length, due, overdue, mastered };
}

export type ChapterProgress = {
  chapterId: string | null;
  total: number;
  mastered: number;
  due: number;
};

export function chapterProgress(words: readonly Word[], today: YMD): ChapterProgress[] {
  const map = new Map<string | null, ChapterProgress>();
  for (const w of words) {
    const key = w.chapterId ?? null;
    let p = map.get(key);
    if (!p) {
      p = { chapterId: key, total: 0, mastered: 0, due: 0 };
      map.set(key, p);
    }
    p.total++;
    if (w.mastered) p.mastered++;
    if (isDue(w, today)) p.due++;
  }
  return [...map.values()];
}

/** ヒント: 文字数を「・」で伏せる(空白はそのまま残す)。 */
export function maskHint(s: string | null): string {
  if (!s) return '';
  return Array.from(s)
    .map((ch) => (/\s/.test(ch) ? ch : '・'))
    .join('');
}

/** 見出し語を focus の前・focus・後ろに分ける。focus が見つからなければ null。 */
export function splitFocus(
  word: string,
  focus: string | null,
): { before: string; focus: string; after: string } | null {
  if (!focus) return null;
  const i = word.indexOf(focus);
  if (i < 0) return null;
  return { before: word.slice(0, i), focus, after: word.slice(i + focus.length) };
}
