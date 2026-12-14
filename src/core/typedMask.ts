// 入力式の回答で、入力中に「答えの文字数」と「位置ごとに合っているか」を見せるための表示(マスク)。DOM に依存しない純粋関数のみ。
// 例: 正解 chat、入力 ch → ○○・・。位置ごとの単純な比較で、1文字抜けるとそれ以降は×になる(了承済み)。
import { romajiToHiragana } from './furigana';
import { answerCandidates, editDistance, normalizeAnswer, plainAnswer } from './typedAnswer';

/**
 * マスクの1マス。
 * - ok: その位置の文字が合っている(○)
 * - ng: 違う(×)
 * - empty: まだ入力していない(・)
 * - over: 答えより多く入力した分(×。答えの文字数には含めない)
 * - gap: 答えの語と語のすき間(空白)
 */
export type MaskCell = 'ok' | 'ng' | 'empty' | 'over' | 'gap';

/**
 * 答えの表示用の形(大文字小文字・記号・アクセントを外す)。判定(typedAnswer)と同じ言語ごとの規則を使う。
 * ドイツ語は ä を a と打つ人と ae と打つ人がいるので、両方の形を候補にして入力に近い方で表示する。
 */
function plainForms(s: string, lang: string): string[] {
  const forms = [plainAnswer(s, lang)];
  if (lang === 'de') forms.push(plainAnswer(normalizeAnswer(s, lang), lang));
  return [...new Set(forms)];
}

/** 語ごと・位置ごとに比べる。語の区切りは空白。 */
function wordwiseMask(input: string, answer: string): MaskCell[] {
  const ans = answer.split(' ').filter(Boolean);
  const inp = input === '' ? [] : input.split(' ');
  const out: MaskCell[] = [];
  ans.forEach((word, i) => {
    if (i > 0) out.push('gap');
    const typed = Array.from(inp[i] ?? '');
    const chars = Array.from(word);
    chars.forEach((c, k) => out.push(k < typed.length ? (typed[k] === c ? 'ok' : 'ng') : 'empty'));
    for (let k = chars.length; k < typed.length; k++) out.push('over');
  });
  // 答えより語が多いとき(余分な語)も over で示す
  for (let i = ans.length; i < inp.length; i++) for (const _ of Array.from(inp[i])) out.push('over');
  return out;
}

/** 候補(「/」「;」区切り)から、入力に最も近いものを選ぶ。入力が空なら最初の候補。 */
function nearestCandidate(inputPlain: string, cands: string[]): string | null {
  if (cands.length === 0) return null;
  if (inputPlain === '') return cands[0];
  // 入力途中でも選べるよう、まず「入力と同じ長さまでの部分」との近さで比べ、同じなら全体との近さで比べる
  let best = cands[0];
  let bestKey: [number, number] = [Infinity, Infinity];
  for (const c of cands) {
    const key: [number, number] = [editDistance(inputPlain, Array.from(c).slice(0, Array.from(inputPlain).length).join('')), editDistance(inputPlain, c)];
    if (key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) {
      best = c;
      bestKey = key;
    }
  }
  return best;
}

/**
 * 意味(と、表が日本語でない単語帳の読み)の入力中の表示。大文字小文字・アクセント・記号は合っている扱い。
 * lang は答えの言語。ß=ss、ä=ae(ドイツ語)、空白を使わない言語(日中韓)の空白なども判定と同じ規則でそろえる。
 * 正解が「/」「;」で複数あれば、入力に最も近い候補の文字数で表示する。
 */
export function meaningMask(input: string, answer: string, lang = 'fr'): MaskCell[] {
  const cands = answerCandidates(answer).flatMap((c) => plainForms(c, lang)).filter(Boolean);
  const inp = plainAnswer(input, lang);
  const target = nearestCandidate(inp, cands);
  return target == null ? [] : wordwiseMask(inp, target);
}

// ---- 読み(ローマ字) ----

/** かな1文字のローマ字。先頭がヘボン式(表示の既定)、続けて訓令式などの別の書き方。 */
const KANA_SPELL: Record<string, string[]> = {
  あ: ['a'], い: ['i'], う: ['u'], え: ['e'], お: ['o'],
  か: ['ka'], き: ['ki'], く: ['ku'], け: ['ke'], こ: ['ko'],
  さ: ['sa'], し: ['shi', 'si'], す: ['su'], せ: ['se'], そ: ['so'],
  た: ['ta'], ち: ['chi', 'ti'], つ: ['tsu', 'tu'], て: ['te'], と: ['to'],
  な: ['na'], に: ['ni'], ぬ: ['nu'], ね: ['ne'], の: ['no'],
  は: ['ha'], ひ: ['hi'], ふ: ['fu', 'hu'], へ: ['he'], ほ: ['ho'],
  ま: ['ma'], み: ['mi'], む: ['mu'], め: ['me'], も: ['mo'],
  や: ['ya'], ゆ: ['yu'], よ: ['yo'],
  ら: ['ra'], り: ['ri'], る: ['ru'], れ: ['re'], ろ: ['ro'],
  わ: ['wa'], ゐ: ['i'], ゑ: ['e'], を: ['o', 'wo'],
  が: ['ga'], ぎ: ['gi'], ぐ: ['gu'], げ: ['ge'], ご: ['go'],
  ざ: ['za'], じ: ['ji', 'zi'], ず: ['zu'], ぜ: ['ze'], ぞ: ['zo'],
  だ: ['da'], ぢ: ['ji', 'di', 'zi'], づ: ['zu', 'du', 'dzu'], で: ['de'], ど: ['do'],
  ば: ['ba'], び: ['bi'], ぶ: ['bu'], べ: ['be'], ぼ: ['bo'],
  ぱ: ['pa'], ぴ: ['pi'], ぷ: ['pu'], ぺ: ['pe'], ぽ: ['po'],
  ゔ: ['vu'],
  ぁ: ['a'], ぃ: ['i'], ぅ: ['u'], ぇ: ['e'], ぉ: ['o'],
  ゃ: ['ya'], ゅ: ['yu'], ょ: ['yo'], ゎ: ['wa'],
};

/** 拗音(きゃ・しゃ など): 「i」で終わる書き方の i を、ゃゅょ の母音に置きかえる */
function yoon(base: string[], small: string): string[] {
  const v = small === 'ゃ' ? 'a' : small === 'ゅ' ? 'u' : 'o';
  const out: string[] = [];
  for (const s of base) {
    if (!s.endsWith('i') || s.length < 2) continue;
    const head = s.slice(0, -1);
    // shi→sha、chi→cha、ji→ja(ヘボン式)。それ以外は ki→kya、si→sya
    out.push(head === 'sh' || head === 'ch' || head === 'j' ? head + v : head + 'y' + v);
  }
  return [...new Set(out)];
}

function toHira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** ひらがなを、書き方の候補つきの単位(音)に分ける。 */
function kanaUnits(hira: string): string[][] {
  const chars = Array.from(hira);
  const units: string[][] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    if (c === 'ー') {
      const prev = units[units.length - 1]?.[0];
      const m = prev?.match(/[aiueo]$/);
      if (m) units.push([m[0]]);
      continue;
    }
    if (c === 'っ' || c === 'ん') {
      units.push([c]); // あとで次の音を見て決める
      continue;
    }
    const base = KANA_SPELL[c];
    if (!base) {
      if (/[a-z]/.test(c)) units.push([c]);
      else if (/[\p{L}\p{N}]/u.test(c)) units.push([c]); // 漢字など: 合わせようがないが、文字数には入れる
      continue;
    }
    if (next && 'ゃゅょ'.includes(next)) {
      const y = yoon(base, next);
      if (y.length > 0) {
        units.push(y);
        i++;
        continue;
      }
    }
    if (next && 'ぁぃぅぇぉ'.includes(next) && base[0].length > 1) {
      const v = KANA_SPELL[next][0];
      units.push([...new Set(base.map((s) => s.slice(0, -1) + v))]);
      i++;
      continue;
    }
    units.push([...base]);
  }
  // 促音と ん を、次の音に合わせて決める
  for (let i = units.length - 1; i >= 0; i--) {
    const u = units[i];
    const next = units[i + 1];
    if (u.length === 1 && u[0] === 'っ') {
      if (!next || /^[aiueo]/.test(next[0])) {
        units[i] = [''];
      } else {
        // 次の音の最初の子音を重ねる(kk, ss)。ch は tch(ヘボン式)
        units.splice(i, 2, [...new Set(next.map((s) => (s.startsWith('ch') ? 't' + s : s[0] + s)))]);
      }
    } else if (u.length === 1 && u[0] === 'ん') {
      const head = next?.[0]?.[0];
      if (head && /[aiueoy]/.test(head)) units[i] = ['n', "n'"];
      else if (head && /[bpm]/.test(head)) units[i] = ['n', 'm'];
      else units[i] = ['n', 'nn'];
    }
  }
  return units;
}

/** 読みの答え(ローマ字またはかな)を、語ごとの単位の並びにする。語の区切りは空白。 */
function readingWords(answer: string): string[][][] {
  return answer
    .normalize('NFKC')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const hasKana = /[ぁ-ゖァ-ヶー]/.test(w);
      const hira = hasKana ? toHira(w) : romajiToHiragana(w);
      if (hira) return kanaUnits(hira);
      // ローマ字として読めないときは、1文字ずつそのまま比べる
      return Array.from(w.replace(/[^\p{L}\p{N}]/gu, '')).map((c) => [c]);
    })
    .filter((u) => u.length > 0);
}

const INPUT_MACRONS: Record<string, string> = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ee', 'ō': 'ou', 'â': 'aa', 'î': 'ii', 'û': 'uu', 'ê': 'ee', 'ô': 'ou' };

/** 読みの入力を比較用にする(小文字、長音記号を母音2つに、英字とアポストロフィ以外を除く。空白も詰める) */
function readingInputChars(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[āīūēōâîûêô]/g, (c) => INPUT_MACRONS[c])
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z']/g, '');
}

function matchCount(spelling: string, input: string, pos: number): number {
  let n = 0;
  for (let k = 0; k < spelling.length && pos + k < input.length; k++) if (spelling[k] === input[pos + k]) n++;
  return n;
}

/**
 * 各単位でどの書き方(shi / si など)を使うかを、入力と合う文字が最も多くなるように決める(同じならヘボン式)。
 * 入力していない部分はヘボン式で数える。
 */
function chooseSpellings(units: string[][], input: string): string[] {
  const memo = new Map<string, { score: number; pick: number }>();
  const best = (i: number, pos: number): number => {
    if (i >= units.length || pos >= input.length) return 0;
    const key = `${i}:${pos}`;
    const hit = memo.get(key);
    if (hit) return hit.score;
    let score = -1;
    let pick = 0;
    units[i].forEach((s, j) => {
      const v = matchCount(s, input, pos) + best(i + 1, pos + s.length);
      if (v > score) {
        score = v;
        pick = j;
      }
    });
    memo.set(key, { score, pick });
    return score;
  };
  const out: string[] = [];
  let pos = 0;
  for (let i = 0; i < units.length; i++) {
    let s = units[i][0];
    if (pos < input.length) {
      best(i, pos);
      s = units[i][memo.get(`${i}:${pos}`)!.pick];
    }
    out.push(s);
    pos += s.length;
  }
  return out;
}

/**
 * 読み(ローマ字)の入力中の表示。答えはローマ字でもかなでもよい。
 * ヘボン式・訓令式などの書き方の違い(shi/si、tsu/tu、ん の n/nn など)は、入力に合う方の文字数で数える。
 * 入力の空白は無視し、答えの語の区切りにすき間を出す。
 */
export function readingMask(input: string, answer: string): MaskCell[] {
  const inp = readingInputChars(input);
  let bestCells: MaskCell[] = [];
  let bestOk = -1;
  for (const cand of answerCandidates(answer)) {
    const words = readingWords(cand);
    if (words.length === 0) continue;
    const flat = words.flat();
    const spellings = chooseSpellings(flat, inp);
    const cells: MaskCell[] = [];
    let pos = 0;
    let u = 0;
    words.forEach((w, wi) => {
      if (wi > 0) cells.push('gap');
      for (let k = 0; k < w.length; k++, u++) {
        for (const ch of spellings[u]) {
          cells.push(pos < inp.length ? (inp[pos] === ch ? 'ok' : 'ng') : 'empty');
          pos++;
        }
      }
    });
    for (; pos < inp.length; pos++) cells.push('over');
    const ok = cells.filter((c) => c === 'ok').length;
    if (ok > bestOk) {
      bestOk = ok;
      bestCells = cells;
    }
  }
  return bestCells;
}

/** マスクを文字にする(○ × ・、すき間は空白)。テストと画面の読み上げ用。 */
export function maskToText(cells: readonly MaskCell[]): string {
  return cells.map((c) => (c === 'ok' ? '○' : c === 'ng' || c === 'over' ? '×' : c === 'empty' ? '・' : ' ')).join('');
}

/**
 * 読みの入力欄に入れてよい文字(ローマ字)だけを残す。
 * 全角英字は半角に。かな・漢字などは取り除き、取り除いたかどうかを返す(画面で「ローマ字で入力してください」と出す)。
 */
export function sanitizeRomaji(raw: string): { value: string; removed: boolean } {
  const half = raw.normalize('NFC').replace(/[Ａ-Ｚａ-ｚ０-９＇　－]/g, (c) => c.normalize('NFKC'));
  const value = half.replace(/[^A-Za-z0-9 '’\-āīūēōâîûêôĀĪŪĒŌÂÎÛÊÔ]/g, '');
  return { value, removed: value !== half };
}
