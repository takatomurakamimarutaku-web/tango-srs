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

/** 単語帳の単語・章・学習履歴(deckId のインデックスで読む)。 */
export async function getByDeck<T>(db: IDBDatabase, store: 'words' | 'chapters' | 'reviewLogs', deckId: string): Promise<T[]> {
  const tx = db.transaction(store, 'readonly');
  return reqToPromise(tx.objectStore(store).index('deckId').getAll(deckId) as IDBRequest<T[]>);
}

export const getWords = (db: IDBDatabase, deckId: string) => getByDeck<Word>(db, 'words', deckId);
export const getChapters = (db: IDBDatabase, deckId: string) => getByDeck<Chapter>(db, 'chapters', deckId);
export const getDeckLogs = (db: IDBDatabase, deckId: string) => getByDeck<ReviewLog>(db, 'reviewLogs', deckId);

/** 単語帳を並び順で返す。 */
export async function getDecks(db: IDBDatabase): Promise<Deck[]> {
  return sortDecks(await getAll<Deck>(db, 'decks'));
}

export async function getDeck(db: IDBDatabase, id: string): Promise<Deck | undefined> {
  const tx = db.transaction('decks', 'readonly');
  return (await reqToPromise(tx.objectStore('decks').get(id))) as Deck | undefined;
}

/** 単語帳の追加・更新。 */
export async function putDeck(db: IDBDatabase, deck: Deck): Promise<void> {
  const tx = db.transaction('decks', 'readwrite');
  tx.objectStore('decks').put(deck);
  await txDone(tx);
}

/** 開く単語帳を保存する。 */
export async function setActiveDeckId(db: IDBDatabase, id: string): Promise<void> {
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key: ACTIVE_DECK_KEY, value: id });
  await txDone(tx);
}

/** 単語帳ごとの件数(単語帳の画面と削除の確認に使う)。 */
export async function countByDeck(db: IDBDatabase, store: 'words' | 'chapters' | 'reviewLogs', deckId: string): Promise<number> {
  const tx = db.transaction(store, 'readonly');
  return reqToPromise(tx.objectStore(store).index('deckId').count(deckId));
}

/**
 * 単語帳の削除。その単語帳の単語・章・学習履歴もすべて消す(ほかの単語帳は変えない)。
 * 1つのトランザクションで行う。最後の1冊は消さない(false を返す)。
 * 開いていた単語帳を消したときは、残りの先頭の単語帳を開く。
 */
export async function deleteDeck(db: IDBDatabase, id: string): Promise<boolean> {
  const tx = db.transaction(['decks', 'words', 'chapters', 'reviewLogs', 'meta'], 'readwrite');
  const decks = tx.objectStore('decks');
  const all = (await reqToPromise(decks.getAll())) as Deck[];
  if (!all.some((d) => d.id === id) || all.length <= 1) {
    tx.abort();
    await txDone(tx).catch(() => undefined);
    return false;
  }
  for (const name of ['words', 'chapters', 'reviewLogs'] as const) {
    const store = tx.objectStore(name);
    const keys = await reqToPromise(store.index('deckId').getAllKeys(id));
    for (const k of keys) store.delete(k);
  }
  decks.delete(id);
  const meta = tx.objectStore('meta');
  const stored = ((await reqToPromise(meta.get(ACTIVE_DECK_KEY))) as { value?: unknown } | undefined)?.value;
  const rest = all.filter((d) => d.id !== id);
  meta.put({ key: ACTIVE_DECK_KEY, value: resolveActiveDeckId(rest, stored) });
  await txDone(tx);
  return true;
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

/**
 * 1日の上限に数える、その日(端末のローカル日付)に採点した単語の数(同じ単語は1回。習得済みの見直しは除く)。
 * 1日の上限は単語帳ごとに数える。
 */
export async function countReviewedOn(db: IDBDatabase, day: YMD, deckId: string): Promise<number> {
  return countQuotaReviews(await getDeckLogs(db, deckId), day);
}

/** 指定日・指定の単語帳の採点の集計(採点した単語の数と、そのうち初めて採点した新しい単語の数)。 */
export async function countTodayOn(db: IDBDatabase, day: YMD, deckId: string): Promise<TodayCounts> {
  return countToday(await getDeckLogs(db, deckId), day);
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

/** 単語をまとめて保存する(一覧の一括操作)。1つのトランザクションで行い、失敗したら何も変わらない。 */
export async function putWords(db: IDBDatabase, words: readonly Word[]): Promise<void> {
  const tx = db.transaction('words', 'readwrite');
  const store = tx.objectStore('words');
  try {
    for (const w of words) store.put(w);
  } catch (e) {
    // 1件でも書けなければトランザクションごと取り消す(途中まで保存されないように)
    tx.abort();
    await txDone(tx).catch(() => undefined);
    throw e;
  }
  await txDone(tx);
}

/**
 * 単語をまとめて削除する(一覧の一括操作)。1つのトランザクションで行う。
 * deleteWord と同じく学習履歴(reviewLogs)は残す。
 */
export async function deleteWords(db: IDBDatabase, ids: readonly string[]): Promise<void> {
  const tx = db.transaction('words', 'readwrite');
  const store = tx.objectStore('words');
  for (const id of ids) store.delete(id);
  await txDone(tx);
}
