import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { readBackupData, restoreBackup } from './backup';
import { getLastBackup, getLatestReviewAt, saveLastBackup } from './backupMeta';
import { openDb } from './idb';
import { saveReview } from './repo';
import type { Word } from '../core/types';

let n = 0;
const fresh = () => openDb(`backup-meta-${n++}`, new IDBFactory());
const word: Word = {
  id: 'w1', word: '猫', meaning: 'chat', focus: null, reading: null, chapterId: null, level: 2, mastered: false,
  lastReviewed: null, nextDue: null, createdAt: 'x', updatedAt: 'x',
};
const log = (reviewedAt: string) => ({ wordId: 'w1', reviewedAt, readingOk: null, meaningOk: true, levelBefore: null, levelAfter: 2, masteredAfter: false });

describe('バックアップの記録', () => {
  it('書き出していなければ null、保存すると読み出せる', async () => {
    const db = await fresh();
    expect(await getLastBackup(db)).toBeNull();
    await saveLastBackup(db, { exportedAt: '2026-12-14T09:00:00.000Z', words: 96, reviewLogs: 3 });
    expect(await getLastBackup(db)).toEqual({ exportedAt: '2026-12-14T09:00:00.000Z', words: 96, reviewLogs: 3 });
  });

  it('最後に採点した日時は、保存した順ではなく日時の新しいもの', async () => {
    const db = await fresh();
    expect(await getLatestReviewAt(db)).toBeNull();
    await saveReview(db, word, log('2026-12-14T09:00:00.000Z'));
    await saveReview(db, word, log('2026-12-10T09:00:00.000Z'));
    expect(await getLatestReviewAt(db)).toBe('2026-12-14T09:00:00.000Z');
  });

  it('復元しても書き出しの記録は消えない', async () => {
    const db = await fresh();
    await saveLastBackup(db, { exportedAt: '2026-12-14T09:00:00.000Z', words: 1, reviewLogs: 0 });
    await restoreBackup(db, await readBackupData(db), '2026-12-15T09:00:00.000Z');
    expect((await getLastBackup(db))?.exportedAt).toBe('2026-12-14T09:00:00.000Z');
  });
});
