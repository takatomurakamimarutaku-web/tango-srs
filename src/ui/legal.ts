// 利用規約(#/legal/terms)とプライバシーポリシー(#/legal/privacy)。本文は日本語のみ(src/i18n/legal.ts)。
import { t } from '../i18n';
import { LEGAL_DRAFT, OPERATOR, PRIVACY, TERMS, type LegalDoc } from '../i18n/legal';
import type { AppContext } from './app';
import { h, mount } from './dom';

export function legalDocFor(route: string): LegalDoc {
  return route.startsWith('#/legal/privacy') ? PRIVACY : TERMS;
}

export async function renderLegal(ctx: AppContext, route: string): Promise<void> {
  const doc = legalDocFor(route);
  mount(
    ctx.root,
    h(
      'header',
      { class: 'topbar' },
      // 設定・ガイドのどちらから開いても元の画面に戻る(履歴が無ければ設定へ)
      h(
        'button',
        { class: 'link-btn topbar__link', type: 'button', 'data-testid': 'legal-back', onclick: () => (history.length > 1 ? history.back() : ctx.navigate('#/settings')) },
        `‹ ${t('guideBack')}`,
      ),
      h('h1', null, doc.title),
      h('span', { class: 'topbar__spacer' }),
    ),
    h(
      'main',
      { class: 'content legal', lang: 'ja', 'data-testid': 'legal' },
      LEGAL_DRAFT ? h('p', { class: 'notice notice--warn', 'data-testid': 'legal-draft' }, t('legalDraft')) : null,
      document.documentElement.lang !== 'ja' ? h('p', { class: 'muted small', lang: document.documentElement.lang }, t('legalJaOnly')) : null,
      h('p', null, doc.intro),
      doc.sections.map((s) =>
        h(
          'section',
          { class: 'legal__section' },
          h('h2', null, s.heading),
          (s.paragraphs ?? []).map((p) => h('p', null, p)),
          s.items ? h('ul', null, s.items.map((i) => h('li', null, i))) : null,
        ),
      ),
      h('p', { class: 'muted small' }, t('legalEstablished', { date: OPERATOR.established })),
    ),
  );
}
