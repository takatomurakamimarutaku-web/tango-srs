import { describe, expect, it } from 'vitest';
import { applyWeakPractice, selectWeakWords, weakPracticeWords, WEAK_GRADUATE_STREAK } from './weak';
import type { ReviewLog, Word } from './types';

let n = 0;
function log(wordId: string, time: string, ok: boolean, readingOk: boolean | null = ok, mode?: 'mastered' | 'weak'): ReviewLog {
  return { id: `l${n++}`, deckId: 'default', wordId, reviewedAt: `2026-12-${time}:00.000Z`, readingOk, meaningOk: ok, levelBefore: 2, levelAfter: 2, masteredAfter: false, ...(mode ? { mode } : {}) };
}
function word(id: string, extra: Partial<Word> = {}): Word {
  return { id, deckId: 'default', word: `語${id}`, focus: null, reading: 'yomi', meaning: 'm', chapterId: null, level: 4, mastered: false, lastReviewed: '2026-12-10', nextDue: '2026-12-14', createdAt: '', updatedAt: 'u0', ...extra };
}

describe('weakPracticeWords', () => {
  it('一度でも×になった今ある単語を、間違いの多い順に出す(削除した単語・×の無い単語は出さない)', () => {
    const words = [word('a'), word('b'), word('c')];
    const logs = [log('a', '10T01', false), log('b', '10T01', false), log('b', '11T01', false), log('c', '10T01', true), log('gone', '10T01', false)];
    expect(weakPracticeWords(logs, words).map((x) => [x.word.id, x.wrong, x.reviews])).toEqual([['b', 2, 2], ['a', 1, 1]]);
  });
  it(`最新の採点から${WEAK_GRADUATE_STREAK}回続けて正解したら外れる。1回だけの正解では外れない`, () => {
    const words = [word('a'), word('b'), word('c')];
    const logs = [
      log('a', '10T01', false), log('a', '11T01', true), log('a', '12T01', true), // 卒業
      log('b', '10T01', false), log('b', '11T01', true), // まだ
      log('c', '10T01', true), log('c', '11T01', true), log('c', '12T01', false), // 最後が×
    ];
    expect(weakPracticeWords(logs, words).map((x) => x.word.id).sort()).toEqual(['b', 'c']);
  });
  it('記録の順番が時刻順でなくても、時刻で最新を判断する', () => {
    const logs = [log('a', '12T01', true), log('a', '10T01', false), log('a', '11T01', true)];
    expect(weakPracticeWords(logs, [word('a')])).toEqual([]);
  });
  it('練習・見直しの採点も数える(読み×は不正解)', () => {
    const logs = [log('a', '10T01', true, false, 'weak'), log('b', '10T01', false, null, 'mastered')];
    expect(weakPracticeWords(logs, [word('a'), word('b')]).map((x) => x.word.id).sort()).toEqual(['a', 'b']);
  });
  it('同じ間違い数なら採点回数の少ないほうが先', () => {
    const logs = [log('a', '10T01', false), log('a', '11T01', true), log('b', '10T01', false)];
    expect(weakPracticeWords(logs, [word('a'), word('b')]).map((x) => x.word.id)).toEqual(['b', 'a']);
  });
});

describe('selectWeakWords', () => {
  it('苦手な順に上から limit 語を選び、出題順は乱数で混ぜる', () => {
    const entries = ['a', 'b', 'c'].map((id, i) => ({ word: word(id), wrong: 3 - i, reviews: 3 }));
    const rs = [0.9, 0.1];
    let i = 0;
    expect(selectWeakWords(entries, 2, () => rs[i++]).map((w) => w.id)).toEqual(['b', 'a']);
    expect(selectWeakWords(entries, 10)).toHaveLength(3);
    expect(selectWeakWords(entries, 0)).toEqual([]);
  });
});

describe('applyWeakPractice(練習のみ)', () => {
  const NOW = '2026-12-14T05:00:00.000Z';
  it('○でも×でも単語は変えない(レベル・次回日・最終学習日・更新日時そのまま)', () => {
    const w = word('a');
    expect(applyWeakPractice(w, false, false, NOW).word).toEqual(w);
    expect(applyWeakPractice(w, true, true, NOW).word).toEqual(w);
    const m = word('m', { mastered: true, level: null, nextDue: null });
    expect(applyWeakPractice(m, false, false, NOW).word).toEqual(m);
  });
  it('mode=weak の履歴を作り、レベルは前後で同じ', () => {
    const log = applyWeakPractice(word('a'), false, true, NOW).log;
    expect(log).toEqual({ deckId: 'default', wordId: 'a', reviewedAt: NOW, readingOk: false, meaningOk: true, levelBefore: 4, levelAfter: 4, masteredAfter: false, mode: 'weak' });
  });
  it('読みの無い単語は readingOk を null にする', () => {
    expect(applyWeakPractice(word('a', { reading: null }), true, true, NOW).log.readingOk).toBeNull();
  });
});
