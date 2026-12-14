import { describe, expect, it } from 'vitest';
import { judgeReading } from './typedAnswer';
import { maskToText, meaningMask, readingMask, sanitizeRomaji } from './typedMask';

const m = (input: string, answer: string) => maskToText(meaningMask(input, answer));
const r = (input: string, answer: string) => maskToText(readingMask(input, answer));

describe('meaningMask', () => {
  it('未入力は答えの文字数ぶんの・、語の区切りはすき間', () => {
    expect(m('', 'chat')).toBe('・・・・');
    expect(m('', 'peau jeune')).toBe('・・・・ ・・・・・');
  });
  it('位置ごとに合えば○、違えば×', () => {
    expect(m('ch', 'chat')).toBe('○○・・');
    expect(m('cx', 'chat')).toBe('○×・・');
    expect(m('chat', 'chat')).toBe('○○○○');
  });
  it('アクセント・大文字小文字・合字は合っている扱い', () => {
    expect(m('Negli', 'négligée')).toBe('○○○○○・・・');
    expect(m('NÉGLIGÉE', 'negligee')).toBe('○○○○○○○○');
    expect(m('coeur', 'cœur')).toBe('○○○○○');
  });
  it('語ごとに比べる(次の語は空白のあとから)', () => {
    expect(m('peau j', 'peau jeune')).toBe('○○○○ ○・・・・');
    expect(m('peau', 'peau jeune')).toBe('○○○○ ・・・・・');
  });
  it('1文字抜けると、その語の以降は×になる', () => {
    expect(m('cat', 'chat')).toBe('○××・');
  });
  it('答えより長い分は × を足す', () => {
    expect(m('chats', 'chat')).toBe('○○○○×');
    expect(m('chat noir', 'chat')).toBe('○○○○××××');
  });
  it('候補が複数なら入力に最も近い候補の文字数で表示する', () => {
    expect(m('', 'triste / morose')).toBe('・・・・・・');
    expect(m('mor', 'triste / morose')).toBe('○○○・・・');
    expect(m('tri', 'triste ; morose')).toBe('○○○・・・');
  });
  it('答えの句読点・ハイフンは数えない(ハイフンは空白)', () => {
    expect(m('', 'Bonjour !')).toBe('・・・・・・・');
    expect(m('', 'peut-être')).toBe('・・・・ ・・・・');
  });
});

describe('readingMask', () => {
  it('ローマ字の答え: ヘボン式の文字数で・を出す', () => {
    expect(r('', 'shisso')).toBe('・・・・・・');
    expect(r('', 'ki ga mijikai')).toBe('・・ ・・ ・・・・・・・');
  });
  it('入力が合えば○', () => {
    expect(r('shi', 'shisso')).toBe('○○○・・・');
    expect(r('sakura', 'sakura')).toBe('○○○○○○');
  });
  it('訓令式で打てば、その書き方の文字数に合わせる(shi→si で1文字減る)', () => {
    expect(r('si', 'shisso')).toBe('○○・・・');
    expect(r('sisso', 'shisso')).toBe('○○○○○');
    expect(r('tuki', 'tsuki')).toBe('○○○○');
    expect(r('hune', 'fune')).toBe('○○○○');
  });
  it('打ち始め(どちらの書き方とも合う)はヘボン式で数える', () => {
    expect(r('s', 'shisso')).toBe('○・・・・・');
  });
  it('かなの答えも同じように数える', () => {
    expect(r('', 'さくら')).toBe('・・・・・・');
    expect(r('kakkou', 'かっこう')).toBe('○○○○○○');
    expect(r('', 'きゃく')).toBe('・・・・・');
    expect(r('sya', 'しゃ')).toBe('○○○');
    expect(r('matcha', 'まっちゃ')).toBe('○○○○○○');
    expect(r('', 'コーヒー')).toBe('・・・・・・');
  });
  it('ん の書き方(n / nn / m)', () => {
    expect(r('konnichiha', 'こんにちは')).toBe('○○○○○○○○○○');
    expect(r('shinbun', 'しんぶん')).toBe('○○○○○○○');
    expect(r('shimbun', 'しんぶん')).toBe('○○○○○○○');
    expect(r('kinn', 'きん')).toBe('○○○○');
  });
  it('入力の空白は無視する', () => {
    expect(r('kiga', 'ki ga mijikai')).toBe('○○ ○○ ・・・・・・・');
    expect(r('ki ga', 'ki ga mijikai')).toBe('○○ ○○ ・・・・・・・');
  });
  it('違う文字は×、長すぎる分は×を足す', () => {
    expect(r('sakuro', 'sakura')).toBe('○○○○○×');
    expect(r('sakuraa', 'sakura')).toBe('○○○○○○×');
  });
  it('大文字・長音記号', () => {
    expect(r('Oogara', 'oogara')).toBe('○○○○○○');
    expect(r('tōkyou', 'とうきょう')).toBe('○○○○○○○');
  });
  it('全部○なら答え合わせも正解になる', () => {
    for (const [input, ans] of [
      ['sisso', 'shisso'],
      ['shimbun', 'しんぶん'],
      ['matcha', 'まっちゃ'],
      ['tuki', 'tsuki'],
      ['konnichiha', 'こんにちは'],
      ['kakkou', 'kakkou'],
    ]) {
      expect(readingMask(input, ans).every((c) => c === 'ok' || c === 'gap')).toBe(true);
      expect(judgeReading(input, ans)).toBe('exact');
    }
  });
});

describe('sanitizeRomaji', () => {
  it('英字・空白・アポストロフィ・ハイフンは残す', () => {
    expect(sanitizeRomaji("kan'i ki-ga")).toEqual({ value: "kan'i ki-ga", removed: false });
  });
  it('全角英字は半角にする(取り除いた扱いにしない)', () => {
    expect(sanitizeRomaji('ｓａｋｕｒａ')).toEqual({ value: 'sakura', removed: false });
  });
  it('かな・漢字は取り除く', () => {
    expect(sanitizeRomaji('saくら')).toEqual({ value: 'sa', removed: true });
    expect(sanitizeRomaji('桜')).toEqual({ value: '', removed: true });
  });
  it('長音記号つきの母音は残す', () => {
    expect(sanitizeRomaji('tōkyō')).toEqual({ value: 'tōkyō', removed: false });
  });
});

describe('meaningMask(単語帳の言語ごと)', () => {
  const ml = (input: string, answer: string, lang: string) => maskToText(meaningMask(input, answer, lang));
  it('ドイツ語: ß は ss の2文字、ä は a と打っても ae と打っても合う', () => {
    expect(ml('', 'Straße', 'de')).toBe('・・・・・・・');
    expect(ml('Strass', 'Straße', 'de')).toBe('○○○○○○・');
    expect(ml('Mad', 'Mädchen', 'de')).toBe('○○○・・・・');
    expect(ml('Maed', 'Mädchen', 'de')).toBe('○○○○・・・・');
  });
  it('スペイン語: ¿¡ は数えず、ñ は n と打っても合う', () => {
    expect(ml('', '¿Cómo estás?', 'es')).toBe('・・・・ ・・・・・');
    expect(ml('nin', 'niño', 'es')).toBe('○○○・');
  });
  it('日中韓: 空白を詰めて1文字ずつ', () => {
    expect(ml('黒い', '黒い 猫', 'ja')).toBe('○○・');
    expect(ml('', '검은 고양이', 'ko')).toBe('・・・・・');
    expect(ml('你', '你好', 'zh')).toBe('○・');
  });
  it('既定はフランス語', () => {
    expect(maskToText(meaningMask('coeur', 'cœur'))).toBe('○○○○○');
  });
});
