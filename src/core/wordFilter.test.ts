import { describe, expect, it } from 'vitest';
import type { Chapter, Word } from './types';
import { EMPTY_QUERY, filterWords, isNewWord, isQueryActive, matchesQuery, normalizeForSearch, sortChapters, type WordQuery } from './wordFilter';

const TODAY = '2026-12-14';

function w(p: Partial<Word> & { id: string }): Word {
  return {
    word: `語${p.id}`,
    focus: null,
    reading: null,
    meaning: 'sens',
    chapterId: 'c1',
    level: 2,
    mastered: false,
    lastReviewed: '2026-12-01',
    nextDue: '2026-12-03',
    createdAt: '2026-04-01T00:00:00',
    updatedAt: '2026-04-01T00:00:00',
    ...p,
  };
}
const q = (p: Partial<WordQuery>): WordQuery => ({ ...EMPTY_QUERY, ...p });

describe('normalizeForSearch', () => {
  it('アクセント・大文字小文字・全角半角を無視する', () => {
    expect(normalizeForSearch('Peau  Jeûne')).toBe('peau jeune');
    expect(normalizeForSearch('ＡＢＣ　ｄ')).toBe('abc d');
    expect(normalizeForSearch('Émotion')).toBe('emotion');
  });
  it('カタカナをひらがなにそろえ、濁点は残す', () => {
    expect(normalizeForSearch('ガッカリ')).toBe('がっかり');
    expect(normalizeForSearch('ｶﾞｯｶﾘ')).toBe('がっかり');
    expect(normalizeForSearch('はかま')).not.toBe(normalizeForSearch('ばかま'));
  });
  it('アポストロフィの種類をそろえる', () => {
    expect(normalizeForSearch('d’émotions')).toBe("d'emotions");
  });
});

describe('matchesQuery', () => {
  const word = w({ id: '1', word: '若々しい肌', focus: '若々しい', reading: 'wakawakashii', meaning: 'peau jeune', memo: 'メモ欄' });

  it('見出し語・注目語・読み・意味・メモを検索する', () => {
    for (const text of ['肌', '若々しい', 'WAKAWAKA', 'jeune', 'めも']) expect(matchesQuery(word, q({ text }), TODAY), text).toBe(true);
    expect(matchesQuery(word, q({ text: 'vieux' }), TODAY)).toBe(false);
  });
  it('空白区切りは AND 検索', () => {
    expect(matchesQuery(word, q({ text: 'peau 肌' }), TODAY)).toBe(true);
    expect(matchesQuery(word, q({ text: 'peau 顔' }), TODAY)).toBe(false);
  });
  it('空の検索語はすべてに一致する', () => {
    expect(matchesQuery(word, q({ text: '   ' }), TODAY)).toBe(true);
  });
  it('章で絞り込む(章なしも選べる)', () => {
    expect(matchesQuery(word, q({ chapter: 'c1' }), TODAY)).toBe(true);
    expect(matchesQuery(word, q({ chapter: 'c2' }), TODAY)).toBe(false);
    expect(matchesQuery(word, q({ chapter: 'none' }), TODAY)).toBe(false);
    expect(matchesQuery(w({ id: '2', chapterId: null }), q({ chapter: 'none' }), TODAY)).toBe(true);
  });
  it('レベルで絞り込む', () => {
    const m = w({ id: 'm', mastered: true, level: null, nextDue: null });
    const n = w({ id: 'n', level: null, lastReviewed: null, nextDue: null });
    const l7 = w({ id: '7', level: 7 });
    expect(matchesQuery(l7, q({ level: 7 }), TODAY)).toBe(true);
    expect(matchesQuery(l7, q({ level: 4 }), TODAY)).toBe(false);
    expect(matchesQuery(m, q({ level: 'mastered' }), TODAY)).toBe(true);
    expect(matchesQuery(l7, q({ level: 'mastered' }), TODAY)).toBe(false);
    expect(matchesQuery(n, q({ level: 'new' }), TODAY)).toBe(true);
    expect(matchesQuery(l7, q({ level: 'new' }), TODAY)).toBe(false);
  });
  it('要修正だけ・復習対象だけで絞り込む', () => {
    expect(matchesQuery(w({ id: 'f', needsFix: true }), q({ needsFixOnly: true }), TODAY)).toBe(true);
    expect(matchesQuery(w({ id: 'g' }), q({ needsFixOnly: true }), TODAY)).toBe(false);
    expect(matchesQuery(w({ id: 'd', nextDue: TODAY }), q({ dueOnly: true }), TODAY)).toBe(true);
    expect(matchesQuery(w({ id: 'e', nextDue: '2026-12-15' }), q({ dueOnly: true }), TODAY)).toBe(false);
    expect(matchesQuery(w({ id: 'x', mastered: true, level: null, nextDue: null }), q({ dueOnly: true }), TODAY)).toBe(false);
  });
});

describe('isNewWord', () => {
  it('未習得でレベルが無い単語', () => {
    expect(isNewWord(w({ id: '1', level: null, lastReviewed: null }))).toBe(true);
    expect(isNewWord(w({ id: '2' }))).toBe(false);
    expect(isNewWord(w({ id: '3', mastered: true, level: null }))).toBe(false);
  });
});

describe('sortChapters / filterWords', () => {
  const chapters: Chapter[] = [
    { id: 'b', name: 'Bouche' },
    { id: 'a', name: 'Apparence' },
    { id: 'z', name: 'Zèbre', order: 0 },
  ];
  it('order 優先、無ければ名前順', () => {
    expect(sortChapters(chapters).map((c) => c.id)).toEqual(['z', 'a', 'b']);
  });
  it('章の順 → 追加日の順に並べ、章なしは最後', () => {
    const words = [
      w({ id: '1', chapterId: null }),
      w({ id: '2', chapterId: 'b', createdAt: '2026-05-01' }),
      w({ id: '3', chapterId: 'b', createdAt: '2026-04-01' }),
      w({ id: '4', chapterId: 'a' }),
      w({ id: '5', chapterId: 'unknown' }),
      w({ id: '6', chapterId: 'z' }),
    ];
    expect(filterWords(words, chapters, EMPTY_QUERY, TODAY).map((x) => x.id)).toEqual(['6', '4', '3', '2', '5', '1']);
  });
  it('元の配列を変更しない', () => {
    const words = [w({ id: '2', chapterId: 'b' }), w({ id: '1', chapterId: 'a' })];
    filterWords(words, chapters, EMPTY_QUERY, TODAY);
    expect(words.map((x) => x.id)).toEqual(['2', '1']);
  });
});

describe('isQueryActive', () => {
  it('既定のままなら false', () => {
    expect(isQueryActive(EMPTY_QUERY)).toBe(false);
    expect(isQueryActive(q({ text: ' ' }))).toBe(false);
    expect(isQueryActive(q({ level: 'mastered' }))).toBe(true);
  });
});
