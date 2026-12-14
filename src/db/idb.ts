// IndexedDB の薄いラッパー(依存ライブラリなし)。
import { DEFAULT_DECK_ID, defaultDeck } from '../core/deck';

/** 現在のスキーマの版。ストア構成を変えるときは上げて、upgrade に移行処理を足す。 */
export const SCHEMA_VERSION = 2;
export const DB_NAME = 'tango-srs';

export type StoreName = 'decks' | 'words' | 'chapters' | 'reviewLogs' | 'settings' | 'meta';

/** 開いている単語帳の id を置く meta のキー */
export const ACTIVE_DECK_KEY = 'activeDeckId';

export function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

/**
 * スキーマの移行。oldVersion から SCHEMA_VERSION まで順に適用する。
 * tx は versionchange トランザクション。移行全体が1つのトランザクションなので、
 * 途中で失敗したら DB は元の版・元のデータのまま残る。
 */
export function upgrade(db: IDBDatabase, oldVersion: number, tx: IDBTransaction, nowIso: string = new Date().toISOString()): void {
  if (oldVersion < 1) {
    db.createObjectStore('words', { keyPath: 'id' });
    db.createObjectStore('chapters', { keyPath: 'id' });
    const logs = db.createObjectStore('reviewLogs', { keyPath: 'id' });
    logs.createIndex('wordId', 'wordId');
    logs.createIndex('reviewedAt', 'reviewedAt');
    db.createObjectStore('settings', { keyPath: 'key' });
    db.createObjectStore('meta', { keyPath: 'key' });
  }
  if (oldVersion < 2) {
    // v2: 複数の単語帳。既存の単語・章・学習履歴は、すべて既定の単語帳に入れる。
    // 学習状況(レベル・次の復習日など)や設定は変えない。
    db.createObjectStore('decks', { keyPath: 'id' });
    for (const name of ['words', 'chapters', 'reviewLogs'] as const) {
      const store = tx.objectStore(name);
      store.createIndex('deckId', 'deckId');
      const cur = store.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) return;
        const rec = c.value as { deckId?: unknown };
        if (typeof rec.deckId !== 'string') c.update({ ...rec, deckId: DEFAULT_DECK_ID });
        c.continue();
      };
    }
    tx.objectStore('decks').put(defaultDeck(nowIso));
    tx.objectStore('meta').put({ key: ACTIVE_DECK_KEY, value: DEFAULT_DECK_ID });
    tx.objectStore('meta').put({ key: 'migratedV2', value: { migratedAt: nowIso, fromVersion: oldVersion } });
  }
}

export function openDb(name = DB_NAME, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(name, SCHEMA_VERSION);
    req.onupgradeneeded = (ev) => upgrade(req.result, ev.oldVersion, req.transaction!);
    req.onsuccess = () => {
      const db = req.result;
      // 別タブで新しい版が開かれたら閉じる(更新をブロックしない)
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB の更新が他のタブにブロックされました'));
  });
}
