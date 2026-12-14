import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { planNotionImport } from '../core/notionCsv';
import { DEFAULT_LEVELS, type Word } from '../core/types';
import { openDb } from './idb';
import { applyNotionImport } from './notionImport';
import { getChapters, getWords, putChapters, putWord } from './repo';

const NOW = '2026-12-14T09:00:00.000Z';
const old: Word = {
  deckId: 'default',
  id: 'w1', word: '顔', focus: null, reading: 'kao', meaning: 'visage', chapterId: 'c1',
  level: 4, mastered: false, lastReviewed: '2026-12-10', nextDue: '2026-12-14',
  createdAt: NOW, updatedAt: NOW,
};

describe('applyNotionImport', () => {
  it('新しい章・単語の追加と既存の単語の更新を書き、ほかの単語は残す', async () => {
    const db = await openDb('csv-import-1', new IDBFactory());
    await putChapters(db, [{ id: 'c1', deckId: 'default', name: 'Apparence', order: 0 }]);
    await putWord(db, old);
    await putWord(db, { ...old, id: 'w2', word: '手', meaning: 'main' });
    let n = 0;
    const r = planNotionImport(
      'Vocabulaire,Sens,vocab chapter\n顔,figure,Apparence (https://x/p/1)\n口,bouche,Bouche (https://x/p/2)\n',
      { words: await getWords(db, 'default'), chapters: await getChapters(db, 'default') },
      { updateExisting: true, levels: DEFAULT_LEVELS, nowIso: NOW, newId: () => `n${++n}`, deckId: 'default' },
    );
    if (!r.ok) throw new Error('plan failed');
    await applyNotionImport(db, r.plan, NOW, 'test.csv');
    const words = (await getWords(db, 'default')).sort((a, b) => a.id.localeCompare(b.id));
    expect(words.map((w) => [w.word, w.meaning, w.level])).toEqual([
      ['口', 'bouche', null],
      ['顔', 'figure', 4],
      ['手', 'main', 4],
    ]);
    expect((await getChapters(db, 'default')).map((c) => c.name).sort()).toEqual(['Apparence', 'Bouche']);
  });
});
