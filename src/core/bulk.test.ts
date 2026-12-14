import { describe, expect, it } from 'vitest';
import { bulkMoveChapter, bulkSetProgress, pickSelected } from './bulk';
import type { Word } from './types';

const base: Word = {
  id: 'w',
  deckId: 'default',
  word: '顔',
  focus: null,
  reading: 'kao',
  meaning: 'visage',
  chapterId: 'c1',
  level: 4,
  mastered: false,
  lastReviewed: '2026-12-10',
  nextDue: '2026-12-14',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};
const NOW = '2026-12-14T10:00:00.000Z';
const TODAY = '2026-12-14';

const w1: Word = { ...base, id: 'w1' };
const w2: Word = { ...base, id: 'w2', chapterId: 'c2', level: null, lastReviewed: null, nextDue: null };
const w3: Word = { ...base, id: 'w3', chapterId: null, level: null, mastered: true, nextDue: null };

describe('pickSelected', () => {
  it('選んだ id のうち存在する単語だけを一覧の順で返す', () => {
    expect(pickSelected([w1, w2, w3], new Set(['w3', 'w1', 'gone'])).map((w) => w.id)).toEqual(['w1', 'w3']);
  });
});

describe('bulkMoveChapter', () => {
  it('章を変え updatedAt を更新する。学習状況は変えない', () => {
    const out = bulkMoveChapter([w1, w2, w3], 'c2', NOW);
    expect(out.map((w) => w.id)).toEqual(['w1', 'w3']); // w2 はすでに c2
    expect(out[0]).toEqual({ ...w1, chapterId: 'c2', updatedAt: NOW });
    expect(out[1]).toEqual({ ...w3, chapterId: 'c2', updatedAt: NOW });
  });

  it('null で章なしにする', () => {
    expect(bulkMoveChapter([w1, w3], null, NOW).map((w) => [w.id, w.chapterId])).toEqual([['w1', null]]);
  });

  it('元の配列を書き換えない', () => {
    bulkMoveChapter([w1], 'c9', NOW);
    expect(w1.chapterId).toBe('c1');
  });
});

describe('bulkSetProgress', () => {
  it('レベル指定: nextDue=今日+レベル、lastReviewed は残す。同じレベルの単語は変えない', () => {
    const out = bulkSetProgress([w1, w2, w3], 7, TODAY, NOW);
    expect(out.map((w) => w.id)).toEqual(['w1', 'w2', 'w3']);
    expect(out[0]).toEqual({ ...w1, level: 7, nextDue: '2026-12-21', updatedAt: NOW });
    expect(out[2]).toMatchObject({ mastered: false, level: 7, nextDue: '2026-12-21', lastReviewed: '2026-12-10' });
    expect(bulkSetProgress([w1], 4, TODAY, NOW)).toEqual([]);
  });

  it('自動の段階にないレベル(1, 15 など)も指定できる', () => {
    expect(bulkSetProgress([w2], 1, TODAY, NOW)[0]).toMatchObject({ level: 1, nextDue: '2026-12-15' });
    expect(bulkSetProgress([w2], 15, TODAY, NOW)[0]).toMatchObject({ level: 15, nextDue: '2026-12-29' });
  });

  it('習得済み: level・nextDue を null。すでに習得済みの単語は返さない', () => {
    const out = bulkSetProgress([w1, w3], 'mastered', TODAY, NOW);
    expect(out).toEqual([{ ...w1, mastered: true, level: null, nextDue: null, updatedAt: NOW }]);
  });

  it('未学習: level・lastReviewed・nextDue を null にし、習得済みも外す', () => {
    const out = bulkSetProgress([w1, w2, w3], 'new', TODAY, NOW);
    expect(out.map((w) => w.id)).toEqual(['w1', 'w3']);
    for (const w of out) expect(w).toMatchObject({ mastered: false, level: null, lastReviewed: null, nextDue: null, updatedAt: NOW });
  });

  it('範囲外のレベルは例外', () => {
    expect(() => bulkSetProgress([w1], 0, TODAY, NOW)).toThrow(RangeError);
    expect(() => bulkSetProgress([w1], 16, TODAY, NOW)).toThrow(RangeError);
    expect(() => bulkSetProgress([w1], 2.5, TODAY, NOW)).toThrow(RangeError);
  });
});
