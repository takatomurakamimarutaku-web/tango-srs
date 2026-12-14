// 長い説明を「くわしく」の中にたたむ(タップで開く)。設定のリマインドとデータで使う(docs/01 §10)。
// 消える・置き換わるなどの注意書きはたたまず、いつも見える場所に置くこと。
import { t } from '../i18n';
import { h } from './dom';

export function moreHelp(text: string): HTMLElement {
  return h('details', { class: 'more' }, h('summary', { class: 'more__summary' }, t('moreDetails')), h('p', { class: 'field__help muted' }, text));
}
