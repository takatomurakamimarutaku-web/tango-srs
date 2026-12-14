// ふりがな(<ruby>)付きの見出し語を組み立てる。区切りの計算は core/furigana.ts。
import { focusRuby, headwordSegments, type RubySegment } from '../core/furigana';
import type { Word } from '../core/types';
import { h } from './dom';

/** 区切りを <ruby>漢字<rt>かな</rt></ruby> と文字列の並びにする。 */
export function rubyNodes(segs: RubySegment[]): (HTMLElement | string)[] {
  return segs.map((s) => (s.rt ? h('ruby', null, s.text, h('rp', null, '('), h('rt', null, s.rt), h('rp', null, ')')) : s.text));
}

/**
 * 見出し語の中身(focus は <mark>、ふりがな付き)。
 * focus が見出し語に含まれないときは、見出し語の下に注目語を別に出す。
 */
export function headwordContent(w: Pick<Word, 'word' | 'focus' | 'reading'>, withFurigana: boolean, altClass: string): (Node | string | null)[] {
  const segs = headwordSegments(w, withFurigana);
  if (!segs) {
    const ruby = withFurigana ? focusRuby(w) : null;
    return [w.word, h('div', { class: altClass }, h('mark', null, ...rubyNodes(ruby ?? [{ text: w.focus ?? '' }])))];
  }
  const focus = rubyNodes(segs.focus);
  return [segs.before, w.focus ? h('mark', null, ...focus) : h('span', null, ...focus), segs.after];
}

/** 一覧用: 見出し語にふりがなだけを付ける(focus の強調はしない)。付けられないときは見出し語そのまま。 */
export function plainHeadwordWithRuby(w: Pick<Word, 'word' | 'focus' | 'reading'>): (Node | string)[] {
  const segs = headwordSegments(w, true);
  if (!segs) return [w.word];
  return [segs.before, ...rubyNodes(segs.focus), segs.after];
}
