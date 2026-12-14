// 単語帳ごとの読み書き(複数の単語帳②)。
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createDeck, DEFAULT_DECK_ID } from '../core/deck';
import type { Word } from '../core/types';
import { openDb, reqToPromise } from './idb';
import {
  countByDeck, countReviewedOn, deleteDeck, getActiveDeckId, getAll, getChapters, getDecks, getDeckLogs, getWords, putChapters, putDeck, putWord, saveReview, setActiveDeckId,
} from './repo';

const NOW = '2026-12-14T09:00:00.000Z';
let n = 0;
const word = (id: string, deckId: string): Word => ({
  id, deckId, word: id, focus: null, reading: null, meaning: 'm', chapterId: null, level: null, mastered: false, lastReviewed: null, nextDue: null, createdAt: NOW, updatedAt: NOW,
});

async function twoDecks() {
  const db = await openDb(`deck-${n++}`, new IDBFactory());
  const en = createDeck(await getDecks(db), { name: 'English', front: 'en', back: 'ja' }, 'en', NOW);
  await putDeck(db, en);
  await putWord(db, word('a', DEFAULT_DECK_ID));
  await putWord(db, word('b', 'en'));
  await putWord(db, word('c', 'en'));
  await putChapters(db, [{ id: 'ch', deckId: 'en', name: 'X', order: 0 }]);
  const log = (wordId: string, deckId: string) => ({ wordId, deckId, reviewedAt: new Date(2026, 11, 14, 9).toISOString(), readingOk: null, meaningOk: true, levelBefore: null, levelAfter: 2, masteredAfter: false });
  await saveReview(db, word('a', DEFAULT_DECK_ID), log('a', DEFAULT_DECK_ID));
  await saveReview(db, word('b', 'en'), log('b', 'en'));
  await saveReview(db, word('c', 'en'), log('c', 'en'));
  return db;
}

describe('単語帳ごとの読み書き', () => {
  it('単語・章・履歴・今日の採点数は単語帳ごと', async () => {
    const db = await twoDecks();
    expect((await getWords(db, 'en')).map((w) => w.id).sort()).toEqual(['b', 'c']);
    expect((await getWords(db, DEFAULT_DECK_ID)).map((w) => w.id)).toEqual(['a']);
    expect(await getChapters(db, DEFAULT_DECK_ID)).toEqual([]);
    expect(await getDeckLogs(db, 'en')).toHaveLength(2);
    expect(await countReviewedOn(db, '2026-12-14', 'en')).toBe(2);
    expect(await countReviewedOn(db, '2026-12-14', DEFAULT_DECK_ID)).toBe(1);
    expect(await countByDeck(db, 'words', 'en')).toBe(2);
    expect((await getDecks(db)).map((d) => d.id)).toEqual([DEFAULT_DECK_ID, 'en']);
  });

  it('開く単語帳を保存できる', async () => {
    const db = await twoDecks();
    await setActiveDeckId(db, 'en');
    expect(await getActiveDeckId(db)).toBe('en');
  });

  it('削除: その単語帳の単語・章・履歴だけを消し、開いていれば先頭の単語帳を開く', async () => {
    const db = await twoDecks();
    await setActiveDeckId(db, 'en');
    expect(await deleteDeck(db, 'en')).toBe(true);
    expect((await getDecks(db)).map((d) => d.id)).toEqual([DEFAULT_DECK_ID]);
    expect((await getAll<Word>(db, 'words')).map((w) => w.id)).toEqual(['a']);
    expect(await getAll(db, 'chapters')).toEqual([]);
    expect(await getAll(db, 'reviewLogs')).toHaveLength(1);
    const tx = db.transaction('meta', 'readonly');
    expect(((await reqToPromise(tx.objectStore('meta').get('activeDeckId'))) as { value: string }).value).toBe(DEFAULT_DECK_ID);
  });

  it('最後の1冊・無い単語帳は消さない', async () => {
    const db = await twoDecks();
    expect(await deleteDeck(db, 'zz')).toBe(false);
    expect(await deleteDeck(db, 'en')).toBe(true);
    expect(await deleteDeck(db, DEFAULT_DECK_ID)).toBe(false);
    expect(await getWords(db, DEFAULT_DECK_ID)).toHaveLength(1);
  });
});
