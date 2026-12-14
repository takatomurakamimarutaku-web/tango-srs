import { describe, expect, it } from 'vitest';
import { DECK_NAME_MAX, DEFAULT_DECK_ID, createDeck, defaultDeck, isDeckLang, resolveActiveDeckId, sortDecks, speechTagOf, updateDeck, validateDeckName } from './deck';

const NOW = '2026-12-14T09:00:00.000Z';
const d = (id: string, order: number, createdAt = NOW) => ({ ...defaultDeck(createdAt), id, order, seed: undefined });

describe('単語帳', () => {
  it('既定の単語帳は日本語→フランス語で、初期データの単語帳', () => {
    expect(defaultDeck(NOW)).toEqual({
      id: DEFAULT_DECK_ID, name: '日本語 → フランス語', front: 'ja', back: 'fr', order: 0, seed: true, createdAt: NOW, updatedAt: NOW,
    });
  });
  it('並び順 → 作成日時の順に並べる', () => {
    const list = [d('b', 1), d('c', 0, '2026-12-15T00:00:00.000Z'), d('a', 0)];
    expect(sortDecks(list).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });
  it('保存されている id が使えなければ先頭、単語帳が無ければ null', () => {
    const list = [d('b', 1), d('a', 0)];
    expect(resolveActiveDeckId(list, 'b')).toBe('b');
    expect(resolveActiveDeckId(list, 'zz')).toBe('a');
    expect(resolveActiveDeckId(list, undefined)).toBe('a');
    expect(resolveActiveDeckId([], 'a')).toBeNull();
  });
});

describe('単語帳の作成・検証・言語', () => {
  const decks = [d('a', 0), { ...d('b', 3), name: 'English' }];
  it('名前: 空・長すぎ・同じ名前は不可。自分自身とは比べない', () => {
    expect(validateDeckName('  ', decks, null)).toBe('empty');
    expect(validateDeckName('x'.repeat(DECK_NAME_MAX + 1), decks, null)).toBe('tooLong');
    expect(validateDeckName(' English ', decks, null)).toBe('duplicate');
    expect(validateDeckName('English', decks, 'b')).toBeNull();
    expect(validateDeckName('Español', decks, null)).toBeNull();
  });
  it('新しい単語帳は最後に並び、名前の空白を除く', () => {
    expect(createDeck(decks, { name: ' Español ', front: 'ja', back: 'es' }, 'c', NOW)).toEqual({
      id: 'c', name: 'Español', front: 'ja', back: 'es', order: 4, createdAt: NOW, updatedAt: NOW,
    });
    expect(createDeck([], { name: 'x', front: 'ja', back: 'en' }, 'c', NOW).order).toBe(0);
  });
  it('変更は名前・言語・更新日時だけ', () => {
    const base = defaultDeck(NOW);
    expect(updateDeck(base, { name: ' 仏単語 ', front: 'fr', back: 'ja' }, 'T')).toEqual({ ...base, name: '仏単語', front: 'fr', back: 'ja', updatedAt: 'T' });
  });
  it('読み上げの言語タグ', () => {
    expect(speechTagOf('ja')).toBe('ja-JP');
    expect(speechTagOf('fr')).toBe('fr-FR');
    expect(speechTagOf('en')).toBe('en-US');
    expect(speechTagOf('xx')).toBe('xx');
    expect(isDeckLang('ko')).toBe(true);
    expect(isDeckLang('xx')).toBe(false);
  });
});
