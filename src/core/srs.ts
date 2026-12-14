// SRS(間隔反復)の学習ロジック。DOM に依存しない純粋関数のみ。
import { addDays, compareYmd, diffDays, isoToLocalYmd, type YMD } from './date';
import { LEVEL_MAX, LEVEL_MIN, type OnWrong, type ReviewLog, type Word } from './types';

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

export type LevelChange = { level: number | null; mastered: boolean };

/**
 * 正解・不正解によるレベルの変化(通常の復習)。
 * 手動で指定した LEVELS に無いレベル(例: 5)からも動く:
 * - 正解: それより大きい次の段階へ(5 → 7)。15 以上の次は mastered
 * - 不正解 'reset': LEVELS[0](2)へ。'down': それより小さい段階へ(5 → 4、4 → 2)
 * - 不正解で今より長い間隔にはしない(レベル1で×なら1のまま)
 */
export function nextLevel(
  current: number | null,
  correct: boolean,
  opts: SrsOptions,
): LevelChange {
  const { levels } = opts;
  if (levels.length === 0) throw new Error('levels is empty');
  if (correct) {
    const next = levels.find((l) => current == null || l > current);
    if (next == null) return { level: null, mastered: true };
    return { level: next, mastered: false };
  }
  let level: number;
  if (opts.onWrong === 'down') {
    const lower = current == null ? [] : levels.filter((l) => l < current);
    level = lower.length ? lower[lower.length - 1] : levels[0];
  } else {
    level = levels[0];
  }
  if (current != null && current < level) level = current;
  return { level, mastered: false };
}

/** 手動で指定できるレベルか(1〜15 の整数)。 */
export function isManualLevel(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= LEVEL_MIN && v <= LEVEL_MAX;
}

/** 手動で指定できるレベルの一覧 [1, 2, …, 15]。 */
export function manualLevels(): number[] {
  return Array.from({ length: LEVEL_MAX - LEVEL_MIN + 1 }, (_, i) => LEVEL_MIN + i);
}

/** 学習画面で指定する行き先: レベル(1〜15)または習得済み。 */
export type ManualTarget = number | 'mastered';

/**
 * 採点の結果のレベルを、学習画面で指定した値で上書きする。○× の記録はそのまま残し、
 * level・mastered・nextDue(=今日+指定したレベル、習得済みなら null)と履歴の levelAfter・masteredAfter を変え、
 * 履歴に manualLevel=true を付ける。
 */
export function overrideLevel(result: AnswerResult, target: ManualTarget, today: YMD): AnswerResult {
  if (target !== 'mastered' && !isManualLevel(target)) throw new Error(`invalid level: ${String(target)}`);
  const word: Word =
    target === 'mastered'
      ? { ...result.word, level: null, mastered: true, nextDue: null }
      : { ...result.word, level: target, mastered: false, nextDue: addDays(today, target) };
  return {
    word,
    log: { ...result.log, levelAfter: word.level, masteredAfter: word.mastered, manualLevel: true },
  };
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

/** 新しい単語(一度も採点していない単語)か: 未習得で level が無い。 */
export function isNewWord(word: Pick<Word, 'mastered' | 'level'>): boolean {
  return !word.mastered && word.level == null;
}

/** 今日の採点の集計。reviewed = 採点した単語の数、newIntroduced = そのうち今日はじめて採点した新しい単語の数(どちらも同じ単語は1回)。 */
export type TodayCounts = { reviewed: number; newIntroduced: number };

export function countToday(
  logs: readonly Pick<ReviewLog, 'wordId' | 'reviewedAt' | 'levelBefore' | 'mode'>[],
  day: YMD,
  dayOf: (iso: string) => YMD = isoToLocalYmd,
): TodayCounts {
  const reviewed = new Set<string>();
  const introduced = new Set<string>();
  for (const l of logs) {
    // 習得済みの見直し・苦手な単語の練習(mode あり)は1日の上限に数えない(countQuotaReviews と同じ)
    if (l.mode != null || dayOf(l.reviewedAt) !== day) continue;
    reviewed.add(l.wordId);
    // 採点前の level が無い = 新しい単語として初めて採点した
    if (l.levelBefore == null) introduced.add(l.wordId);
  }
  return { reviewed: reviewed.size, newIntroduced: introduced.size };
}

/**
 * 今日まだ出題できる数。total = 全体の残り(dailyLimit − 今日採点した数)、
 * newWords = そのうち新しい単語に使える数(newPerDay − 今日はじめて採点した新しい単語の数。total を超えない。newPerDay が null なら total)。
 */
export type DailyQuota = { total: number; newWords: number };

export function dailyQuota(settings: { dailyLimit: number; newPerDay: number | null }, counts: TodayCounts): DailyQuota {
  const total = remainingQuota(settings.dailyLimit, counts.reviewed);
  if (settings.newPerDay == null) return { total, newWords: total };
  const newWords = Math.min(total, Math.max(0, Math.floor(settings.newPerDay) - counts.newIntroduced));
  return { total, newWords };
}

function toQuota(q: number | DailyQuota): DailyQuota {
  const total = Math.max(0, Math.floor(typeof q === 'number' ? q : q.total));
  const newWords = typeof q === 'number' ? total : Math.min(total, Math.max(0, Math.floor(q.newWords)));
  return { total, newWords };
}

/**
 * 出題する単語を選ぶ。新しい単語の枠が全体より小さいときは、枠を復習(採点したことのある単語)に優先して使い、余った枠に新しい単語を newWords 件まで入れる。
 * 選んだ単語の並び順は「期限切れ日数の多い順、同じなら乱数」。
 * quota に数を渡したときは新しい単語の上限を設けない。
 * rng は 0 以上 1 未満を返す関数(テストで固定できるように注入する)。
 */
export function selectDueWords(
  words: readonly Word[],
  today: YMD,
  quota: number | DailyQuota,
  rng: () => number = Math.random,
): Word[] {
  const q = toQuota(quota);
  const keyed = words
    .filter((w) => isDue(w, today))
    .map((w) => ({ w, overdue: overdueDays(w, today), r: rng() }));
  const order = (a: (typeof keyed)[number], b: (typeof keyed)[number]) => b.overdue - a.overdue || a.r - b.r;
  keyed.sort(order);
  // 新しい単語の枠が全体と同じ(上限なし)なら、従来どおり区別せずに並び順で選ぶ
  if (q.newWords >= q.total) return keyed.slice(0, q.total).map((k) => k.w);
  const reviews = keyed.filter((k) => !isNewWord(k.w)).slice(0, q.total);
  const fresh = keyed.filter((k) => isNewWord(k.w)).slice(0, Math.min(q.newWords, q.total - reviews.length));
  return [...reviews, ...fresh].sort(order).map((k) => k.w);
}

/** 今日の出題数(selectDueWords で選ばれる件数)。ホームとアイコンの件数に使う。 */
export function countTodayQuestions(words: readonly Word[], today: YMD, quota: DailyQuota): number {
  const q = toQuota(quota);
  let reviews = 0;
  let fresh = 0;
  for (const w of words) {
    if (!isDue(w, today)) continue;
    if (isNewWord(w)) fresh++;
    else reviews++;
  }
  const r = Math.min(reviews, q.total);
  return r + Math.min(fresh, q.newWords, q.total - r);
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
