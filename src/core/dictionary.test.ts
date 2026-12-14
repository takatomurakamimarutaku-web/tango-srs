import { describe, expect, it } from 'vitest';
import { dictionaryLinks, dictionaryQuery, frontQuery } from './dictionary';

describe('dictionaryQuery', () => {
  it('trims and collapses spaces', () => {
    expect(dictionaryQuery('  peau   jeune ')).toBe('peau jeune');
  });
  it('returns null for empty', () => {
    expect(dictionaryQuery('   ')).toBeNull();
    expect(dictionaryQuery(null)).toBeNull();
  });
});

describe('dictionaryLinks', () => {
  it('Japanese word: Weblio, Wiktionary, Google 翻訳 (ja → fr)', () => {
    const links = dictionaryLinks('若々しい', 'ja', 'fr', 'ja');
    expect(links.map((l) => l.id)).toEqual(['weblio', 'wiktionary', 'googleTranslate']);
    const enc = encodeURIComponent('若々しい');
    expect(links[0].url).toBe(`https://www.weblio.jp/content/${enc}`);
    expect(links[1].url).toBe(`https://ja.wiktionary.org/wiki/Special:Search?search=${enc}`);
    expect(links[2].url).toBe(`https://translate.google.com/?sl=ja&tl=fr&text=${enc}&op=translate`);
  });
  it('French word: Larousse first, translate fr → ja, Wiktionary in UI language', () => {
    const links = dictionaryLinks('peau jeune', 'fr', 'ja', 'fr');
    expect(links.map((l) => l.id)).toEqual(['larousse', 'wiktionary', 'googleTranslate']);
    expect(links[0].url).toBe('https://www.larousse.fr/dictionnaires/francais/peau%20jeune');
    expect(links[1].url).toBe('https://fr.wiktionary.org/wiki/Special:Search?search=peau%20jeune');
    expect(links[2].url).toBe('https://translate.google.com/?sl=fr&tl=ja&text=peau%20jeune&op=translate');
  });
  it('other languages get Wiktionary and Google 翻訳 only; zh uses zh-CN', () => {
    const links = dictionaryLinks('你好', 'zh', 'en', 'en');
    expect(links.map((l) => l.id)).toEqual(['wiktionary', 'googleTranslate']);
    expect(links[0].url.startsWith('https://en.wiktionary.org/')).toBe(true);
    expect(links[1].url).toContain('sl=zh-CN&tl=en');
  });
  it('encodes characters that would break the URL', () => {
    const links = dictionaryLinks('a/b?c&d#e', 'en', 'ja', 'ja');
    for (const l of links) expect(l.url).toContain('a%2Fb%3Fc%26d%23e');
  });
  it('same front and back language: translate into the UI language', () => {
    expect(dictionaryLinks('cat', 'en', 'en', 'ja').at(-1)!.url).toContain('sl=en&tl=ja');
  });
  it('no links for empty text', () => {
    expect(dictionaryLinks('  ', 'ja', 'fr', 'ja')).toEqual([]);
  });
  it('only https links', () => {
    for (const l of dictionaryLinks('x', 'ja', 'fr', 'xx')) expect(l.url.startsWith('https://')).toBe(true);
  });
});

describe('frontQuery', () => {
  it('prefers focus, falls back to word', () => {
    expect(frontQuery({ word: '若々しい肌', focus: '若々しい' })).toBe('若々しい');
    expect(frontQuery({ word: '肌', focus: null })).toBe('肌');
    expect(frontQuery({ word: '肌', focus: '  ' })).toBe('肌');
  });
});
