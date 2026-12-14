// 単語の追加・編集フォームの値と Word の相互変換、入力チェック。DOM に依存しない純粋関数のみ。
import { addDays, isYmd, type YMD } from './date';
import { isManualLevel } from './srs';
import { normalizeForSearch } from './wordFilter';
import type { Word } from './types';

/** 学習状況: 'new' = 未学習、数値 = そのレベル、'mastered' = 習得済み */
export type Progress = 'new' | 'mastered' | number;

export type WordForm = {
  word: string;
  focus: string;
  reading: string;
  meaning: string;
  chapterId: string | null;
  memo: string;
  needsFix: boolean;
  progress: Progress;
  /** YYYY-MM-DD。progress がレベルのときだけ使う。空なら今日 */
  nextDue: string;
};

export type FormError = 'wordRequired' | 'meaningRequired' | 'nextDueInvalid' | 'levelInvalid';

/** 単語の現在の学習状況。 */
export function progressOf(w: Pick<Word, 'mastered' | 'level'>): Progress {
  if (w.mastered) return 'mastered';
  if (w.level == null) return 'new';
  return w.level;
}

export function emptyForm(chapterId: string | null = null): WordForm {
  return { word: '', focus: '', reading: '', meaning: '', chapterId, memo: '', needsFix: false, progress: 'new', nextDue: '' };
}

export function formFromWord(w: Word): WordForm {
  return {
    word: w.word,
    focus: w.focus ?? '',
    reading: w.reading ?? '',
    meaning: w.meaning,
    chapterId: w.chapterId,
    memo: w.memo ?? '',
    needsFix: w.needsFix === true,
    progress: progressOf(w),
    nextDue: w.nextDue ?? '',
  };
}

/** 入力チェック。レベルは 1〜15 の整数(手動の指定は自動の段階 2・4・7・10・15 以外も選べる)。 */
export function validateForm(f: WordForm): FormError[] {
  const errors: FormError[] = [];
  if (f.word.trim() === '') errors.push('wordRequired');
  if (f.meaning.trim() === '') errors.push('meaningRequired');
  if (typeof f.progress === 'number') {
    if (!isManualLevel(f.progress)) errors.push('levelInvalid');
    if (f.nextDue.trim() !== '' && !isYmd(f.nextDue.trim())) errors.push('nextDueInvalid');
  }
  return errors;
}

const blankToNull = (s: string): string | null => (s.trim() === '' ? null : s.trim());

/**
 * フォームの値を単語に反映する。base が null なら新規作成。
 * 学習状況の扱い:
 * - 未学習: level=null, lastReviewed=null, nextDue=null(当日の出題対象になる)
 * - レベル: nextDue はフォームの値(空なら、同じレベルのままなら元の値、変えたなら今日+レベルの日数)。lastReviewed は変えない
 * - 習得済み: level=null, nextDue=null
 * 入力チェックは validateForm で先に行うこと。
 */
export function applyForm(
  base: Word | null,
  f: WordForm,
  ctx: { id: string; deckId: string; nowIso: string; today: YMD },
): Word {
  const common = {
    word: f.word.trim(),
    focus: blankToNull(f.focus),
    reading: blankToNull(f.reading),
    meaning: f.meaning.trim(),
    chapterId: f.chapterId,
    updatedAt: ctx.nowIso,
  };
  const prev: Word = base ?? {
    id: ctx.id,
    deckId: ctx.deckId,
    ...common,
    level: null,
    mastered: false,
    lastReviewed: null,
    nextDue: null,
    createdAt: ctx.nowIso,
  };
  const next: Word = { ...prev, ...common };

  // 任意項目は空なら持たない
  const memo = blankToNull(f.memo);
  if (memo == null) delete next.memo;
  else next.memo = memo;
  if (f.needsFix) next.needsFix = true;
  else delete next.needsFix;

  // 学習状況は変わったときだけ触る(変えていなければ SRS の状態をそのまま保つ)
  const before = progressOf(prev);
  const dueInput = f.nextDue.trim();
  if (f.progress === 'mastered') {
    if (before !== 'mastered') Object.assign(next, { mastered: true, level: null, nextDue: null });
  } else if (f.progress === 'new') {
    if (before !== 'new') Object.assign(next, { mastered: false, level: null, lastReviewed: null, nextDue: null });
  } else {
    const nextDue = dueInput !== '' ? dueInput : before === f.progress && prev.nextDue ? prev.nextDue : addDays(ctx.today, f.progress);
    Object.assign(next, { mastered: false, level: f.progress, nextDue });
  }
  return next;
}

/** 同じ見出し語(表記ゆれを無視)の単語。重複の警告用。 */
export function findDuplicates(words: readonly Word[], text: string, excludeId: string | null): Word[] {
  const key = normalizeForSearch(text);
  if (key === '') return [];
  return words.filter((w) => w.id !== excludeId && normalizeForSearch(w.word) === key);
}

/** フォームの値が元の単語から変わったか(戻るときの確認用)。 */
export function isFormDirty(initial: WordForm, current: WordForm): boolean {
  return (Object.keys(initial) as (keyof WordForm)[]).some((k) => initial[k] !== current[k]);
}
