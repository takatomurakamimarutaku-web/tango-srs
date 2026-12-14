import { describe, expect, it } from 'vitest';
import { dailyCounts, levelDistribution, recentLogs, studyStreak, summarize, weakWords } from './stats';
import type { ReviewLog, Word } from './types';

const dayOf = (iso: string) => iso.slice(0, 10);
let n = 0;
function log(day: string, wordId: string, ok: boolean, readingOk: boolean | null = ok, time = '09:00'): ReviewLog {
  return { id: `l${n++}`, wordId, reviewedAt: `${day}T${time}:00.000Z`, readingOk, meaningOk: ok, levelBefore: 2, levelAfter: ok ? 4 : 2, masteredAfter: false };
}
function word(id: string, level: number | null, mastered = false): Word {
  return { id, word: `語${id}`, focus: null, reading: null, meaning: 'm', chapterId: null, level, mastered, lastReviewed: null, nextDue: null, createdAt: '', updatedAt: '' };
}
const TODAY = '2026-12-14';

describe('summarize', () => {
  it('記録が無ければ正答率は null、日数は0', () => {
    const s = summarize([], TODAY, dayOf);
    expect(s.all).toEqual({ reviews: 0, correct: 0, rate: null });
    expect(s.streak).toBe(0);
    expect(s.firstDay).toBeNull();
  });
  it('正答率: 読み×や意味×は不正解、読みなし(null)は意味だけで判定。直近7日・30日で分ける', () => {
    const logs = [
      log('2026-12-14', 'a', true),
      log('2026-12-14', 'b', true, false), // 読み×
      log('2026-12-08', 'c', true, null), // 読みなしで意味○ → 正解(今日を含め7日目)
      log('2026-12-07', 'a', false), // 8日前 → 7日の範囲外
      log('2026-11-01', 'a', true), // 30日の範囲外
    ];
    const s = summarize(logs, TODAY, dayOf);
    expect(s.all).toEqual({ reviews: 5, correct: 3, rate: 60 });
    expect(s.last7).toEqual({ reviews: 3, correct: 2, rate: 67 });
    expect(s.last30).toEqual({ reviews: 4, correct: 2, rate: 50 });
    expect(s.studyDays).toBe(4);
    expect(s.wordsStudied).toBe(3);
    expect(s.firstDay).toBe('2026-11-01');
  });
  it('未来の日付の記録は直近の集計に入れない', () => {
    expect(summarize([log('2026-12-15', 'a', true)], TODAY, dayOf).last7.reviews).toBe(0);
  });
});

describe('studyStreak', () => {
  it('今日まで続いていれば今日を含めて数える', () => {
    expect(studyStreak([log('2026-12-14', 'a', true), log('2026-12-13', 'a', true), log('2026-12-11', 'a', true)], TODAY, dayOf)).toBe(2);
  });
  it('今日まだなら昨日までの連続を数える。月をまたいでも続く', () => {
    expect(studyStreak([log('2026-12-13', 'a', true), log('2026-12-01', 'a', true), log('2026-11-30', 'a', true)], '2026-12-02', dayOf)).toBe(2);
    expect(studyStreak([log('2026-12-13', 'a', true)], TODAY, dayOf)).toBe(1);
  });
  it('昨日も今日も無ければ0', () => {
    expect(studyStreak([log('2026-12-12', 'a', true)], TODAY, dayOf)).toBe(0);
  });
});

describe('dailyCounts', () => {
  it('直近の日数ぶんを古い順に返し、無い日は0。同じ単語は words で1回', () => {
    const r = dailyCounts([log('2026-12-14', 'a', true), log('2026-12-14', 'a', false), log('2026-12-12', 'b', true), log('2026-12-01', 'c', true)], TODAY, 3, dayOf);
    expect(r).toEqual([
      { day: '2026-12-12', reviews: 1, correct: 1, words: 1 },
      { day: '2026-12-13', reviews: 0, correct: 0, words: 0 },
      { day: '2026-12-14', reviews: 2, correct: 1, words: 1 },
    ]);
  });
});

describe('levelDistribution', () => {
  it('未学習・各レベル・習得済みの順に数える', () => {
    const r = levelDistribution([word('1', null), word('2', 2), word('3', 2), word('4', 15), word('5', null, true)], [2, 4, 7, 10, 15]);
    expect(r).toEqual([
      { key: 'new', count: 1 },
      { key: 2, count: 2 },
      { key: 4, count: 0 },
      { key: 7, count: 0 },
      { key: 10, count: 0 },
      { key: 15, count: 1 },
      { key: 'mastered', count: 1 },
    ]);
  });
  it('手動で指定した段階外のレベル(1・5)は、単語があるときだけ大きさの順に入れる', () => {
    const r = levelDistribution([word('1', 5), word('2', 1), word('3', 5), word('4', 7)], [2, 4, 7, 10, 15]);
    expect(r.map((b) => [b.key, b.count])).toEqual([['new', 0], [1, 1], [2, 0], [4, 0], [5, 2], [7, 1], [10, 0], [15, 0], ['mastered', 0]]);
  });
});

describe('weakWords / recentLogs', () => {
  it('間違いの多い順。削除した単語と、間違いの無い単語は出さない', () => {
    const words = [word('a', 2), word('b', 2), word('c', 2)];
    const logs = [log('2026-12-14', 'a', false), log('2026-12-13', 'b', false), log('2026-12-12', 'b', false), log('2026-12-12', 'c', true), log('2026-12-12', 'gone', false)];
    const r = weakWords(logs, words, 10);
    expect(r.map((x) => [x.word.id, x.wrong, x.reviews])).toEqual([['b', 2, 2], ['a', 1, 1]]);
    expect(weakWords(logs, words, 1)).toHaveLength(1);
  });
  it('同じ間違い数なら採点回数の少ない(正答率の低い)ほうが先', () => {
    const words = [word('a', 2), word('b', 2)];
    const logs = [log('2026-12-14', 'a', false), log('2026-12-13', 'a', true), log('2026-12-13', 'b', false)];
    expect(weakWords(logs, words, 10).map((x) => x.word.id)).toEqual(['b', 'a']);
  });
  it('recentLogs は新しい順', () => {
    const logs = [log('2026-12-12', 'a', true), log('2026-12-14', 'b', true, true, '08:00'), log('2026-12-14', 'c', true, true, '10:00')];
    expect(recentLogs(logs, 2).map((l) => l.wordId)).toEqual(['c', 'b']);
  });
});
