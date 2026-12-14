// 入力式の回答の判定。DOM に依存しない純粋関数のみ。
// 読み(ローマ字)と意味(単語帳の裏の言語)を、入力された答えと正解で比べる。
// 読みの入力欄はローマ字だけを受け付ける(画面側で sanitizeRomaji)。正解の読みはローマ字でもかなでもよい。

/**
 * 判定の結果。
 * - exact: 表記ゆれ(大文字小文字・空白・記号)を除いて一致
 * - accent: アクセント記号だけが違う(正解扱い)
 * - close: 1〜2文字の打ち間違い(惜しい。既定は不正解、手で正解に変えられる)
 * - wrong: 不正解(空欄を含む)
 */
export type TypedVerdict = 'exact' | 'accent' | 'close' | 'wrong';

/** 判定の結果を ○/× の初期値にする。exact・accent は ○、close・wrong は ×。 */
export function verdictToOk(v: TypedVerdict): boolean {
  return v === 'exact' || v === 'accent';
}

const COMBINING = /[\u0300-\u036f]/g;

/** 語の間に空白を入れない(入れても入れなくても同じに扱う)言語。 */
const NO_SPACE_LANGS = new Set(['ja', 'zh', 'ko']);

/** ドイツ語のウムラウトの代わりの書き方(ä = ae)。 */
const UMLAUT_SPELL: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue' };

/** 言語に共通の比較用の形。NFKC、小文字、合字(œ・æ・ß)、アポストロフィ、句読点(¿¡«» など)、空白をそろえる。アクセントは残す。 */
function baseNormalize(s: string, lang: string): string {
  let r = s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/[’‘`´]/g, "'")
    .replace(/[-‐‑–—]/g, ' ')
    // 文字・数字・アポストロフィ・空白以外(. , ! ? ¿ ¡ « » 、。 など)を空白にする
    .replace(/[^\p{L}\p{N}\p{M}' ]/gu, ' ')
    .replace(/\s*'\s*/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (NO_SPACE_LANGS.has(lang)) r = r.replace(/ /g, '');
  return r;
}

/**
 * 単語帳の言語に合わせた比較用の形(完全に一致とみなす形)。アクセントは残す。
 * - 共通: 大文字小文字・句読点・空白の違い、œ=oe、æ=ae、ß=ss
 * - de: ä=ae、ö=oe、ü=ue(ウムラウトの代わりの書き方)
 * - ja / zh / ko: 空白を無視
 */
export function normalizeAnswer(s: string, lang: string): string {
  const r = baseNormalize(s, lang);
  return lang === 'de' ? r.replace(/[äöü]/g, (c) => UMLAUT_SPELL[c]) : r;
}

/** フランス語の比較用(normalizeAnswer(s, 'fr') と同じ)。 */
export function normalizeFrench(s: string): string {
  return normalizeAnswer(s, 'fr');
}

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(COMBINING, '').normalize('NFC');
}

/** アクセント記号もすべて外した形(打ち間違いの距離と、入力中の表示に使う)。 */
export function plainAnswer(s: string, lang: string): string {
  return stripAccents(baseNormalize(s, lang));
}

/** 編集距離(挿入・削除・置換・隣同士の入れ替えを1回と数える)。上限 max を超えたら max+1 を返す。 */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = b.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

/** 惜しいとみなす打ち間違いの数。短い語ほど厳しくする(4文字以下は0、5〜11文字は1、12文字以上は2)。 */
export function typoAllowance(length: number): number {
  if (length <= 4) return 0;
  if (length < 12) return 1;
  return 2;
}

/** 正解の候補。「/」「;」で区切られていればどれか1つで正解とする。 */
export function answerCandidates(answer: string): string[] {
  return answer
    .split(/[\/;／；]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 比較のしかた。exact が同じなら正解、accentAware ならアクセント記号を外して同じでアクセント違い(正解扱い)、plain の距離が近ければ惜しい。 */
interface Comparer {
  exact(s: string): string;
  accentAware: boolean;
  plain(s: string): string;
}

function judgeWith(input: string, answer: string, cmp: Comparer): TypedVerdict {
  const a = cmp.exact(input);
  if (a === '') return 'wrong';
  let best: TypedVerdict = 'wrong';
  for (const cand of answerCandidates(answer)) {
    const b = cmp.exact(cand);
    if (b === '') continue;
    if (a === b) return 'exact';
    const a2 = cmp.plain(input);
    const b2 = cmp.plain(cand);
    // アクセント記号だけの違いは、どの言語でも正解扱い(2026-12-14 決定)
    if (cmp.accentAware && a2 === b2) {
      best = 'accent';
      continue;
    }
    const allow = typoAllowance(b2.length);
    if (best === 'wrong' && allow > 0 && editDistance(a2, b2, allow) <= allow) best = 'close';
  }
  return best;
}

function answerComparer(lang: string): Comparer {
  return { exact: (s) => normalizeAnswer(s, lang), accentAware: true, plain: (s) => plainAnswer(s, lang) };
}

/**
 * 意味の判定。lang は答えの言語(単語帳の裏の言語)。既定はフランス語。
 * 大文字小文字・句読点・空白の違いは正解、アクセント記号だけの違いは accent(正解扱い)、1〜2文字の違いは close。
 */
export function judgeMeaning(input: string, answer: string, lang = 'fr'): TypedVerdict {
  return judgeWith(input, answer, answerComparer(lang));
}

// ---- 読み(ローマ字) ----

const KANA: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'si', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'ti', つ: 'tu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'hu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: "n'",
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'zi', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'zi', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa',
};

/** ひらがな・カタカナをローマ字(訓令式寄りの内部形)にする。かな以外はそのまま。 */
export function kanaToRomaji(s: string): string {
  const hira = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  let out = '';
  let sokuon = false;
  for (let i = 0; i < hira.length; i++) {
    const c = hira[i];
    if (c === 'っ') {
      sokuon = true;
      continue;
    }
    if (c === 'ー') {
      const m = out.match(/[aiueo]$/);
      if (m) out += m[0];
      continue;
    }
    let r = KANA[c];
    if (r == null) {
      out += c;
      sokuon = false;
      continue;
    }
    const next = hira[i + 1];
    if (next && 'ゃゅょ'.includes(next) && r.endsWith('i') && r.length > 1) {
      r = r.slice(0, -1) + KANA[next];
      i++;
    } else if (next && 'ぁぃぅぇぉ'.includes(next) && r.length > 1) {
      r = r.slice(0, -1) + KANA[next];
      i++;
    }
    if (sokuon && /^[a-z]/.test(r) && !/^[aiueo]/.test(r)) r = r[0] + r;
    sokuon = false;
    out += r;
  }
  return out;
}

/** 読みの比較用。(正解の)かなはローマ字に、ヘボン式・訓令式の違い、長音記号、空白・記号の違いを無視する。 */
export function normalizeReading(s: string): string {
  let r = kanaToRomaji(s.normalize('NFKC').toLowerCase());
  r = r
    .replace(/[āâ]/g, 'aa')
    .replace(/[īî]/g, 'ii')
    .replace(/[ūû]/g, 'uu')
    .replace(/[ēê]/g, 'ee')
    .replace(/[ōô]/g, 'ou')
    // ヘボン式 → 訓令式
    .replace(/sh(?=[aueo])/g, 'sy')
    .replace(/shi/g, 'si')
    .replace(/ch(?=[aueo])/g, 'ty')
    .replace(/chi/g, 'ti')
    .replace(/tsu/g, 'tu')
    .replace(/dzu/g, 'zu')
    .replace(/du/g, 'zu')
    .replace(/fu/g, 'hu')
    .replace(/wo/g, 'o')
    .replace(/j(?=[aueo])/g, 'zy')
    .replace(/ji/g, 'zi')
    .replace(/di/g, 'zi')
    // ん: n' / nn / m(b・p・m の前) を n にそろえる
    .replace(/m(?=[bpm])/g, 'n')
    .replace(/nn(?![aiueoy])/g, 'n')
    .replace(/n'/g, 'n')
    .replace(/[^a-z]/g, '');
  return r;
}

/** 読みの判定。読みにはアクセントが無いので accent は出さない。 */
export function judgeReading(input: string, answer: string): TypedVerdict {
  return judgeWith(input, answer, { exact: normalizeReading, accentAware: false, plain: normalizeReading });
}

/** 読みを「ローマ字」として判定するか。表(見出し語)が日本語の単語帳だけ。 */
export function isRomajiReading(frontLang: string): boolean {
  return frontLang === 'ja';
}

/**
 * 単語帳の表の言語に合わせた読みの判定。
 * 日本語ならローマ字として(ヘボン式・訓令式の違いを無視)、それ以外(中国語のピンインなど)は表の言語の規則で、意味と同じように比べる。
 */
export function judgeReadingFor(input: string, answer: string, frontLang: string): TypedVerdict {
  return isRomajiReading(frontLang) ? judgeReading(input, answer) : judgeMeaning(input, answer, frontLang);
}
