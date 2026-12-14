// IndexedDB の薄いラッパー(依存ライブラリなし)。

/** 現在のスキーマの版。ストア構成を変えるときは上げて、upgrade に移行処理を足す。 */
export const SCHEMA_VERSION = 1;
export const DB_NAME = 'tango-srs';

export type StoreName = 'words' | 'chapters' | 'reviewLogs' | 'settings' | 'meta';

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

/** スキーマの移行。oldVersion から SCHEMA_VERSION まで順に適用する。 */
export function upgrade(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore('words', { keyPath: 'id' });
    db.createObjectStore('chapters', { keyPath: 'id' });
    const logs = db.createObjectStore('reviewLogs', { keyPath: 'id' });
    logs.createIndex('wordId', 'wordId');
    logs.createIndex('reviewedAt', 'reviewedAt');
    db.createObjectStore('settings', { keyPath: 'key' });
    db.createObjectStore('meta', { keyPath: 'key' });
  }
}

export function openDb(name = DB_NAME, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(name, SCHEMA_VERSION);
    req.onupgradeneeded = (ev) => upgrade(req.result, ev.oldVersion);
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
