import { t } from '../i18n';
import { h } from './dom';

/** ロゴ(ワードマーク)。アプリ名の最後の文字「é」だけを主色にする。読み上げはアプリ名のまま。 */
export function brandLogo(): HTMLElement {
  const name = t('appName');
  const chars = Array.from(name);
  const last = chars.pop() ?? '';
  return h('h1', { class: 'brand', 'aria-label': name }, chars.join(''), h('span', { class: 'brand__accent' }, last));
}
