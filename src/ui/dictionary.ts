// 「辞書で調べる」の折りたたみ(学習の答え表示・編集画面)。開くと語ごとに辞書のリンクを並べる。
// アプリは通信しない。リンクは新しいタブで開き、参照元(このアプリの URL)は送らない(rel=noreferrer)。
import { dictionaryLinks, dictionaryQuery } from '../core/dictionary';
import { getLang, t } from '../i18n';
import type { MessageKey } from '../i18n/ja';
import { h } from './dom';

/** 調べる語1つ。lang はその語の言語、otherLang は翻訳先(単語帳のもう一方の言語)。 */
export type DictTerm = { text: string | null | undefined; lang: string; otherLang: string };

function termBlock(term: DictTerm, testId: string): HTMLElement | null {
  const links = dictionaryLinks(term.text, term.lang, term.otherLang, getLang());
  if (links.length === 0) return null;
  return h(
    'div',
    { class: 'dict__term', 'data-testid': testId },
    h('div', { class: 'dict__word', lang: term.lang }, dictionaryQuery(term.text)),
    h(
      'div',
      { class: 'dict__links' },
      links.map((l) =>
        h('a', { class: 'chip dict__link', href: l.url, target: '_blank', rel: 'noopener noreferrer', 'data-testid': `dict-${l.id}` }, t(`dict_${l.id}` as MessageKey)),
      ),
    ),
  );
}

/**
 * 辞書のリンクの折りたたみ。terms は開いたとき(と refresh を呼んだとき)に読むので、入力中の値も渡せる。
 * 閉じた状態で作る(学習カードの高さを増やさないため)。
 */
export function dictionaryPanel(terms: () => DictTerm[], testId = 'dict'): { el: HTMLDetailsElement; refresh: () => void } {
  const body = h('div', { class: 'dict__body' });
  const el = h('details', { class: 'dict', 'data-testid': testId }, h('summary', { class: 'dict__summary' }, t('dictLookup')), body);
  const refresh = () => {
    if (!el.open) return;
    const blocks = terms().map((term, i) => termBlock(term, `${testId}-term-${i}`)).filter((b): b is HTMLElement => b != null);
    body.replaceChildren(...(blocks.length ? blocks : [h('p', { class: 'muted small' }, t('dictEmpty'))]), h('p', { class: 'muted small dict__note' }, t('dictNote')));
  };
  el.addEventListener('toggle', refresh);
  return { el, refresh };
}
