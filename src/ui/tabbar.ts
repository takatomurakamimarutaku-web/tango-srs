// 画面の下のタブ(ホーム / 単語 / 記録 / 設定)。学習中と、タブから開いた先の画面(編集・章の管理・取り込み)には出さない。
import { t } from '../i18n';
import type { MessageKey } from '../i18n/ja';
import { h } from './dom';

export type TabId = 'home' | 'list' | 'stats' | 'settings';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** 線画のアイコン(24px の枠)。色は文字色に従う。 */
const ICONS: Record<TabId, string[]> = {
  home: ['M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z'],
  list: ['M5 4h14v16H5z', 'M9 9h6', 'M9 13h6', 'M9 17h3'],
  stats: ['M5 20v-9', 'M12 20V5', 'M19 20v-6'],
  settings: [
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1',
  ],
};

const TABS: { id: TabId; href: string; label: MessageKey; testId: string }[] = [
  { id: 'home', href: '#/', label: 'tabHome', testId: 'nav-home' },
  { id: 'list', href: '#/list', label: 'tabList', testId: 'nav-list' },
  { id: 'stats', href: '#/stats', label: 'tabStats', testId: 'nav-stats' },
  { id: 'settings', href: '#/settings', label: 'tabSettings', testId: 'nav-settings' },
];

function icon(id: TabId): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'tabbar__icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[id]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

export function tabBar(active: TabId): HTMLElement {
  return h(
    'nav',
    { class: 'tabbar', 'aria-label': t('tabNav') },
    TABS.map((tab) =>
      h(
        'a',
        {
          class: `tabbar__tab${tab.id === active ? ' is-on' : ''}`,
          href: tab.href,
          'data-testid': tab.testId,
          'aria-current': tab.id === active ? 'page' : null,
        },
        icon(tab.id),
        h('span', { class: 'tabbar__label' }, t(tab.label)),
      ),
    ),
  );
}
