// バックアップを書き出した記録(meta ストアの 'lastBackup')と、最後に採点した日時の読み出し。
// meta はキーと値の汎用ストアなので、スキーマ(schemaVersion)は変わらない。
import type { LastBackup } from '../core/backupReminder';
import { reqToPromise, txDone } from './idb';

export const LAST_BACKUP_KEY = 'lastBackup';

export async function getLastBackup(db: IDBDatabase): Promise<LastBackup | null> {
  const tx = db.transaction('meta', 'readonly');
  const rec = (await reqToPromise(tx.objectStore('meta').get(LAST_BACKUP_KEY))) as { value?: unknown } | undefined;
  const v = rec?.value as Partial<LastBackup> | undefined;
  return v && typeof v.exportedAt === 'string' ? { exportedAt: v.exportedAt, words: Number(v.words) || 0, reviewLogs: Number(v.reviewLogs) || 0 } : null;
}

export async function saveLastBackup(db: IDBDatabase, value: LastBackup): Promise<void> {
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key: LAST_BACKUP_KEY, value });
  await txDone(tx);
}

/** 最後に採点した日時(ISO)。reviewedAt の索引を逆順に1件だけ読む。採点が無ければ null。 */
export async function getLatestReviewAt(db: IDBDatabase): Promise<string | null> {
  const tx = db.transaction('reviewLogs', 'readonly');
  const cursor = await reqToPromise(tx.objectStore('reviewLogs').index('reviewedAt').openCursor(null, 'prev'));
  const v = cursor?.value as { reviewedAt?: unknown } | undefined;
  return typeof v?.reviewedAt === 'string' ? v.reviewedAt : null;
}
