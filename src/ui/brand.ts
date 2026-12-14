import { t } from '../i18n';
import { h } from './dom';

/**
 * ロゴ。狐マーク(炎環)とワードマークを横に並べる。マークは public/favicon.svg を共用する。
 * ワードマークはアプリ名の最後の文字「é」だけを主色にする。読み上げはアプリ名のまま(マークは装飾扱い)。
 */
export function brandLogo(): HTMLElement {
  const name = t('appName');
  const chars = Array.from(name);
  const last = chars.pop() ?? '';
  return h(
    'h1',
    { class: 'brand', 'aria-label': name },
    h('img', { class: 'brand__mark', src: `${import.meta.env.BASE_URL}favicon.svg`, alt: '', width: '36', height: '36' }),
    h('span', { class: 'brand__word', 'aria-hidden': 'true' }, chars.join(''), h('span', { class: 'brand__accent' }, last)),
  );
}
