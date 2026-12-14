// アプリのデータの読み書き。
import { type YMD } from '../core/date';
import { defaultDeck, resolveActiveDeckId, sortDecks } from '../core/deck';
import { countQuotaReviews } from '../core/srs';
import { normalizeSettings } from '../core/settings';
import { countToday, type TodayCounts } from '../core/srs';
import { type Chapter, type Deck, type ReviewLog, type Settings, type Word } from '../core/types';
import { ACTIVE_DECK_KEY, reqToPromise, txDone } from './idb';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export async function getAll<T>(db: IDBDatabase, store: 'decks' | 'words' | 'chapters' | 'reviewLogs'): Promise<T[]> {
  const tx = db.transaction(store, 'readonly');
  return reqToPromise(tx.objectStore(store).getAll() as IDBRequest<T[]>);
}

export const getWords = (db: IDBDatabase) => getAll<Word>(db, 'words');
export const getChapters = (db: IDBDatabase) => getAll<Chapter>(db, 'chapters');

/** 単語帳を並び順で返す。 */
export async function getDecks(db: IDBDatabase): Promise<Deck[]> {
  return sortDecks(await getAll<Deck>(db, 'decks'));
}

/**
 * 開いている単語帳の id。保存されている id が無い・消えているときは先頭の単語帳にして保存し直す。
 * 単語帳が1冊も無いとき(通常は起きない)は既定の単語帳を作る。
 */
export async function getActiveDeckId(db: IDBDatabase, nowIso: string = new Date().toISOString()): Promise<string> {
  const tx = db.transaction(['decks', 'meta'], 'readwrite');
  const decks = (await reqToPromise(tx.objectStore('decks').getAll())) as Deck[];
  const stored = ((await reqToPromise(tx.objectStore('meta').get(ACTIVE_DECK_KEY))) as { value?: unknown } | undefined)?.value;
  let id = resolveActiveDeckId(decks, stored);
  if (id == null) {
    const d = defaultDeck(nowIso);
    tx.objectStore('decks').put(d);
    id = d.id;
  }
  if (id !== stored) tx.objectStore('meta').put({ key: ACTIVE_DECK_KEY, value: id });
  await txDone(tx);
  return id;
}

export async function getSettings(db: IDBDatabase): Promise<Settings> {
  const tx = db.transaction('settings', 'readonly');
  const rec = (await reqToPromise(tx.objectStore('settings').get('app'))) as { key: string; value: unknown } | undefined;
  // 古い版の値や壊れた値でも動くよう、不正な項目は既定値にする
  return normalizeSettings(rec?.value);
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

/**
 * 採点の取り消し。単語を採点前の状態に戻し、その採点の学習履歴を消す。1つのトランザクションで行う。
 * 学習履歴が消えるので、今日の上限・統計・アイコンの件数も採点前に戻る。
 */
export async function undoReview(db: IDBDatabase, before: Word, logId: string): Promise<void> {
  const tx = db.transaction(['words', 'reviewLogs'], 'readwrite');
  tx.objectStore('words').put(before);
  tx.objectStore('reviewLogs').delete(logId);
  await txDone(tx);
}

/** 1日の上限に数える、その日(端末のローカル日付)に採点した単語の数(同じ単語は1回。習得済みの見直しは除く)。 */
export async function countReviewedOn(db: IDBDatabase, day: YMD): Promise<number> {
  return countQuotaReviews(await getAll<ReviewLog>(db, 'reviewLogs'), day);
}

/** 指定日の採点の集計(採点した単語の数と、そのうち初めて採点した新しい単語の数)。 */
export async function countTodayOn(db: IDBDatabase, day: YMD): Promise<TodayCounts> {
  return countToday(await getAll<ReviewLog>(db, 'reviewLogs'), day);
}

export async function getWord(db: IDBDatabase, id: string): Promise<Word | undefined> {
  const tx = db.transaction('words', 'readonly');
  return (await reqToPromise(tx.objectStore('words').get(id))) as Word | undefined;
}

/** 単語の追加・更新(同じ id があれば上書き)。 */
export async function putWord(db: IDBDatabase, word: Word): Promise<void> {
  const tx = db.transaction('words', 'readwrite');
  tx.objectStore('words').put(word);
  await txDone(tx);
}

/**
 * 単語の削除。学習履歴(reviewLogs)は残す。
 * 今日の上限の計算や、Phase 3 の日別の学習数が、削除で変わらないようにするため。
 */
export async function deleteWord(db: IDBDatabase, id: string): Promise<void> {
  const tx = db.transaction('words', 'readwrite');
  tx.objectStore('words').delete(id);
  await txDone(tx);
}

/** 章をまとめて保存する(並び替えで order が変わった章をまとめて書くため)。 */
export async function putChapters(db: IDBDatabase, chapters: readonly Chapter[]): Promise<void> {
  const tx = db.transaction('chapters', 'readwrite');
  const store = tx.objectStore('chapters');
  for (const c of chapters) store.put(c);
  await txDone(tx);
}

/** 章の削除。その章の単語は消さずに「章なし」にする。1つのトランザクションで行う。 */
export async function deleteChapter(db: IDBDatabase, id: string, detached: readonly Word[]): Promise<void> {
  const tx = db.transaction(['chapters', 'words'], 'readwrite');
  tx.objectStore('chapters').delete(id);
  const words = tx.objectStore('words');
  for (const w of detached) words.put(w);
  await txDone(tx);
}
