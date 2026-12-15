import { describe, expect, it } from 'vitest';
import { applyAgainPractice, selectAgainWords, todayAgainWords } from './again';
import { countQuotaReviews, countToday } from './srs';
import { weakPracticeWords } from './weak';
import { weakWords } from './stats';
import type { ReviewLog, Word } from './types';

let n = 0;
type Mode = ReviewLog['mode'];
function log(wordId: string, time: string, ok: boolean, mode?: Mode, readingOk: boolean | null = ok): ReviewLog {
  return { id: `l${n++}`, deckId: 'default', wordId, reviewedAt: `2026-12-${time}:00.000Z`, readingOk, meaningOk: ok, levelBefore: 2, levelAfter: 4, masteredAfter: false, ...(mode ? { mode } : {}) };
}
function word(id: string, extra: Partial<Word> = {}): Word {
  return { id, deckId: 'default', word: `語${id}`, focus: null, reading: 'yomi', meaning: 'm', chapterId: null, level: 4, mastered: false, lastReviewed: '2026-12-15', nextDue: '2026-12-19', createdAt: '', updatedAt: 'u0', ...extra };
}
// テストでは ISO の日付部分をそのまま「ローカル日付」とみなす
const dayOf = (iso: string) => iso.slice(0, 10);
const ids = (ws: readonly Word[]) => ws.map((w) => w.id);

describe('todayAgainWords', () => {
  it('今日、通常の復習で採点した今ある単語だけを、今日はじめて採点した順に出す', () => {
    const words = [word('a'), word('b'), word('c'), word('d'), word('e')];
    const logs = [
      log('b', '15T02', true),
      log('a', '15T01', true),
      log('a', '15T03', true), // 同じ単語は1回
      log('c', '14T23', true), // 昨日
      log('d', '15T01', true, 'mastered'), // 見直しだけ
      log('e', '15T01', false, 'weak'), // 苦手な単語の練習だけ
      log('gone', '15T01', false), // 削除した単語
    ];
    const r = todayAgainWords(logs, words, '2026-12-15', dayOf);
    expect(ids(r.all)).toEqual(['a', 'b']);
    expect(r.wrong).toEqual([]);
  });
  it('「間違えた単語だけ」は今日いちばん新しい採点が×の単語。繰り返しで正解すれば外れ、繰り返しで×なら入る', () => {
    const words = [word('a'), word('b'), word('c'), word('d')];
    const logs = [
      log('a', '15T01', false), // ×のまま
      log('b', '15T01', false), log('b', '15T05', true, 'again'), // 繰り返しで正解 → 外れる
      log('c', '15T01', true), log('c', '15T05', false, 'again'), // 繰り返しで× → 入る
      log('d', '15T01', true, undefined, false), // 読みが× = 不正解
    ];
    expect(ids(todayAgainWords(logs, words, '2026-12-15', dayOf).wrong)).toEqual(['a', 'c', 'd']);
  });
  it('繰り返しだけの採点(通常の復習が昨日)では対象にしない。苦手な単語の練習の×は「間違えた単語だけ」に影響しない', () => {
    const words = [word('a'), word('b')];
    const logs = [log('a', '14T10', true), log('a', '15T01', false, 'again'), log('b', '15T01', true), log('b', '15T02', false, 'weak')];
    const r = todayAgainWords(logs, words, '2026-12-15', dayOf);
    expect(ids(r.all)).toEqual(['b']);
    expect(r.wrong).toEqual([]);
  });
  it('記録の順番が時刻順でなくても時刻で最新を判断する', () => {
    const logs = [log('a', '15T05', true, 'again'), log('a', '15T01', false)];
    expect(todayAgainWords(logs, [word('a')], '2026-12-15', dayOf).wrong).toEqual([]);
  });
});

describe('selectAgainWords', () => {
  const pool = { all: [word('a'), word('b'), word('c')], wrong: [word('b')] };
  it('全部 / 間違えた単語だけを選び、乱数で並べ替える', () => {
    const r = [0.9, 0.1, 0.5];
    let i = 0;
    expect(ids(selectAgainWords(pool, 'all', () => r[i++]))).toEqual(['b', 'c', 'a']);
    expect(ids(selectAgainWords(pool, 'wrong'))).toEqual(['b']);
  });
});

describe('applyAgainPractice', () => {
  it('単語は変えず、mode=again の履歴を作る(読みの無い単語は readingOk=null)', () => {
    const w = word('a');
    const r = applyAgainPractice(w, false, true, '2026-12-15T03:00:00.000Z');
    expect(r.word).toBe(w);
    expect(r.log).toMatchObject({ wordId: 'a', readingOk: false, meaningOk: true, levelBefore: 4, levelAfter: 4, masteredAfter: false, mode: 'again' });
    expect(applyAgainPractice(word('b', { reading: null }), true, false, '2026-12-15T03:00:00.000Z').log.readingOk).toBeNull();
  });
  it('1日の上限・新しい単語の数に数えない', () => {
    const logs = [log('a', '15T01', true), log('a', '15T02', true, 'again'), log('b', '15T02', true, 'again')];
    expect(countQuotaReviews(logs, '2026-12-15', dayOf)).toBe(1);
    expect(countToday([{ ...logs[2], levelBefore: null }], '2026-12-15', dayOf)).toEqual({ reviewed: 0, newIntroduced: 0 });
  });
  it('苦手の判定(苦手な単語の練習・記録の「間違えやすい単語」)に使わない', () => {
    const words = [word('a'), word('b')];
    // a: 繰り返しの×だけ → 苦手にならない。b: 通常の×のあと繰り返しで2回正解 → 苦手のまま
    const logs = [log('a', '15T01', true), log('a', '15T02', false, 'again'), log('b', '15T01', false), log('b', '15T02', true, 'again'), log('b', '15T03', true, 'again')];
    expect(weakPracticeWords(logs, words).map((e) => [e.word.id, e.wrong, e.reviews])).toEqual([['b', 1, 1]]);
    expect(weakWords(logs, words, 10).map((e) => [e.word.id, e.wrong, e.reviews])).toEqual([['b', 1, 1]]);
  });
});
