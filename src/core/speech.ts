// 読み上げ(Web Speech API)のための純粋関数。DOMに依存しない。
import type { Word } from './types';

/** 読み上げの言語タグ(例: 'ja-JP'、'fr-FR')。単語帳の言語から speechTagOf で作る。 */
export type SpeechLang = string;

/** カードの表(見出し語)か裏(意味)か。 */
export type CardSide = 'front' | 'back';

/** 声の候補(SpeechSynthesisVoice のうち使う項目だけ)。 */
export type VoiceLike = { lang: string; name: string; localService: boolean; default: boolean };

/**
 * 読み上げる文字列を作る。表は見出し語(読みはローマ字のことがあるので使わない)、裏は意味。
 * 空白をまとめ、前後の空白を除く。読み上げるものが無ければ null。
 */
export function speechText(word: Pick<Word, 'word' | 'meaning'>, side: CardSide): string | null {
  const raw = side === 'front' ? word.word : word.meaning;
  const s = (raw ?? '').replace(/\s+/g, ' ').trim();
  return s ? s : null;
}

/** "fr_FR" や "fr-fr" を "fr-FR" の形にそろえる。 */
function normLang(lang: string): string {
  const [l, r] = lang.replace('_', '-').split('-');
  return r ? `${l.toLowerCase()}-${r.toUpperCase()}` : l.toLowerCase();
}

/**
 * 言語に合う声を選ぶ。完全一致(fr-FR)を優先し、無ければ同じ言語(fr-CA など)。
 * 同じ条件なら端末内の声(localService)→既定の声→元の順。見つからなければ null(lang 指定だけで読む)。
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: SpeechLang): V | null {
  const base = lang.split('-')[0];
  const score = (v: V): number => {
    const n = normLang(v.lang);
    if (n === lang) return 2;
    if (n.split('-')[0] === base) return 1;
    return 0;
  };
  let best: V | null = null;
  let bestKey = -1;
  voices.forEach((v, i) => {
    const s = score(v);
    if (s === 0) return;
    const key = s * 100000 + (v.localService ? 20000 : 0) + (v.default ? 10000 : 0) - i;
    if (key > bestKey) {
      bestKey = key;
      best = v;
    }
  });
  return best;
}
