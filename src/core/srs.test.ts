import { describe, expect, it } from 'vitest';
import {
  applyAnswer,
  applyMasteredReview,
  chapterProgress,
  computeStats,
  countToday,
  countTodayQuestions,
  dailyQuota,
  isNewWord,
  countQuotaReviews,
  isAnswerCorrect,
  isDue,
  maskHint,
  masteredSessionSizes,
  nextLevel,
  isManualLevel,
  manualLevels,
  overrideLevel,
  remainingQuota,
  selectDueWords,
  selectMasteredWords,
  splitFocus,
} from './srs';
import { DEFAULT_LEVELS, type Word } from './types';

const reset = { levels: DEFAULT_LEVELS, onWrong: 'reset' as const };
const down = { levels: DEFAULT_LEVELS, onWrong: 'down' as const };
const TODAY = '2026-12-14';
const NOW = '2026-12-14T09:00:00.000Z';

function w(p: Partial<Word> & { id: string }): Word {
  return {
    deckId: 'd1',
    word: `語${p.id}`,
    focus: null,
    reading: 'yomi',
    meaning: 'sens',
    chapterId: 'c1',
    level: 2,
    mastered: false,
    lastReviewed: null,
    nextDue: TODAY,
    createdAt: '2026-04-10T00:00:00',
    updatedAt: '2026-04-10T00:00:00',
    ...p,
  };
}

/** 決まった順に値を返す乱数 */
function seq(...vals: number[]): () => number {
  let i = 0;
  return () => vals[i++ % vals.length];
}

describe('isAnswerCorrect', () => {
  it('読み・意味の両方○で正解、読みが無ければ意味だけ', () => {
    expect(isAnswerCorrect(true, true)).toBe(true);
    expect(isAnswerCorrect(false, true)).toBe(false);
    expect(isAnswerCorrect(true, false)).toBe(false);
    expect(isAnswerCorrect(null, true)).toBe(true);
    expect(isAnswerCorrect(null, false)).toBe(false);
  });
});

describe('nextLevel', () => {
  it('正解で1段上げ、15の次は mastered', () => {
    expect(nextLevel(2, true, reset)).toEqual({ level: 4, mastered: false });
    expect(nextLevel(4, true, reset)).toEqual({ level: 7, mastered: false });
    expect(nextLevel(10, true, reset)).toEqual({ level: 15, mastered: false });
    expect(nextLevel(15, true, reset)).toEqual({ level: null, mastered: true });
  });

  it("不正解 'reset' は2に戻す", () => {
    expect(nextLevel(10, false, reset)).toEqual({ level: 2, mastered: false });
    expect(nextLevel(2, false, reset)).toEqual({ level: 2, mastered: false });
  });

  it("不正解 'down' は1段下げる(2より下には下げない)", () => {
    expect(nextLevel(10, false, down)).toEqual({ level: 7, mastered: false });
    expect(nextLevel(4, false, down)).toEqual({ level: 2, mastered: false });
    expect(nextLevel(2, false, down)).toEqual({ level: 2, mastered: false });
  });

  it('nullは正解で2', () => {
    expect(nextLevel(null, true, reset)).toEqual({ level: 2, mastered: false });
    expect(nextLevel(null, false, down)).toEqual({ level: 2, mastered: false });
  });

  it('手動で指定した段階外のレベル: 正解はそれより大きい次の段階へ', () => {
    expect(nextLevel(1, true, reset)).toEqual({ level: 2, mastered: false });
    expect(nextLevel(3, true, reset)).toEqual({ level: 4, mastered: false });
    expect(nextLevel(5, true, reset)).toEqual({ level: 7, mastered: false });
    expect(nextLevel(8, true, reset)).toEqual({ level: 10, mastered: false });
    expect(nextLevel(14, true, reset)).toEqual({ level: 15, mastered: false });
  });

  it("手動で指定した段階外のレベル: 不正解 'reset' は2、'down' はそれより小さい段階へ", () => {
    expect(nextLevel(5, false, reset)).toEqual({ level: 2, mastered: false });
    expect(nextLevel(14, false, reset)).toEqual({ level: 2, mastered: false });
    expect(nextLevel(5, false, down)).toEqual({ level: 4, mastered: false });
    expect(nextLevel(14, false, down)).toEqual({ level: 10, mastered: false });
    expect(nextLevel(3, false, down)).toEqual({ level: 2, mastered: false });
  });

  it('不正解で今より長い間隔にはしない(レベル1で×なら1のまま)', () => {
    expect(nextLevel(1, false, reset)).toEqual({ level: 1, mastered: false });
    expect(nextLevel(1, false, down)).toEqual({ level: 1, mastered: false });
  });
});

describe('applyAnswer', () => {
  it('正解: level を上げ、lastReviewed=今日、nextDue=今日+level', () => {
    const { word, log } = applyAnswer(w({ id: 'a', level: 7 }), true, true, TODAY, NOW, reset);
    expect(word.level).toBe(10);
    expect(word.lastReviewed).toBe(TODAY);
    expect(word.nextDue).toBe('2026-12-24');
    expect(word.updatedAt).toBe(NOW);
    expect(log).toEqual({
      wordId: 'a',
      deckId: 'd1',
      reviewedAt: NOW,
      readingOk: true,
      meaningOk: true,
      levelBefore: 7,
      levelAfter: 10,
      masteredAfter: false,
    });
  });

  it('15で正解すると mastered になり nextDue=null', () => {
    const { word } = applyAnswer(w({ id: 'a', level: 15 }), true, true, TODAY, NOW, reset);
    expect(word.mastered).toBe(true);
    expect(word.level).toBeNull();
    expect(word.nextDue).toBeNull();
  });

  it('読みだけ×でも不正解。reset なら2、nextDue=今日+2', () => {
    const { word } = applyAnswer(w({ id: 'a', level: 10 }), false, true, TODAY, NOW, reset);
    expect(word.level).toBe(2);
    expect(word.nextDue).toBe('2026-12-16');
  });

  it('読みが無い単語は readingOk を null として記録し、意味だけで判定', () => {
    const { word, log } = applyAnswer(w({ id: 'a', reading: null, level: 4 }), false, true, TODAY, NOW, reset);
    expect(log.readingOk).toBeNull();
    expect(word.level).toBe(7);
  });

  it('元の単語オブジェクトは変更しない', () => {
    const orig = w({ id: 'a', level: 4 });
    const copy = { ...orig };
    applyAnswer(orig, true, true, TODAY, NOW, reset);
    expect(orig).toEqual(copy);
  });
});

describe('手動のレベル指定', () => {
  it('isManualLevel は 1〜15 の整数だけ', () => {
    expect(manualLevels()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    for (const v of manualLevels()) expect(isManualLevel(v)).toBe(true);
    for (const v of [0, 16, 2.5, NaN, '4', null]) expect(isManualLevel(v)).toBe(false);
  });

  it('overrideLevel: ○×はそのまま、レベルと次回(今日+指定)と履歴の levelAfter を上書きし manualLevel を付ける', () => {
    const r = overrideLevel(applyAnswer(w({ id: 'a', level: 7 }), false, true, TODAY, NOW, reset), 5, TODAY);
    expect(r.word).toMatchObject({ level: 5, mastered: false, lastReviewed: TODAY, nextDue: '2026-12-19', updatedAt: NOW });
    expect(r.log).toEqual({ wordId: 'a', deckId: 'd1', reviewedAt: NOW, readingOk: false, meaningOk: true, levelBefore: 7, levelAfter: 5, masteredAfter: false, manualLevel: true });
  });

  it('overrideLevel: 習得済みを指定すると level と nextDue を null', () => {
    const r = overrideLevel(applyAnswer(w({ id: 'a', level: 2 }), true, true, TODAY, NOW, reset), 'mastered', TODAY);
    expect(r.word).toMatchObject({ level: null, mastered: true, nextDue: null });
    expect(r.log).toMatchObject({ levelBefore: 2, levelAfter: null, masteredAfter: true, manualLevel: true });
  });

  it('overrideLevel: 習得済みの見直しで×でも、指定したレベルにする(mode はそのまま)', () => {
    const m = w({ id: 'm', mastered: true, level: null, nextDue: null });
    const r = overrideLevel(applyMasteredReview(m, true, false, TODAY, NOW, reset), 1, TODAY);
    expect(r.word).toMatchObject({ level: 1, mastered: false, nextDue: '2026-12-15' });
    expect(r.log).toMatchObject({ mode: 'mastered', levelAfter: 1, manualLevel: true });
  });

  it('overrideLevel: 範囲外のレベルはエラー', () => {
    const base = applyAnswer(w({ id: 'a', level: 2 }), true, true, TODAY, NOW, reset);
    expect(() => overrideLevel(base, 0, TODAY)).toThrow();
    expect(() => overrideLevel(base, 16, TODAY)).toThrow();
  });
});

describe('applyMasteredReview', () => {
  const m = w({ id: 'm', mastered: true, level: null, nextDue: null });
  it('○ならレベルを変えない', () => {
    const { word } = applyMasteredReview(m, true, true, TODAY, NOW, reset);
    expect(word.mastered).toBe(true);
    expect(word.level).toBeNull();
    expect(word.nextDue).toBeNull();
    expect(word.lastReviewed).toBe(TODAY);
  });
  it('×なら mastered を解除して level=2', () => {
    const { word, log } = applyMasteredReview(m, true, false, TODAY, NOW, reset);
    expect(word.mastered).toBe(false);
    expect(word.level).toBe(2);
    expect(word.nextDue).toBe('2026-12-16');
    expect(log.masteredAfter).toBe(false);
  });
  it('学習履歴に mode=mastered を付ける(○でも×でも)', () => {
    expect(applyMasteredReview(m, true, true, TODAY, NOW, reset).log.mode).toBe('mastered');
    expect(applyMasteredReview(m, false, true, TODAY, NOW, reset).log.mode).toBe('mastered');
  });
  it('読みが無い単語は意味だけで判定し readingOk=null', () => {
    const noReading = { ...m, reading: null };
    const { word, log } = applyMasteredReview(noReading, false, true, TODAY, NOW, reset);
    expect(word.mastered).toBe(true);
    expect(log.readingOk).toBeNull();
  });
  it('元の単語を変更しない', () => {
    const copy = { ...m };
    applyMasteredReview(m, true, false, TODAY, NOW, reset);
    expect(m).toEqual(copy);
  });
  it('通常の採点には mode を付けない', () => {
    expect(applyAnswer(w({ id: 'a' }), true, true, TODAY, NOW, reset).log.mode).toBeUndefined();
  });
});

describe('countQuotaReviews(1日の上限に数える採点)', () => {
  const dayOf = (iso: string) => iso.slice(0, 10);
  const log = (wordId: string, reviewedAt: string, mode?: 'mastered' | 'weak') => ({ wordId, reviewedAt, mode });
  it('同じ単語は1回、別の日は数えない', () => {
    const logs = [log('a', '2026-12-14T01:00'), log('a', '2026-12-14T02:00'), log('b', '2026-12-14T03:00'), log('c', '2026-12-13T03:00')];
    expect(countQuotaReviews(logs, TODAY, dayOf)).toBe(2);
  });
  it('習得済みの見直しの採点は数えない', () => {
    const logs = [log('a', '2026-12-14T01:00', 'mastered'), log('b', '2026-12-14T01:00', 'mastered'), log('c', '2026-12-14T01:00')];
    expect(countQuotaReviews(logs, TODAY, dayOf)).toBe(1);
  });
  it('苦手な単語の練習の採点も数えない', () => {
    const logs = [log('a', '2026-12-14T01:00', 'weak'), log('b', '2026-12-14T01:00', 'weak'), log('c', '2026-12-14T01:00')];
    expect(countQuotaReviews(logs, TODAY, dayOf)).toBe(1);
  });
  it('見直しで×になり、同じ日に通常の復習でも採点した単語は1回数える', () => {
    const logs = [log('a', '2026-12-14T01:00', 'mastered'), log('a', '2026-12-14T05:00')];
    expect(countQuotaReviews(logs, TODAY, dayOf)).toBe(1);
  });
});

describe('masteredSessionSizes(見直しの語数の選択肢)', () => {
  it('0語なら選択肢なし', () => expect(masteredSessionSizes(0)).toEqual([]));
  it('10語以下は「すべて」だけ', () => {
    expect(masteredSessionSizes(3)).toEqual([3]);
    expect(masteredSessionSizes(10)).toEqual([10]);
  });
  it('11〜20語は 10 と すべて', () => expect(masteredSessionSizes(15)).toEqual([10, 15]));
  it('21語以上は 10・20・すべて', () => expect(masteredSessionSizes(42)).toEqual([10, 20, 42]));
});

describe('出題対象の抽出と並び順', () => {
  const words = [
    w({ id: 'today', nextDue: TODAY }),
    w({ id: 'future', nextDue: '2026-12-15' }),
    w({ id: 'old', nextDue: '2026-07-23' }),
    w({ id: 'mid1', nextDue: '2026-12-01' }),
    w({ id: 'mid2', nextDue: '2026-12-01' }),
    w({ id: 'mastered', mastered: true, level: null, nextDue: null }),
    w({ id: 'new', nextDue: null }),
  ];

  it('isDue: mastered=false かつ nextDue ≦ 今日', () => {
    expect(words.filter((x) => isDue(x, TODAY)).map((x) => x.id)).toEqual([
      'today',
      'old',
      'mid1',
      'mid2',
      'new',
    ]);
  });

  it('期限切れ日数の多い順、同じなら乱数順', () => {
    // 乱数は filter 後の順(today, old, mid1, mid2, new)に割り当てられる
    const a = selectDueWords(words, TODAY, 99, seq(0.5, 0.5, 0.9, 0.1, 0.2));
    expect(a.map((x) => x.id)).toEqual(['old', 'mid2', 'mid1', 'new', 'today']);
    const b = selectDueWords(words, TODAY, 99, seq(0.1, 0.5, 0.1, 0.9, 0.2));
    expect(b.map((x) => x.id)).toEqual(['old', 'mid1', 'mid2', 'today', 'new']);
  });

  it('limit 件に絞る', () => {
    expect(selectDueWords(words, TODAY, 2, seq(0.5)).map((x) => x.id)).toEqual(['old', 'mid1']);
    expect(selectDueWords(words, TODAY, 0)).toEqual([]);
  });

  it('remainingQuota', () => {
    expect(remainingQuota(30, 0)).toBe(30);
    expect(remainingQuota(30, 12)).toBe(18);
    expect(remainingQuota(30, 40)).toBe(0);
  });

  it('selectMasteredWords は習得済みのみ', () => {
    expect(selectMasteredWords(words, 10).map((x) => x.id)).toEqual(['mastered']);
  });

  it('computeStats', () => {
    expect(computeStats(words, TODAY)).toEqual({ total: 7, due: 5, overdue: 3, mastered: 1 });
  });

  it('chapterProgress', () => {
    const p = chapterProgress([...words, w({ id: 'x', chapterId: 'c2', mastered: true, level: null, nextDue: null })], TODAY);
    expect(p).toEqual([
      { chapterId: 'c1', total: 7, mastered: 1, due: 5 },
      { chapterId: 'c2', total: 1, mastered: 1, due: 0 },
    ]);
  });
});

describe('表示用ヘルパー', () => {
  it('maskHint は文字数を・で伏せ、空白は残す', () => {
    expect(maskHint('wakawakashii')).toBe('・'.repeat(12));
    expect(maskHint('peau jeune')).toBe('・・・・ ・・・・・');
    expect(maskHint('若々しい')).toBe('・・・・');
    expect(maskHint(null)).toBe('');
  });

  it('splitFocus', () => {
    expect(splitFocus('若々しい肌', '若々しい')).toEqual({ before: '', focus: '若々しい', after: '肌' });
    expect(splitFocus('若々しい肌', null)).toBeNull();
    expect(splitFocus('若々しい肌', '大柄')).toBeNull();
  });
});

describe('新しい単語の1日の上限(newPerDay)', () => {
  const fresh = (id: string) => w({ id, level: null, nextDue: null });
  const words = [
    w({ id: 'r-old', nextDue: '2026-12-01' }),
    w({ id: 'r-today', nextDue: TODAY }),
    w({ id: 'r-future', nextDue: '2026-12-20' }),
    w({ id: 'm', mastered: true, level: null, nextDue: null }),
    fresh('n1'),
    fresh('n2'),
    fresh('n3'),
  ];
  const ids = (xs: Word[]) => xs.map((x) => x.id).sort();

  it('isNewWord: 未習得で level が無い単語だけ', () => {
    expect(words.filter(isNewWord).map((x) => x.id)).toEqual(['n1', 'n2', 'n3']);
  });

  it('countToday: 今日採点した単語と、初めて採点した新しい単語を数える(同じ単語は1回)', () => {
    const log = (wordId: string, levelBefore: number | null, reviewedAt = NOW) => ({ wordId, reviewedAt, levelBefore });
    const c = countToday(
      [log('a', 2), log('a', 4), log('n1', null), log('n1', 2), log('n2', null), log('old', null, '2026-12-13T09:00:00.000Z')],
      TODAY,
    );
    expect(c).toEqual({ reviewed: 3, newIntroduced: 2 });
  });

  it('countToday: 習得済みの見直し・苦手な単語の練習の採点は数えない', () => {
    const logs = [
      { wordId: 'm1', reviewedAt: NOW, levelBefore: null, mode: 'mastered' as const },
      { wordId: 'w1', reviewedAt: NOW, levelBefore: 2, mode: 'weak' as const },
      { wordId: 'n1', reviewedAt: NOW, levelBefore: null },
    ];
    expect(countToday(logs, TODAY)).toEqual({ reviewed: 1, newIntroduced: 1 });
  });

  it('dailyQuota: 新しい単語の枠は newPerDay − 今日の新規、全体の残りを超えない', () => {
    expect(dailyQuota({ dailyLimit: 30, newPerDay: 10 }, { reviewed: 0, newIntroduced: 0 })).toEqual({ total: 30, newWords: 10 });
    expect(dailyQuota({ dailyLimit: 30, newPerDay: 10 }, { reviewed: 12, newIntroduced: 4 })).toEqual({ total: 18, newWords: 6 });
    expect(dailyQuota({ dailyLimit: 30, newPerDay: 10 }, { reviewed: 25, newIntroduced: 3 })).toEqual({ total: 5, newWords: 5 });
    expect(dailyQuota({ dailyLimit: 30, newPerDay: 10 }, { reviewed: 30, newIntroduced: 0 })).toEqual({ total: 0, newWords: 0 });
    expect(dailyQuota({ dailyLimit: 30, newPerDay: 3 }, { reviewed: 5, newIntroduced: 5 })).toEqual({ total: 25, newWords: 0 });
    expect(dailyQuota({ dailyLimit: 30, newPerDay: 0 }, { reviewed: 0, newIntroduced: 0 })).toEqual({ total: 30, newWords: 0 });
    // null = 上限なし: 新しい単語も全体の残りまで
    expect(dailyQuota({ dailyLimit: 30, newPerDay: null }, { reviewed: 12, newIntroduced: 12 })).toEqual({ total: 18, newWords: 18 });
  });

  it('新しい単語は newWords 件まで', () => {
    const a = selectDueWords(words, TODAY, { total: 30, newWords: 1 });
    expect(a.filter(isNewWord)).toHaveLength(1);
    expect(a.filter((x) => !isNewWord(x)).map((x) => x.id).sort()).toEqual(['r-old', 'r-today']);
    expect(countTodayQuestions(words, TODAY, { total: 30, newWords: 1 })).toBe(3);
  });

  it('新しい単語の枠が全体より小さいとき、全体の枠は復習を優先し、余りに新しい単語を入れる', () => {
    expect(ids(selectDueWords(words, TODAY, { total: 2, newWords: 1 }))).toEqual(['r-old', 'r-today']);
    expect(countTodayQuestions(words, TODAY, { total: 2, newWords: 1 })).toBe(2);
    const b = selectDueWords(words, TODAY, { total: 3, newWords: 2 });
    expect(b.filter(isNewWord)).toHaveLength(1);
    expect(countTodayQuestions(words, TODAY, { total: 3, newWords: 2 })).toBe(3);
  });

  it('newWords=0 なら復習だけ。新しい単語しか無ければ0件', () => {
    expect(ids(selectDueWords(words, TODAY, { total: 30, newWords: 0 }))).toEqual(['r-old', 'r-today']);
    const onlyNew = [fresh('n1'), fresh('n2')];
    expect(selectDueWords(onlyNew, TODAY, { total: 30, newWords: 0 })).toEqual([]);
    expect(countTodayQuestions(onlyNew, TODAY, { total: 30, newWords: 0 })).toBe(0);
  });

  it('選んだ単語は期限切れの多い順(新しい単語は期限切れ0として並ぶ)', () => {
    const a = selectDueWords(words, TODAY, { total: 30, newWords: 3 }, seq(0.5));
    expect(a[0].id).toBe('r-old');
    expect(a).toHaveLength(5);
    expect(countTodayQuestions(words, TODAY, { total: 30, newWords: 3 })).toBe(5);
  });

  it('上限なし(newWords = total)なら従来どおり、新しい単語と復習を区別せず並び順で選ぶ', () => {
    // 並び: r-old(期限切れ13日)の次は期限切れ0日の4語が乱数順。r-today の乱数を最大にして、新しい単語が先に選ばれることを確かめる
    const a = selectDueWords(words, TODAY, { total: 3, newWords: 3 }, seq(0.1, 0.9, 0.2, 0.3, 0.4));
    expect(a.map((x) => x.id)).toEqual(['r-old', 'n1', 'n2']);
    expect(selectDueWords(words, TODAY, 3, seq(0.1, 0.9, 0.2, 0.3, 0.4)).map((x) => x.id)).toEqual(['r-old', 'n1', 'n2']);
    expect(countTodayQuestions(words, TODAY, { total: 3, newWords: 3 })).toBe(3);
  });
});
