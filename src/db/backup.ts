// バックアップの読み出し、復元(全置き換え)、初期データへのリセット。
import type { BackupData } from '../core/backup';
import type { Chapter, ReviewLog, Word } from '../core/types';
import { reqToPromise, txDone } from './idb';
import { getAll, getSettings } from './repo';
import { SEED_FLAG_KEY } from './seed';

export async function readBackupData(db: IDBDatabase): Promise<BackupData> {
  const [words, chapters, reviewLogs, settings] = await Promise.all([
    getAll<Word>(db, 'words'),
    getAll<Chapter>(db, 'chapters'),
    getAll<ReviewLog>(db, 'reviewLogs'),
    getSettings(db),
  ]);
  return { words, chapters, reviewLogs, settings };
}

/**
 * 単語・章・学習履歴・設定を、バックアップの内容ですべて置き換える。
 * 1つのトランザクションで行うので、途中で失敗したら元のデータのまま残る。
 * 初期データの取り込み済みの印は立てたままにする(次の起動で初期データを重ねて取り込まないため)。
 */
export async function restoreBackup(db: IDBDatabase, data: BackupData, nowIso: string): Promise<void> {
  const tx = db.transaction(['words', 'chapters', 'reviewLogs', 'settings', 'meta'], 'readwrite');
  const words = tx.objectStore('words');
  const chapters = tx.objectStore('chapters');
  const logs = tx.objectStore('reviewLogs');
  const meta = tx.objectStore('meta');
  words.clear();
  chapters.clear();
  logs.clear();
  for (const c of data.chapters) chapters.put(c);
  for (const w of data.words) words.put(w);
  for (const l of data.reviewLogs) logs.put(l);
  tx.objectStore('settings').put({ key: 'app', value: data.settings });
  const flag = await reqToPromise(meta.get(SEED_FLAG_KEY));
  if (flag == null) meta.put({ key: SEED_FLAG_KEY, value: { importedAt: nowIso, count: 0, via: 'restore' } });
  meta.put({ key: 'lastRestore', value: { restoredAt: nowIso, words: data.words.length } });
  await txDone(tx);
}

/**
 * 単語・章・学習履歴を初期データに戻す。設定は残す。
 * 1つのトランザクションで行う。
 */
export async function resetToSeed(db: IDBDatabase, seed: { chapters: Chapter[]; words: Word[] }, nowIso: string): Promise<void> {
  const tx = db.transaction(['words', 'chapters', 'reviewLogs', 'meta'], 'readwrite');
  const words = tx.objectStore('words');
  const chapters = tx.objectStore('chapters');
  words.clear();
  chapters.clear();
  tx.objectStore('reviewLogs').clear();
  for (const c of seed.chapters) chapters.put(c);
  for (const w of seed.words) words.put(w);
  tx.objectStore('meta').put({ key: SEED_FLAG_KEY, value: { importedAt: nowIso, count: seed.words.length, via: 'reset' } });
  await txDone(tx);
}
