// バックアップの読み出し、復元(全置き換え)、初期データへのリセット。
import type { BackupData } from '../core/backup';
import { DEFAULT_DECK_ID, defaultDeck, resolveActiveDeckId } from '../core/deck';
import type { Chapter, Deck, ReviewLog, Word } from '../core/types';
import { ACTIVE_DECK_KEY, reqToPromise, txDone } from './idb';
import { getAll, getSettings } from './repo';
import { SEED_FLAG_KEY } from './seed';

export async function readBackupData(db: IDBDatabase): Promise<BackupData> {
  const [decks, words, chapters, reviewLogs, settings] = await Promise.all([
    getAll<Deck>(db, 'decks'),
    getAll<Word>(db, 'words'),
    getAll<Chapter>(db, 'chapters'),
    getAll<ReviewLog>(db, 'reviewLogs'),
    getSettings(db),
  ]);
  return { decks, words, chapters, reviewLogs, settings };
}

/**
 * 単語帳・単語・章・学習履歴・設定を、バックアップの内容ですべて置き換える。
 * 1つのトランザクションで行うので、途中で失敗したら元のデータのまま残る。
 * 初期データの取り込み済みの印は立てたままにする(次の起動で初期データを重ねて取り込まないため)。
 */
export async function restoreBackup(db: IDBDatabase, data: BackupData, nowIso: string): Promise<void> {
  const tx = db.transaction(['decks', 'words', 'chapters', 'reviewLogs', 'settings', 'meta'], 'readwrite');
  const decks = tx.objectStore('decks');
  const words = tx.objectStore('words');
  const chapters = tx.objectStore('chapters');
  const logs = tx.objectStore('reviewLogs');
  const meta = tx.objectStore('meta');
  const prevActive = ((await reqToPromise(meta.get(ACTIVE_DECK_KEY))) as { value?: unknown } | undefined)?.value;
  decks.clear();
  words.clear();
  chapters.clear();
  logs.clear();
  for (const d of data.decks) decks.put(d);
  for (const c of data.chapters) chapters.put(c);
  for (const w of data.words) words.put(w);
  for (const l of data.reviewLogs) logs.put(l);
  tx.objectStore('settings').put({ key: 'app', value: data.settings });
  const flag = await reqToPromise(meta.get(SEED_FLAG_KEY));
  if (flag == null) meta.put({ key: SEED_FLAG_KEY, value: { importedAt: nowIso, count: 0, via: 'restore' } });
  // 開いていた単語帳がバックアップにもあればそのまま、無ければ先頭の単語帳を開く
  meta.put({ key: ACTIVE_DECK_KEY, value: resolveActiveDeckId(data.decks, prevActive) });
  meta.put({ key: 'lastRestore', value: { restoredAt: nowIso, words: data.words.length } });
  await txDone(tx);
}

/**
 * store の deckId インデックスで、その単語帳のレコードを消す。
 * 先にキーを集めてから消す(同じトランザクションで後から書くレコードを消さないため)。
 */
async function deleteByDeck(store: IDBObjectStore, deckId: string): Promise<void> {
  const keys = await reqToPromise(store.index('deckId').getAllKeys(deckId));
  for (const k of keys) store.delete(k);
}

/**
 * 既定の単語帳(初期データの単語帳)の単語・章・学習履歴を初期データに戻す。
 * 設定とほかの単語帳は残す。1つのトランザクションで行う。
 */
export async function resetToSeed(db: IDBDatabase, seed: { chapters: Chapter[]; words: Word[] }, nowIso: string): Promise<void> {
  const tx = db.transaction(['decks', 'words', 'chapters', 'reviewLogs', 'meta'], 'readwrite');
  const words = tx.objectStore('words');
  const chapters = tx.objectStore('chapters');
  await deleteByDeck(words, DEFAULT_DECK_ID);
  await deleteByDeck(chapters, DEFAULT_DECK_ID);
  await deleteByDeck(tx.objectStore('reviewLogs'), DEFAULT_DECK_ID);
  const decks = tx.objectStore('decks');
  if ((await reqToPromise(decks.get(DEFAULT_DECK_ID))) == null) decks.put(defaultDeck(nowIso));
  for (const c of seed.chapters) chapters.put(c);
  for (const w of seed.words) words.put(w);
  tx.objectStore('meta').put({ key: SEED_FLAG_KEY, value: { importedAt: nowIso, count: seed.words.length, via: 'reset' } });
  await txDone(tx);
}
