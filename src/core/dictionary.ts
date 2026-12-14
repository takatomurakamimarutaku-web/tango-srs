// 「辞書で調べる」のリンク先を作る(v0.36)。アプリ自体は通信せず、利用者がタップしたときにブラウザで開くだけ。
// どの辞書を出すかは調べる語の言語で決める:
//   - 言語ごとの辞書: 日本語 → Weblio 辞書、フランス語 → Larousse(仏仏)。ほかの言語には無い
//   - Wiktionary: 全言語。説明の言語は画面の言語(ja / fr / en の版)
//   - Google 翻訳: 全言語。調べる語の言語 → 単語帳のもう一方の言語
// DOM に依存しない純粋関数。

export type DictionaryId = 'weblio' | 'larousse' | 'wiktionary' | 'googleTranslate';

export type DictionaryLink = { id: DictionaryId; url: string };

/** 言語ごとの辞書(Wiktionary・Google 翻訳の前に出す)。 */
const LANG_DICT: Record<string, { id: DictionaryId; url: (enc: string) => string }> = {
  ja: { id: 'weblio', url: (q) => `https://www.weblio.jp/content/${q}` },
  fr: { id: 'larousse', url: (q) => `https://www.larousse.fr/dictionnaires/francais/${q}` },
};

/** Google 翻訳の言語コード。中国語は 'zh' だと受け付けないことがあるため簡体字にする。 */
const googleLang = (code: string) => (code === 'zh' ? 'zh-CN' : code);

/** Wiktionary の版(画面の言語)。版が無い言語は英語版。 */
const WIKTIONARY_EDITIONS = ['ja', 'fr', 'en'];

/** リンクに使う語に整える。前後の空白を除き、連続する空白を1つにする。空なら null。 */
export function dictionaryQuery(text: string | null | undefined): string | null {
  const q = (text ?? '').replace(/\s+/g, ' ').trim();
  return q === '' ? null : q;
}

/**
 * 1つの語のリンクを並べる。
 * @param text 調べる語(見出し語・注目語・意味など)
 * @param lang 調べる語の言語(単語帳の front / back)
 * @param otherLang 単語帳のもう一方の言語(翻訳先)
 * @param uiLang 画面の言語(Wiktionary の版)
 */
export function dictionaryLinks(text: string | null | undefined, lang: string, otherLang: string, uiLang: string): DictionaryLink[] {
  const q = dictionaryQuery(text);
  if (q == null) return [];
  const enc = encodeURIComponent(q);
  const links: DictionaryLink[] = [];
  const own = LANG_DICT[lang];
  if (own) links.push({ id: own.id, url: own.url(enc) });
  const edition = WIKTIONARY_EDITIONS.includes(uiLang) ? uiLang : 'en';
  links.push({ id: 'wiktionary', url: `https://${edition}.wiktionary.org/wiki/Special:Search?search=${enc}` });
  const tl = otherLang && otherLang !== lang ? otherLang : uiLang;
  links.push({ id: 'googleTranslate', url: `https://translate.google.com/?sl=${encodeURIComponent(googleLang(lang))}&tl=${encodeURIComponent(googleLang(tl))}&text=${enc}&op=translate` });
  return links;
}

/** 表(front)の語として調べる語。注目語があればそれ、無ければ見出し語。 */
export function frontQuery(w: { word: string; focus: string | null }): string | null {
  return dictionaryQuery(w.focus) ?? dictionaryQuery(w.word);
}
