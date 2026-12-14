import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Word } from '../core/types';
import { openDb } from './idb';
import { countReviewedOn, deleteWord, getWord, getWords, putWord, saveReview } from './repo';

const word: Word = {
  id: 'w1',
  word: '顔',
  focus: null,
  reading: 'kao',
  meaning: 'visage',
  chapterId: null,
  level: null,
  mastered: false,
  lastReviewed: null,
  nextDue: null,
  createdAt: '2026-12-14T09:00:00.000Z',
  updatedAt: '2026-12-14T09:00:00.000Z',
};

describe('単語の追加・更新・削除', () => {
  it('putWord で追加・上書き、getWord で1件取得', async () => {
    const db = await openDb('repo-test-1', new IDBFactory());
    await putWord(db, word);
    expect(await getWord(db, 'w1')).toEqual(word);
    await putWord(db, { ...word, meaning: 'figure' });
    expect((await getWords(db)).map((w) => w.meaning)).toEqual(['figure']);
    expect(await getWord(db, 'none')).toBeUndefined();
  });

  it('deleteWord は単語だけ消し、学習履歴は残す', async () => {
    const db = await openDb('repo-test-2', new IDBFactory());
    await putWord(db, word);
    await saveReview(db, { ...word, level: 2 }, {
      wordId: 'w1',
      reviewedAt: new Date(2026, 11, 14, 9).toISOString(),
      readingOk: true,
      meaningOk: true,
      levelBefore: null,
      levelAfter: 2,
      masteredAfter: false,
    });
    await deleteWord(db, 'w1');
    expect(await getWords(db)).toEqual([]);
    expect(await countReviewedOn(db, '2026-12-14')).toBe(1);
  });
});

describe('章の保存・削除', () => {
  it('putChapters でまとめて保存、deleteChapter は章を消して単語を章なしにする', async () => {
    const { putChapters, deleteChapter, getChapters } = await import('./repo');
    const db = await openDb('repo-test-3', new IDBFactory());
    await putChapters(db, [{ id: 'a', name: 'A', order: 0 }, { id: 'b', name: 'B', order: 1 }]);
    await putWord(db, { ...word, id: 'x', chapterId: 'a' });
    await putWord(db, { ...word, id: 'y', chapterId: 'b' });
    await deleteChapter(db, 'a', [{ ...word, id: 'x', chapterId: null }]);
    expect((await getChapters(db)).map((c) => c.id)).toEqual(['b']);
    const byId = new Map((await getWords(db)).map((w) => [w.id, w.chapterId]));
    expect([byId.get('x'), byId.get('y')]).toEqual([null, 'b']);
  });
});
