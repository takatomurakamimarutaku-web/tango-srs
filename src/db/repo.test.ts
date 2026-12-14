import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type ReviewLog, type Word } from '../core/types';
import { openDb } from './idb';
import { countReviewedOn, countTodayOn, deleteWord, getAll, undoReview, getSettings, getWord, getWords, putWord, saveReview, saveSettings } from './repo';

const word: Word = {
  deckId: 'default',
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
    expect((await getWords(db, 'default')).map((w) => w.meaning)).toEqual(['figure']);
    expect(await getWord(db, 'none')).toBeUndefined();
  });

  it('deleteWord は単語だけ消し、学習履歴は残す', async () => {
    const db = await openDb('repo-test-2', new IDBFactory());
    await putWord(db, word);
    await saveReview(db, { ...word, level: 2 }, {
      wordId: 'w1',
      deckId: 'default',
      reviewedAt: new Date(2026, 11, 14, 9).toISOString(),
      readingOk: true,
      meaningOk: true,
      levelBefore: null,
      levelAfter: 2,
      masteredAfter: false,
    });
    await deleteWord(db, 'w1');
    expect(await getWords(db, 'default')).toEqual([]);
    expect(await countReviewedOn(db, '2026-12-14', 'default')).toBe(1);
  });
});

describe('章の保存・削除', () => {
  it('putChapters でまとめて保存、deleteChapter は章を消して単語を章なしにする', async () => {
    const { putChapters, deleteChapter, getChapters } = await import('./repo');
    const db = await openDb('repo-test-3', new IDBFactory());
    await putChapters(db, [{ id: 'a', deckId: 'default', name: 'A', order: 0 }, { id: 'b', deckId: 'default', name: 'B', order: 1 }]);
    await putWord(db, { ...word, id: 'x', chapterId: 'a' });
    await putWord(db, { ...word, id: 'y', chapterId: 'b' });
    await deleteChapter(db, 'a', [{ ...word, id: 'x', chapterId: null }]);
    expect((await getChapters(db, 'default')).map((c) => c.id)).toEqual(['b']);
    const byId = new Map((await getWords(db, 'default')).map((w) => [w.id, w.chapterId]));
    expect([byId.get('x'), byId.get('y')]).toEqual([null, 'b']);
  });
});

describe('設定の保存と読み込み', () => {
  it('未保存なら既定値、保存した値はそのまま読める', async () => {
    const db = await openDb('repo-test-settings', new IDBFactory());
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
    const s = { ...DEFAULT_SETTINGS, dailyLimit: 50, onWrong: 'down' as const, uiLang: 'fr' as const };
    await saveSettings(db, s);
    expect(await getSettings(db)).toEqual(s);
  });
  it('壊れた値が保存されていても、その項目だけ既定値で読める', async () => {
    const db = await openDb('repo-test-settings-2', new IDBFactory());
    const tx = db.transaction('settings', 'readwrite');
    tx.objectStore('settings').put({ key: 'app', value: { dailyLimit: -1, onWrong: 'down' } });
    await new Promise((r) => (tx.oncomplete = r));
    expect(await getSettings(db)).toEqual({ ...DEFAULT_SETTINGS, onWrong: 'down' });
  });
});

describe('採点の取り消し', () => {
  const log = (wordId: string, levelAfter: number) => ({
    wordId,
    deckId: 'default',
    reviewedAt: new Date(2026, 11, 14, 9).toISOString(),
    readingOk: true,
    meaningOk: true,
    levelBefore: null,
    levelAfter,
    masteredAfter: false,
  });

  it('undoReview は単語を採点前に戻し、その採点の履歴だけを消す', async () => {
    const db = await openDb('repo-test-undo', new IDBFactory());
    const other: Word = { ...word, id: 'w2', word: '目' };
    await putWord(db, word);
    await putWord(db, other);
    await saveReview(db, { ...other, level: 2, lastReviewed: '2026-12-14', nextDue: '2026-12-16' }, log('w2', 2));
    const saved = await saveReview(db, { ...word, level: 2, lastReviewed: '2026-12-14', nextDue: '2026-12-16' }, log('w1', 2));
    expect(await countReviewedOn(db, '2026-12-14', 'default')).toBe(2);
    expect(await countTodayOn(db, '2026-12-14', 'default')).toEqual({ reviewed: 2, newIntroduced: 2 });

    await undoReview(db, word, saved.id);

    expect(await getWord(db, 'w1')).toEqual(word);
    const logs = await getAll<ReviewLog>(db, 'reviewLogs');
    expect(logs.map((l) => l.wordId)).toEqual(['w2']);
    expect(await countReviewedOn(db, '2026-12-14', 'default')).toBe(1);
    // 取り消した新しい単語は、今日の新しい単語の数からも外れる
    expect(await countTodayOn(db, '2026-12-14', 'default')).toEqual({ reviewed: 1, newIntroduced: 1 });
    expect((await getWord(db, 'w2'))?.level).toBe(2);
  });
});

describe('一括操作の保存・削除', () => {
  it('putWords はまとめて保存し、deleteWords はまとめて消して学習履歴は残す', async () => {
    const { putWords, deleteWords } = await import('./repo');
    const db = await openDb('repo-test-bulk', new IDBFactory());
    const ws: Word[] = ['a', 'b', 'c'].map((id) => ({ ...word, id }));
    await putWords(db, ws);
    await saveReview(db, { ...word, id: 'a', level: 2 }, {
      wordId: 'a',
      deckId: 'default',
      reviewedAt: new Date(2026, 11, 14, 9).toISOString(),
      readingOk: true,
      meaningOk: true,
      levelBefore: null,
      levelAfter: 2,
      masteredAfter: false,
    });
    await putWords(db, [{ ...ws[1], chapterId: 'z' }, { ...ws[2], chapterId: 'z' }]);
    expect((await getWords(db, 'default')).map((w) => [w.id, w.chapterId]).sort()).toEqual([['a', null], ['b', 'z'], ['c', 'z']]);

    await deleteWords(db, ['a', 'b']);
    expect((await getWords(db, 'default')).map((w) => w.id)).toEqual(['c']);
    expect((await getAll<ReviewLog>(db, 'reviewLogs')).map((l) => l.wordId)).toEqual(['a']);
  });

  it('putWords は途中で失敗したら何も保存しない', async () => {
    const { putWords } = await import('./repo');
    const db = await openDb('repo-test-bulk-2', new IDBFactory());
    const bad = { ...word, id: undefined } as unknown as Word; // keyPath が無いので put が失敗する
    await expect(putWords(db, [{ ...word, id: 'ok' }, bad])).rejects.toBeDefined();
    expect(await getWords(db, 'default')).toEqual([]);
  });
});
