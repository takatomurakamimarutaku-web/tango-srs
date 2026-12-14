// アプリのデータの読み書き。
import { isoToLocalYmd, type YMD } from '../core/date';
import { DEFAULT_SETTINGS, type Chapter, type ReviewLog, type Settings, type Word } from '../core/types';
import { reqToPromise, txDone } from './idb';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export async function getAll<T>(db: IDBDatabase, store: 'words' | 'chapters' | 'reviewLogs'): Promise<T[]> {
  const tx = db.transaction(store, 'readonly');
  return reqToPromise(tx.objectStore(store).getAll() as IDBRequest<T[]>);
}

export const getWords = (db: IDBDatabase) => getAll<Word>(db, 'words');
export const getChapters = (db: IDBDatabase) => getAll<Chapter>(db, 'chapters');

export async function getSettings(db: IDBDatabase): Promise<Settings> {
  const tx = db.transaction('settings', 'readonly');
  const rec = (await reqToPromise(tx.objectStore('settings').get('app'))) as
    | { key: string; value: Partial<Settings> }
    | undefined;
  return { ...DEFAULT_SETTINGS, ...(rec?.value ?? {}) };
}

export async function saveSettings(db: IDBDatabase, settings: Settings): Promise<void> {
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key: 'app', value: settings });
  await txDone(tx);
}

/** 採点結果の保存。単語の更新と学習履歴の追加を1つのトランザクションで行う。 */
export async function saveReview(db: IDBDatabase, word: Word, log: Omit<ReviewLog, 'id'>): Promise<ReviewLog> {
  const full: ReviewLog = { id: newId(), ...log };
  const tx = db.transaction(['words', 'reviewLogs'], 'readwrite');
  tx.objectStore('words').put(word);
  tx.objectStore('reviewLogs').put(full);
  await txDone(tx);
  return full;
}

/** 今日(端末のローカル日付)に採点した単語の数(同じ単語は1回と数える)。 */
export async function countReviewedOn(db: IDBDatabase, day: YMD): Promise<number> {
  const logs = await getAll<ReviewLog>(db, 'reviewLogs');
  const ids = new Set(logs.filter((l) => isoToLocalYmd(l.reviewedAt) === day).map((l) => l.wordId));
  return ids.size;
}
