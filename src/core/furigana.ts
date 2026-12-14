// ふりがな: 読み(ローマ字)をひらがなにし、見出し語の漢字の上に付ける位置を決める。DOMに依存しない。
import { splitFocus } from './srs';
import type { FuriganaMode, Word } from './types';

/** 表示用の区切り。rt があればその文字列の上にふりがなを付ける。 */
export type RubySegment = { text: string; rt?: string };

const VOWELS: Record<string, string> = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' };

// 子音 + 母音(a i u e o の順)。ヘボン式・訓令式の両方を受け付ける
const ROWS: Record<string, string[]> = {
  k: ['か', 'き', 'く', 'け', 'こ'],
  g: ['が', 'ぎ', 'ぐ', 'げ', 'ご'],
  s: ['さ', 'し', 'す', 'せ', 'そ'],
  z: ['ざ', 'じ', 'ず', 'ぜ', 'ぞ'],
  t: ['た', 'ち', 'つ', 'て', 'と'],
  d: ['だ', 'ぢ', 'づ', 'で', 'ど'],
  n: ['な', 'に', 'ぬ', 'ね', 'の'],
  h: ['は', 'ひ', 'ふ', 'へ', 'ほ'],
  b: ['ば', 'び', 'ぶ', 'べ', 'ぼ'],
  p: ['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ'],
  m: ['ま', 'み', 'む', 'め', 'も'],
  y: ['や', '', 'ゆ', 'いぇ', 'よ'],
  r: ['ら', 'り', 'る', 'れ', 'ろ'],
  l: ['ら', 'り', 'る', 'れ', 'ろ'],
  w: ['わ', 'うぃ', 'う', 'うぇ', 'を'],
  f: ['ふぁ', 'ふぃ', 'ふ', 'ふぇ', 'ふぉ'],
  v: ['ゔぁ', 'ゔぃ', 'ゔ', 'ゔぇ', 'ゔぉ'],
  j: ['じゃ', 'じ', 'じゅ', 'じぇ', 'じょ'],
  sh: ['しゃ', 'し', 'しゅ', 'しぇ', 'しょ'],
  dz: ['', '', 'づ', '', ''],
  ch: ['ちゃ', 'ち', 'ちゅ', 'ちぇ', 'ちょ'],
  ts: ['つぁ', 'つぃ', 'つ', 'つぇ', 'つぉ'],
  ky: ['きゃ', 'きぃ', 'きゅ', 'きぇ', 'きょ'],
  gy: ['ぎゃ', 'ぎぃ', 'ぎゅ', 'ぎぇ', 'ぎょ'],
  sy: ['しゃ', 'しぃ', 'しゅ', 'しぇ', 'しょ'],
  zy: ['じゃ', 'じぃ', 'じゅ', 'じぇ', 'じょ'],
  jy: ['じゃ', 'じぃ', 'じゅ', 'じぇ', 'じょ'],
  ty: ['ちゃ', 'ちぃ', 'ちゅ', 'ちぇ', 'ちょ'],
  cy: ['ちゃ', 'ちぃ', 'ちゅ', 'ちぇ', 'ちょ'],
  dy: ['ぢゃ', 'ぢぃ', 'ぢゅ', 'ぢぇ', 'ぢょ'],
  ny: ['にゃ', 'にぃ', 'にゅ', 'にぇ', 'にょ'],
  hy: ['ひゃ', 'ひぃ', 'ひゅ', 'ひぇ', 'ひょ'],
  by: ['びゃ', 'びぃ', 'びゅ', 'びぇ', 'びょ'],
  py: ['ぴゃ', 'ぴぃ', 'ぴゅ', 'ぴぇ', 'ぴょ'],
  my: ['みゃ', 'みぃ', 'みゅ', 'みぇ', 'みょ'],
  ry: ['りゃ', 'りぃ', 'りゅ', 'りぇ', 'りょ'],
};

const MACRONS: Record<string, string> = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ee', 'ō': 'ou', 'â': 'aa', 'î': 'ii', 'û': 'uu', 'ê': 'ee', 'ô': 'ou' };

/**
 * ローマ字の読みをひらがなにする(例: wakawakashii → わかわかしい、ki ga mijikai → きがみじかい)。
 * 空白は詰める。変換できない文字があれば null。
 */
export function romajiToHiragana(romaji: string): string | null {
  const s = romaji
    .normalize('NFC')
    .toLowerCase()
    .replace(/[āīūēōâîûêô]/g, (c) => MACRONS[c])
    .replace(/[\s・]+/g, '');
  if (s === '') return null;
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c in VOWELS) {
      out += VOWELS[c];
      i++;
      continue;
    }
    if (c === '-' || c === 'ー') {
      out += 'ー';
      i++;
      continue;
    }
    if (c === "'") {
      i++;
      continue;
    }
    // 促音: 同じ子音が続く(kk, tt, ss…)、または tch
    if (c !== 'n' && /[a-z]/.test(c) && (s[i + 1] === c || (c === 't' && s[i + 1] === 'c' && s[i + 2] === 'h'))) {
      out += 'っ';
      i++;
      continue;
    }
    // ん: n の後が母音でも y でもない(nn は ん+n…、末尾の n も ん)
    if (c === 'n') {
      const n1 = s[i + 1];
      if (n1 === undefined || (!(n1 in VOWELS) && n1 !== 'y')) {
        out += 'ん';
        i += n1 === "'" ? 2 : 1;
        continue;
      }
    }
    // 子音2文字+母音(shi, kyo など)→ 子音1文字+母音(ka など)の順に試す
    let matched = false;
    for (const len of [3, 2]) {
      const head = s.slice(i, i + len);
      if (head.length < len) continue;
      const v = head[len - 1];
      const consonant = head.slice(0, -1);
      if (!(v in VOWELS) || !(consonant in ROWS)) continue;
      const kana = ROWS[consonant]['aiueo'.indexOf(v)];
      if (!kana) continue;
      out += kana;
      i += len;
      matched = true;
      break;
    }
    if (!matched) return null;
  }
  return out;
}

/** 漢字(々・〆・ヶ を含む)か。 */
function isKanji(ch: string): boolean {
  return /[㐀-䶿一-鿿豈-﫿々〆ヶ]/u.test(ch);
}

/** カタカナをひらがなにする(照合用)。 */
function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 語(漢字とかなが混ざる)と、その読み(ひらがな)から、漢字の部分にだけふりがなを付けた区切りを作る。
 * 例: 若々しい + わかわかしい → [若々(わかわか)][しい]。
 * 送りがなで位置が決まらないときは、語全体に読みを付ける。漢字が無ければ null。
 */
export function alignRuby(text: string, kana: string): RubySegment[] | null {
  const chars = Array.from(text);
  if (!chars.some(isKanji)) return null;
  // 漢字の並びと、それ以外の並びに分ける
  const runs: { text: string; kanji: boolean }[] = [];
  for (const ch of chars) {
    const k = isKanji(ch);
    const last = runs[runs.length - 1];
    if (last && last.kanji === k) last.text += ch;
    else runs.push({ text: ch, kanji: k });
  }
  const reading = toHiragana(kana);
  const match = (rs: typeof runs) => {
    const pattern = rs.map((r) => (r.kanji ? '(.+?)' : `(${escapeRegExp(toHiragana(r.text))})`)).join('');
    const m = new RegExp(`^${pattern}$`, 'u').exec(reading);
    return m ? rs.map((r, i): RubySegment => (r.kanji ? { text: r.text, rt: m[i + 1] } : { text: r.text })) : null;
  };
  const full = match(runs);
  if (full) return full;
  // 読みが末尾のかなを含まない(例: 後悔する + こうかい)ときは、末尾のかなを読みの外に出す
  const last = runs[runs.length - 1];
  if (runs.length > 1 && !last.kanji) {
    const head = match(runs.slice(0, -1));
    if (head) return [...head, { text: last.text }];
  }
  return [{ text, rt: kana }];
}

/** ふりがなを付ける対象: 読みは注目語(focus)の読み。focus が無ければ見出し語全体の読みとみなす。 */
function furiganaTarget(w: Pick<Word, 'word' | 'focus'>): string {
  return w.focus && w.focus.trim() !== '' ? w.focus : w.word;
}

/** 単語の注目語(無ければ見出し語)のふりがなの区切り。読みが無い・変換できない・漢字が無いときは null。 */
export function focusRuby(w: Pick<Word, 'word' | 'focus' | 'reading'>): RubySegment[] | null {
  if (!w.reading) return null;
  const kana = romajiToHiragana(w.reading);
  if (!kana) return null;
  return alignRuby(furiganaTarget(w), kana);
}

/**
 * 見出し語を表示用に区切る。focus の部分は mark=true。ふりがなを付けるときは focus の漢字に rt を付ける。
 * focus が見出し語に含まれないときは null(画面側で見出し語と注目語を分けて出す)。
 */
export function headwordSegments(
  w: Pick<Word, 'word' | 'focus' | 'reading'>,
  withFurigana: boolean,
): { before: string; focus: RubySegment[]; after: string } | null {
  const parts = splitFocus(w.word, w.focus);
  const ruby = withFurigana ? focusRuby(w) : null;
  if (!parts) {
    // focus が無い単語は、読みが見出し語全体のものとして扱う
    if (w.focus) return null;
    return { before: '', focus: ruby ?? [{ text: w.word }], after: '' };
  }
  return { before: parts.before, focus: ruby ?? [{ text: parts.focus }], after: parts.after };
}

/** 学習カードでふりがなを出すか。'answer' は答えを見た後だけ(読みの答えが先に見えないように)。 */
export function showFuriganaOnCard(mode: FuriganaMode, revealed: boolean): boolean {
  if (mode === 'always') return true;
  if (mode === 'answer') return revealed;
  return false;
}
