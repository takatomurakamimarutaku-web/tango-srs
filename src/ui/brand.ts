import { t } from '../i18n';
import { h } from './dom';
import mark from '../assets/logo-mark.png';

/**
 * ロゴ。狐マーク(炎環)とワードマークを横に並べる。マークは src/assets/logo-mark.png(アイコンと同じ絵)。
 * ワードマークはアプリ名の最後の文字「é」だけを主色にする。読み上げはアプリ名のまま(マークは装飾扱い)。
 */
export function brandLogo(): HTMLElement {
  const name = t('appName');
  const chars = Array.from(name);
  const last = chars.pop() ?? '';
  return h(
    'h1',
    { class: 'brand', 'aria-label': name },
    h('img', { class: 'brand__mark', src: mark, alt: '', width: '36', height: '36' }),
    h('span', { class: 'brand__word', 'aria-hidden': 'true' }, chars.join(''), h('span', { class: 'brand__accent' }, last)),
  );
}
