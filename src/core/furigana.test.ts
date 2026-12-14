import { describe, expect, it } from 'vitest';
import { alignRuby, focusRuby, headwordSegments, romajiToHiragana, showFuriganaOnCard } from './furigana';

describe('romajiToHiragana', () => {
  it.each([
    ['wakawakashii', 'わかわかしい'],
    ['ki ga mijikai', 'きがみじかい'],
    ['kakkou', 'かっこう'],
    ['shisso', 'しっそ'],
    ['kichoumen', 'きちょうめん'],
    ['sekininkan', 'せきにんかん'],
    ['konna', 'こんな'],
    ['kin\'en', 'きんえん'],
    ['kinen', 'きねん'],
    ['shinyou', 'しにょう'],
    ['shin\'you', 'しんよう'],
    ['kokoro dzuyoi', 'こころづよい'],
    ['chuujitsu', 'ちゅうじつ'],
    ['matcha', 'まっちゃ'],
    ['Tōkyō', 'とうきょう'],
    ['KAPPATSU', 'かっぱつ'],
    ['tsuku', 'つく'],
    ['fuji', 'ふじ'],
    ['kyakka', 'きゃっか'],
    ['ra-men', 'らーめん'],
  ])('%s → %s', (r, k) => {
    expect(romajiToHiragana(r)).toBe(k);
  });
  it('ローマ字として読めない文字があれば null', () => {
    expect(romajiToHiragana('qa')).toBeNull();
    expect(romajiToHiragana('わか')).toBeNull();
    expect(romajiToHiragana('x')).toBeNull();
    expect(romajiToHiragana('  ')).toBeNull();
  });
});

describe('alignRuby', () => {
  it('送りがなを除いて漢字だけに付ける', () => {
    expect(alignRuby('若々しい', 'わかわかしい')).toEqual([{ text: '若々', rt: 'わかわか' }, { text: 'しい' }]);
    expect(alignRuby('気が短い', 'きがみじかい')).toEqual([
      { text: '気', rt: 'き' },
      { text: 'が' },
      { text: '短', rt: 'みじか' },
      { text: 'い' },
    ]);
    expect(alignRuby('うつ伏せ', 'うつぶせ')).toEqual([{ text: 'うつ' }, { text: '伏', rt: 'ぶ' }, { text: 'せ' }]);
  });
  it('漢字だけの語は全体に付ける', () => {
    expect(alignRuby('几帳面', 'きちょうめん')).toEqual([{ text: '几帳面', rt: 'きちょうめん' }]);
  });
  it('カタカナはひらがなとして照合する', () => {
    expect(alignRuby('時間にルーズ', 'じかんにるーず')).toEqual([{ text: '時間', rt: 'じかん' }, { text: 'にルーズ' }]);
  });
  it('読みが末尾のかなを含まないときは、末尾のかなを外す', () => {
    expect(alignRuby('後悔する', 'こうかい')).toEqual([{ text: '後悔', rt: 'こうかい' }, { text: 'する' }]);
  });
  it('送りがなが合わないときは語全体に付ける', () => {
    expect(alignRuby('気が短い', 'たんき')).toEqual([{ text: '気が短い', rt: 'たんき' }]);
  });
  it('漢字が無ければ null', () => {
    expect(alignRuby('まめ', 'まめ')).toBeNull();
  });
});

describe('focusRuby / headwordSegments', () => {
  const w = { word: '若々しい肌', focus: '若々しい', reading: 'wakawakashii' };
  it('注目語の漢字にふりがなを付ける', () => {
    expect(headwordSegments(w, true)).toEqual({
      before: '',
      focus: [{ text: '若々', rt: 'わかわか' }, { text: 'しい' }],
      after: '肌',
    });
  });
  it('ふりがなを付けないときは注目語そのまま', () => {
    expect(headwordSegments(w, false)).toEqual({ before: '', focus: [{ text: '若々しい' }], after: '肌' });
  });
  it('読みが無い・読めないときはふりがなを付けない', () => {
    expect(focusRuby({ ...w, reading: null })).toBeNull();
    expect(focusRuby({ ...w, reading: 'わかわか' })).toBeNull();
    expect(headwordSegments({ ...w, reading: null }, true)?.focus).toEqual([{ text: '若々しい' }]);
  });
  it('注目語が無い単語は、読みを見出し語全体のものとみなす', () => {
    expect(headwordSegments({ word: '沈黙', focus: null, reading: 'chinmoku' }, true)).toEqual({
      before: '',
      focus: [{ text: '沈黙', rt: 'ちんもく' }],
      after: '',
    });
  });
  it('注目語が見出し語に含まれないときは null(画面で分けて表示)', () => {
    expect(headwordSegments({ word: '聞くのもけがらしい', focus: 'けがらわしい', reading: null }, true)).toBeNull();
  });
});

describe('showFuriganaOnCard', () => {
  it('answer は答えを見た後だけ、always は常に、off は出さない', () => {
    expect(showFuriganaOnCard('answer', false)).toBe(false);
    expect(showFuriganaOnCard('answer', true)).toBe(true);
    expect(showFuriganaOnCard('always', false)).toBe(true);
    expect(showFuriganaOnCard('off', true)).toBe(false);
  });
});
