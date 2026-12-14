import { describe, expect, it } from 'vitest';
import { computePace, earliestMastery, minDaysToMaster, parseTargetDate } from './pace';
import { DEFAULT_LEVELS } from './types';

const L = DEFAULT_LEVELS;
const T = '2026-12-14';
const fresh = { mastered: false, level: null, nextDue: null };
const word = (level: number | null, nextDue: string | null, mastered = false) => ({ mastered, level, nextDue });

describe('minDaysToMaster', () => {
  it('既定の LEVELS では 2+4+7+10+15 = 38日', () => {
    expect(minDaysToMaster(L)).toBe(38);
  });
});

describe('earliestMastery', () => {
  it('新しい単語は今日 + 38日', () => {
    expect(earliestMastery(fresh, T, L)).toBe('2027-01-21');
  });
  it('学習中は次の復習日から、今より大きい段階の合計を足す', () => {
    // レベル7、次の復習 12/20 → 12/20 に正解で10、+10 で15、+15 で習得 = 12/20 + 25日
    expect(earliestMastery(word(7, '2026-12-20'), T, L)).toBe('2027-01-14');
  });
  it('期限切れの単語は今日から数える', () => {
    expect(earliestMastery(word(15, '2026-12-01'), T, L)).toBe(T);
  });
  it('段階に無い手動のレベル(5)は、次の大きい段階 7 から', () => {
    expect(earliestMastery(word(5, T), T, L)).toBe('2027-01-15'); // 7+10+15 = 32
  });
  it('習得済みは null', () => {
    expect(earliestMastery(word(null, null, true), T, L)).toBeNull();
  });
});

describe('computePace', () => {
  it('新しい単語 96語、目標日まで 60日 → 始められる日は 23日 → 1日 5語', () => {
    const words = Array.from({ length: 96 }, () => fresh);
    const p = computePace(words, T, '2027-02-12', L); // 60日後
    expect(p.daysLeft).toBe(60);
    expect(p.minDays).toBe(38);
    expect(p.lastStart).toBe('2027-01-05');
    expect(p.startDays).toBe(23);
    expect(p.perDay).toBe(5); // 96 / 23 = 4.17 → 5
    expect(p.status).toBe('ok');
    expect(p.peakReviews).toBe(30); // 5語 × 6回
  });
  it('ちょうど38日後なら今日全部始める必要がある', () => {
    const p = computePace([fresh, fresh, fresh], T, '2027-01-21', L);
    expect(p.startDays).toBe(1);
    expect(p.perDay).toBe(3);
  });
  it('38日未満なら新しい単語は間に合わない', () => {
    const p = computePace([fresh], T, '2027-01-20', L);
    expect(p.status).toBe('tooLate');
    expect(p.perDay).toBeNull();
    expect(p.earliestTarget).toBe('2027-01-21');
  });
  it('習得済みは数えず、学習中で間に合わない単語を数える', () => {
    const words = [word(null, null, true), word(2, T), word(15, '2026-12-20')];
    const p = computePace(words, T, '2026-12-31', L);
    expect(p.newWords).toBe(0);
    expect(p.learning).toBe(2);
    expect(p.learningLate).toBe(1); // レベル2は最短 36日後
    expect(p.status).toBe('ok');
    expect(p.perDay).toBeNull();
  });
  it('新しい単語が無く、学習中もすべて間に合えば done', () => {
    const p = computePace([word(15, '2026-12-20')], T, '2026-12-31', L);
    expect(p.status).toBe('done');
  });
  it('目標日が過ぎていれば past', () => {
    const p = computePace([fresh], T, '2026-12-13', L);
    expect(p.status).toBe('past');
    expect(p.daysLeft).toBe(-1);
  });
});

describe('parseTargetDate', () => {
  it('空欄は目標日なし', () => {
    expect(parseTargetDate(' ', T)).toEqual({ ok: true, value: null });
  });
  it('今日以降の日付を受け付ける', () => {
    expect(parseTargetDate('2026-12-14', T)).toEqual({ ok: true, value: '2026-12-14' });
  });
  it('今日より前と、日付でない値は受け付けない', () => {
    expect(parseTargetDate('2026-12-13', T)).toEqual({ ok: false, error: 'past' });
    expect(parseTargetDate('2026-02-30', T)).toEqual({ ok: false, error: 'invalid' });
  });
});
