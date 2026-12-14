import { describe, expect, it } from 'vitest';
import { DEFAULT_DECK_ID, defaultDeck, resolveActiveDeckId, sortDecks } from './deck';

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
