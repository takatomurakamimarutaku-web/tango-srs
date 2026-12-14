import { describe, expect, it } from 'vitest';
import { addChapter, countWordsByChapter, detachWords, moveChapter, normalizeOrder, renameChapter, validateChapterName } from './chapters';
import type { Chapter, Word } from './types';

const chapters: Chapter[] = [
  { id: 'b', name: 'Bouche' },
  { id: 'a', name: 'Apparence' },
  { id: 'p', name: 'Personnalité' },
];

function w(id: string, chapterId: string | null): Word {
  return {
    id, word: id, focus: null, reading: null, meaning: 'm', chapterId, level: 2, mastered: false,
    lastReviewed: null, nextDue: null, createdAt: 'c', updatedAt: 'u',
  };
}

describe('validateChapterName', () => {
  it('空と、表記ゆれを無視した重複はエラー', () => {
    expect(validateChapterName('  ', chapters, null)).toBe('nameRequired');
    expect(validateChapterName('personnalite', chapters, null)).toBe('nameDuplicate');
    expect(validateChapterName('Personnalité', chapters, 'p')).toBeNull();
    expect(validateChapterName('Yeux', chapters, null)).toBeNull();
  });
});

describe('normalizeOrder / addChapter / renameChapter', () => {
  it('order が無い章は名前順で 0,1,2… を振る', () => {
    expect(normalizeOrder(chapters).map((c) => [c.id, c.order])).toEqual([['a', 0], ['b', 1], ['p', 2]]);
  });
  it('追加した章は最後になり、名前の前後の空白は除く', () => {
    const r = addChapter(chapters, ' Yeux ', 'y', 'd1');
    expect(r.map((c) => [c.id, c.order])).toEqual([['a', 0], ['b', 1], ['p', 2], ['y', 3]]);
    expect(r[3].name).toBe('Yeux');
    expect(r[3].deckId).toBe('d1');
  });
  it('名前を変えても他の章と順番は変わらない', () => {
    const r = renameChapter(chapters, 'b', ' Lèvres ');
    expect(r.map((c) => c.name)).toEqual(['Lèvres', 'Apparence', 'Personnalité']);
  });
});

describe('moveChapter', () => {
  it('上下に入れ替え、order を振り直す', () => {
    expect(moveChapter(chapters, 'p', -1).map((c) => [c.id, c.order])).toEqual([['a', 0], ['p', 1], ['b', 2]]);
    expect(moveChapter(chapters, 'a', 1).map((c) => c.id)).toEqual(['b', 'a', 'p']);
  });
  it('端では動かさない', () => {
    expect(moveChapter(chapters, 'a', -1).map((c) => c.id)).toEqual(['a', 'b', 'p']);
    expect(moveChapter(chapters, 'p', 1).map((c) => c.id)).toEqual(['a', 'b', 'p']);
  });
  it('元の配列を変更しない', () => {
    const copy = structuredClone(chapters);
    moveChapter(chapters, 'p', -1);
    expect(chapters).toEqual(copy);
  });
});

describe('countWordsByChapter / detachWords', () => {
  const words = [w('1', 'a'), w('2', 'a'), w('3', 'b'), w('4', null)];
  it('章ごとの単語数', () => {
    const m = countWordsByChapter(words);
    expect([m.get('a'), m.get('b'), m.get(null), m.get('p')]).toEqual([2, 1, 1, undefined]);
  });
  it('削除する章の単語だけを章なしにする', () => {
    const r = detachWords(words, 'a', 'now');
    expect(r.map((x) => [x.id, x.chapterId, x.updatedAt])).toEqual([['1', null, 'now'], ['2', null, 'now']]);
  });
});
