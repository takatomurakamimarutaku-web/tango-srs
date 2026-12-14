// スキーマ v1 → v2(複数の単語帳)の移行のテスト。
// v1 の DB は、移行処理とは別に「当時の形」をこのテストで作る(移行処理のコードに頼らない)。
import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK_ID, DEFAULT_DECK_NAME } from '../core/deck';
import { DEFAULT_SETTINGS, type Word } from '../core/types';
import { readBackupData, resetToSeed, restoreBackup } from './backup';
import { ACTIVE_DECK_KEY, SCHEMA_VERSION, openDb, reqToPromise, txDone } from './idb';
import { getActiveDeckId, getAll, getDecks, getSettings, getWords, putWord, saveReview } from './repo';
import { SEED_FLAG_KEY, importSeedIfNeeded, prepareSeed, type SeedFile } from './seed';

const seed = JSON.parse(readFileSync(new URL('../../data/vocab_seed.json', import.meta.url), 'utf8')) as SeedFile;
const NOW = '2026-12-14T09:00:00.000Z';

type Rec = Record<string, unknown> & { id?: string; key?: string };

/** v1 の形の DB を作り、レコードを入れて閉じる。 */
async function makeV1(factory: IDBFactory, name: string, data: Record<'words' | 'chapters' | 'reviewLogs' | 'settings' | 'meta', Rec[]>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(name, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('words', { keyPath: 'id' });
      d.createObjectStore('chapters', { keyPath: 'id' });
      const logs = d.createObjectStore('reviewLogs', { keyPath: 'id' });
      logs.createIndex('wordId', 'wordId');
      logs.createIndex('reviewedAt', 'reviewedAt');
      d.createObjectStore('settings', { keyPath: 'key' });
      d.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const stores = Object.keys(data) as Array<keyof typeof data>;
  const tx = db.transaction(stores, 'readwrite');
  for (const s of stores) for (const r of data[s]) tx.objectStore(s).put(r);
  await txDone(tx);
  db.close();
}

/** 実際の利用状態に近い v1 のデータ: 初期データ96語・9章、学習履歴、設定、取り込み済みの印。 */
function v1Data() {
  const { words, chapters } = prepareSeed(seed, NOW);
  // prepareSeed は v2 の形(deckId 付き)を返すので、v1 の形に戻す
  const strip = (x: Rec) => {
    const { deckId: _d, ...rest } = x;
    return rest as Rec;
  };
  const w1 = words.map(strip);
  const logs: Rec[] = w1.slice(0, 5).map((w, i) => ({
    id: `log${i}`,
    wordId: w.id,
    reviewedAt: `2026-12-1${i}T08:00:00.000Z`,
    readingOk: true,
    meaningOk: i % 2 === 0,
    levelBefore: 2,
    levelAfter: i % 2 === 0 ? 4 : 2,
    masteredAfter: false,
    // v1 の途中で増えた任意の項目も、そのまま残ることを確かめる
    ...(i === 1 ? { direction: 'frJa' } : {}),
    ...(i === 2 ? { mode: 'mastered' } : {}),
  }));
  return {
    words: w1,
    chapters: chapters.map(strip),
    reviewLogs: logs,
    settings: [{ key: 'app', value: { ...DEFAULT_SETTINGS, dailyLimit: 17, onWrong: 'down', theme: 'dark' } }],
    meta: [{ key: SEED_FLAG_KEY, value: { importedAt: NOW, count: 96 } }, { key: 'lastCsvImport', value: { added: 1 } }, { key: 'lastBackup', value: { exportedAt: NOW, words: 96 } }],
  };
}

const byId = (a: Rec, b: Rec) => String(a.id).localeCompare(String(b.id));

describe('スキーマ v1 → v2 の移行', () => {
  it('既存の単語・章・学習履歴をすべて既定の単語帳に入れ、ほかの値は変えない', async () => {
    const factory = new IDBFactory();
    const before = v1Data();
    await makeV1(factory, 'mig-1', before);

    const db = await openDb('mig-1', factory);
    expect(db.version).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBe(2);

    for (const store of ['words', 'chapters', 'reviewLogs'] as const) {
      const after = (await getAll<Rec>(db, store)).sort(byId);
      const expected = before[store].map((r) => ({ ...r, deckId: DEFAULT_DECK_ID })).sort(byId);
      expect(after).toHaveLength(before[store].length);
      expect(after).toEqual(expected);
    }
    expect(before.words).toHaveLength(96);
    expect(before.chapters).toHaveLength(9);

    // 設定・取り込み済みの印はそのまま
    expect(await getSettings(db)).toEqual({ ...DEFAULT_SETTINGS, dailyLimit: 17, onWrong: 'down', theme: 'dark' });
    const tx = db.transaction('meta', 'readonly');
    expect(await reqToPromise(tx.objectStore('meta').get(SEED_FLAG_KEY))).toEqual(before.meta[0]);
    for (const m of before.meta) expect(await reqToPromise(tx.objectStore('meta').get(m.key as string))).toEqual(m);
    expect(await reqToPromise(tx.objectStore('meta').get(ACTIVE_DECK_KEY))).toEqual({ key: ACTIVE_DECK_KEY, value: DEFAULT_DECK_ID });

    // 既定の単語帳が1冊でき、開いている単語帳になる
    const decks = await getDecks(db);
    expect(decks).toHaveLength(1);
    expect(decks[0]).toMatchObject({ id: DEFAULT_DECK_ID, name: DEFAULT_DECK_NAME, front: 'ja', back: 'fr', order: 0, seed: true });
    expect(await getActiveDeckId(db)).toBe(DEFAULT_DECK_ID);

    // deckId のインデックスができている
    const itx = db.transaction(['words', 'chapters', 'reviewLogs'], 'readonly');
    for (const s of ['words', 'chapters', 'reviewLogs']) expect([...itx.objectStore(s).indexNames]).toContain('deckId');
    expect(await reqToPromise(itx.objectStore('words').index('deckId').count(DEFAULT_DECK_ID))).toBe(96);
    db.close();
  });

  it('移行は1回だけ。開き直しても単語帳は増えず、データも変わらない', async () => {
    const factory = new IDBFactory();
    await makeV1(factory, 'mig-2', v1Data());
    const db1 = await openDb('mig-2', factory);
    const snap = await readBackupData(db1);
    db1.close();
    const db2 = await openDb('mig-2', factory);
    expect(await readBackupData(db2)).toEqual(snap);
    expect(await getDecks(db2)).toHaveLength(1);
    // 初期データを重ねて取り込まない
    expect(await importSeedIfNeeded(db2, async () => seed, NOW)).toBeNull();
  });

  it('空の v1 の DB(初期データの取り込み前)も移行でき、そのあと初期データが既定の単語帳に入る', async () => {
    const factory = new IDBFactory();
    await makeV1(factory, 'mig-3', { words: [], chapters: [], reviewLogs: [], settings: [], meta: [] });
    const db = await openDb('mig-3', factory);
    expect(await getDecks(db)).toHaveLength(1);
    expect(await importSeedIfNeeded(db, async () => seed, NOW)).toBe(96);
    expect((await getWords(db, 'default')).every((w) => w.deckId === DEFAULT_DECK_ID)).toBe(true);
  });
});

describe('新規インストール(v0 → v2)', () => {
  it('既定の単語帳が作られ、初期データはそこに入る', async () => {
    const db = await openDb('fresh-1', new IDBFactory());
    expect((await getDecks(db)).map((d) => d.id)).toEqual([DEFAULT_DECK_ID]);
    await importSeedIfNeeded(db, async () => seed, NOW);
    const words = await getWords(db, 'default');
    expect(words).toHaveLength(96);
    expect(new Set(words.map((w) => w.deckId))).toEqual(new Set([DEFAULT_DECK_ID]));
  });

  it('採点の履歴には単語の deckId が入る', async () => {
    const db = await openDb('fresh-2', new IDBFactory());
    await importSeedIfNeeded(db, async () => seed, NOW);
    const w = (await getWords(db, 'default'))[0];
    const log = await saveReview(db, w, {
      wordId: w.id, deckId: w.deckId, reviewedAt: NOW, readingOk: true, meaningOk: true, levelBefore: null, levelAfter: 2, masteredAfter: false,
    });
    expect(log.deckId).toBe(DEFAULT_DECK_ID);
  });
});

describe('単語帳が複数あるときのデータ操作', () => {
  it('初期データに戻すのは既定の単語帳だけ。ほかの単語帳の単語は残る', async () => {
    const db = await openDb('multi-1', new IDBFactory());
    await importSeedIfNeeded(db, async () => seed, NOW);
    const tx = db.transaction('decks', 'readwrite');
    tx.objectStore('decks').put({ id: 'en', name: 'English', front: 'en', back: 'ja', order: 1, createdAt: NOW, updatedAt: NOW });
    await txDone(tx);
    const base = (await getWords(db, 'default'))[0];
    await putWord(db, { ...base, id: 'en-1', deckId: 'en', word: 'apple' });
    await putWord(db, { ...base, id: 'extra', word: 'extra' });

    await resetToSeed(db, prepareSeed(seed, NOW), NOW);
    const words = await getAll<Word>(db, 'words');
    expect(words.filter((w) => w.deckId === DEFAULT_DECK_ID)).toHaveLength(96);
    expect(words.some((w) => w.id === 'extra')).toBe(false);
    expect(words.find((w) => w.id === 'en-1')?.deckId).toBe('en');
    expect(await getDecks(db)).toHaveLength(2);
  });

  it('復元: 開いていた単語帳がバックアップに無ければ、先頭の単語帳を開く', async () => {
    const db = await openDb('multi-2', new IDBFactory());
    await importSeedIfNeeded(db, async () => seed, NOW);
    const data = await readBackupData(db);
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key: ACTIVE_DECK_KEY, value: 'gone' });
    await txDone(tx);
    await restoreBackup(db, data, NOW);
    expect(await getActiveDeckId(db)).toBe(DEFAULT_DECK_ID);
    expect(await getDecks(db)).toEqual(data.decks);
  });

  it('単語帳が1冊も無ければ、既定の単語帳を作って開く', async () => {
    const db = await openDb('multi-3', new IDBFactory());
    const tx = db.transaction('decks', 'readwrite');
    tx.objectStore('decks').clear();
    await txDone(tx);
    expect(await getActiveDeckId(db, NOW)).toBe(DEFAULT_DECK_ID);
    expect(await getDecks(db)).toHaveLength(1);
  });
});
