import { describe, expect, it } from 'vitest';
import {
  answerCandidates,
  editDistance,
  judgeMeaning,
  judgeReading,
  judgeReadingFor,
  isRomajiReading,
  kanaToRomaji,
  normalizeAnswer,
  normalizeFrench,
  normalizeReading,
  typoAllowance,
  verdictToOk,
} from './typedAnswer';

describe('normalizeFrench', () => {
  it('大文字小文字・空白・句読点・アポストロフィ・合字をそろえ、アクセントは残す', () => {
    expect(normalizeFrench('  Peau   Jeune ! ')).toBe('peau jeune');
    expect(normalizeFrench('chuchotter à l’oreille')).toBe("chuchotter à l'oreille");
    expect(normalizeFrench("l ' oreille")).toBe("l'oreille");
    expect(normalizeFrench('cœur')).toBe('coeur');
    expect(normalizeFrench('peut-être')).toBe('peut être');
    expect(normalizeFrench('ＡＢＣ')).toBe('abc');
  });
});

describe('editDistance', () => {
  it('挿入・削除・置換・入れ替えを1と数える', () => {
    expect(editDistance('abc', 'abc')).toBe(0);
    expect(editDistance('abc', 'abd')).toBe(1);
    expect(editDistance('abc', 'ab')).toBe(1);
    expect(editDistance('abc', 'acb')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });
  it('上限を超えたら max+1 で打ち切る', () => {
    expect(editDistance('aaaaaaaa', 'bbbbbbbb', 2)).toBe(3);
    expect(editDistance('a', 'abcdef', 1)).toBe(2);
  });
});

describe('typoAllowance', () => {
  it('4文字以下は0、5〜11は1、12以上は2', () => {
    expect(typoAllowance(4)).toBe(0);
    expect(typoAllowance(5)).toBe(1);
    expect(typoAllowance(11)).toBe(1);
    expect(typoAllowance(12)).toBe(2);
  });
});

describe('answerCandidates', () => {
  it('/ と ; で区切る', () => {
    expect(answerCandidates('triste / mélancolique; morose')).toEqual(['triste', 'mélancolique', 'morose']);
    expect(answerCandidates('peau jeune')).toEqual(['peau jeune']);
  });
});

describe('judgeMeaning', () => {
  it('表記ゆれを除いて一致すれば exact', () => {
    expect(judgeMeaning('Peau jeune.', 'peau jeune')).toBe('exact');
    expect(judgeMeaning("chuchotter à l'oreille", 'chuchotter à l’oreille')).toBe('exact');
  });
  it('アクセントだけ違えば accent(正解扱い)', () => {
    expect(judgeMeaning('tenue negligee', 'tenue négligée')).toBe('accent');
    expect(verdictToOk('accent')).toBe(true);
  });
  it('長さに応じた少しの打ち間違いは close(既定は不正解)', () => {
    expect(judgeMeaning('tenue negligé', 'tenue négligée')).toBe('close');
    expect(judgeMeaning('sentiment de vid', 'sentiment de vide')).toBe('close');
    expect(judgeMeaning('voyage insoucaint', 'voyage insouciant')).toBe('close');
    expect(verdictToOk('close')).toBe(false);
  });
  it('短い語は打ち間違いを許さない', () => {
    expect(judgeMeaning('chat', 'chap')).toBe('wrong');
  });
  it('違う答え・空欄は wrong', () => {
    expect(judgeMeaning('peau vieille', 'peau jeune')).toBe('wrong');
    expect(judgeMeaning('   ', 'peau jeune')).toBe('wrong');
    expect(verdictToOk('wrong')).toBe(false);
  });
  it('候補のどれかに一致すれば正解。exact を優先する', () => {
    expect(judgeMeaning('morose', 'triste / morose')).toBe('exact');
    expect(judgeMeaning('melancolique', 'mélancolique / melancolique')).toBe('exact');
  });
});

describe('kanaToRomaji', () => {
  it('ひらがな・カタカナ・拗音・促音・撥音・長音', () => {
    expect(kanaToRomaji('わかわかしい')).toBe('wakawakasii');
    expect(kanaToRomaji('かっこう')).toBe('kakkou');
    expect(kanaToRomaji('しゃしん')).toBe("syasin'");
    expect(kanaToRomaji('コーヒー')).toBe('koohii');
    expect(kanaToRomaji('ちょっと')).toBe('tyotto');
  });
});

describe('normalizeReading', () => {
  it('ヘボン式・訓令式・かなを同じ形にする', () => {
    const forms = ['shashin', 'syasin', 'しゃしん', 'シャシン', 'sha shin'];
    const set = new Set(forms.map(normalizeReading));
    expect(set.size).toBe(1);
  });
  it('長音記号・ん の書き方・dzu をそろえる', () => {
    expect(normalizeReading('tōkyō')).toBe(normalizeReading('toukyou'));
    expect(normalizeReading('sampo')).toBe(normalizeReading('sanpo'));
    expect(normalizeReading("kan'i")).toBe('kani');
    expect(normalizeReading('kokoro dzuyoi')).toBe(normalizeReading('こころづよい'));
    expect(normalizeReading('chotto')).toBe(normalizeReading('ちょっと'));
    expect(normalizeReading('matcha')).toBe(normalizeReading('まっちゃ'));
    expect(normalizeReading('konnichiwa')).toBe(normalizeReading('konnitiwa'));
  });
});

describe('judgeReading', () => {
  it('かなでもローマ字でも、空白の有無が違っても正解', () => {
    expect(judgeReading('かっこう', 'kakkou')).toBe('exact');
    expect(judgeReading('kigamijikai', 'ki ga mijikai')).toBe('exact');
    expect(judgeReading('きがみじかい', 'ki ga mijikai')).toBe('exact');
    expect(judgeReading('wakawakashii', 'wakawakashii')).toBe('exact');
  });
  it('少しの打ち間違いは close、短い読みは厳しく', () => {
    expect(judgeReading('wakawakasi', 'wakawakashii')).toBe('close');
    expect(judgeReading('kako', 'kakkou')).toBe('wrong');
    expect(judgeReading('', 'kakkou')).toBe('wrong');
  });
});

describe('judgeReadingFor', () => {
  it('表が日本語ならローマ字として判定する', () => {
    expect(isRomajiReading('ja')).toBe(true);
    expect(judgeReadingFor('sisso', 'shisso', 'ja')).toBe('exact');
  });
  it('表が日本語でなければ、意味と同じ規則(アクセント記号の違いは正解扱い)', () => {
    expect(isRomajiReading('zh')).toBe(false);
    expect(judgeReadingFor('ni hao', 'nǐ hǎo', 'zh')).toBe('accent');
    expect(judgeReadingFor('nǐ hǎo', 'nǐ hǎo', 'zh')).toBe('exact');
  });
});

describe('judgeMeaning(単語帳の言語ごと)', () => {
  it('既定はフランス語で、今までと同じ', () => {
    expect(judgeMeaning('coeur', 'cœur')).toBe('exact');
    expect(judgeMeaning('coeur', 'cœur', 'fr')).toBe('exact');
  });
  it('ドイツ語: ß=ss と ä=ae は正解、ウムラウトを外しただけならアクセント違い(正解扱い)', () => {
    expect(judgeMeaning('Strasse', 'Straße', 'de')).toBe('exact');
    expect(judgeMeaning('Maedchen', 'Mädchen', 'de')).toBe('exact');
    expect(judgeMeaning('Mädchen', 'Maedchen', 'de')).toBe('exact');
    expect(judgeMeaning('Madchen', 'Mädchen', 'de')).toBe('accent');
    expect(judgeMeaning('schoen', 'schön', 'de')).toBe('exact');
    expect(judgeMeaning('Fuesse', 'Füße', 'de')).toBe('exact');
    expect(verdictToOk(judgeMeaning('Madchen', 'Mädchen', 'de'))).toBe(true);
  });
  it('ae を ä とみなすのはドイツ語だけ', () => {
    expect(judgeMeaning('maedchen', 'mädchen', 'fr')).not.toBe('exact');
  });
  it('スペイン語: ¿¡ は無視、ñ やアクセント記号が無いのはアクセント違い(正解扱い)', () => {
    expect(judgeMeaning('como estas', '¿Cómo estás?', 'es')).toBe('accent');
    expect(judgeMeaning('¿Cómo estás?', '¿cómo estás?', 'es')).toBe('exact');
    expect(judgeMeaning('Cómo estás', '¿Cómo estás?', 'es')).toBe('exact');
    expect(judgeMeaning('nino', 'niño', 'es')).toBe('accent');
    expect(judgeMeaning('hola', '¡Hola!', 'es')).toBe('exact');
  });
  it('英語: 大文字小文字・アポストロフィ・句読点の違いは正解、打ち間違いは惜しい', () => {
    expect(judgeMeaning("Don't worry.", 'don’t worry', 'en')).toBe('exact');
    expect(judgeMeaning('beautifull', 'beautiful', 'en')).toBe('close');
    expect(judgeMeaning('dog', 'cat', 'en')).toBe('wrong');
  });
  it('イタリア語・ポルトガル語: アクセント違いは正解扱い', () => {
    expect(judgeMeaning('citta', 'città', 'it')).toBe('accent');
    expect(judgeMeaning('coracao', 'coração', 'pt')).toBe('accent');
  });
  it('日本語・中国語・韓国語: 空白と句読点の違いは無視する', () => {
    expect(judgeMeaning('黒い 猫', '黒い猫', 'ja')).toBe('exact');
    expect(judgeMeaning('黒い猫。', '黒い猫', 'ja')).toBe('exact');
    expect(judgeMeaning('ガッコウ', 'がっこう', 'ja')).toBe('wrong');
    expect(judgeMeaning('你好!', '你 好', 'zh')).toBe('exact');
    expect(judgeMeaning('검은고양이', '검은 고양이', 'ko')).toBe('exact');
    expect(judgeMeaning('고양이', '고양이', 'ko')).toBe('exact');
  });
  it('日本語の濁点はアクセント記号として外さない', () => {
    expect(judgeMeaning('かっこう', 'がっこう', 'ja')).toBe('wrong');
  });
  it('表が日本語でない単語帳の読みは、表の言語の規則で判定する', () => {
    expect(judgeReadingFor('nihao', 'nǐ hǎo', 'zh')).toBe('accent');
    expect(judgeReadingFor('Strasse', 'Straße', 'de')).toBe('exact');
  });
});

describe('normalizeAnswer', () => {
  it('ドイツ語だけウムラウトを ae/oe/ue にする', () => {
    expect(normalizeAnswer('Grüße', 'de')).toBe('gruesse');
    expect(normalizeAnswer('Grüße', 'fr')).toBe('grüsse');
  });
  it('日中韓は空白を詰める', () => {
    expect(normalizeAnswer(' 黒い 猫 ', 'ja')).toBe('黒い猫');
    expect(normalizeAnswer(' un chat ', 'fr')).toBe('un chat');
  });
});
