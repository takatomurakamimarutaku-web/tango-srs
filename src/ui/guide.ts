// 使い方ガイド(#/guide)。初めての起動ではホームの前に自動で開き、設定の「このアプリについて」からも開ける。
// ページの構成は src/core/guide.ts、文言は i18n の guide<Id>Title / Body / Fr。
import { clampStep, GUIDE_STEPS } from '../core/guide';
import { t } from '../i18n';
import type { MessageKey } from '../i18n/ja';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { markTipSeen, mascotLine } from './mascot';

export const GUIDE_TIP_KEY = 'guide';

/** 規約を開いて「戻る」で帰ってきたとき、同じページから続ける */
let resumeIndex: number | null = null;

/** 開いた場所に戻る。設定から開いたなら設定、それ以外(初回)はホーム。 */
function exitRoute(): string {
  return new URLSearchParams(location.hash.split('?')[1] ?? '').get('from') === 'settings' ? '#/settings' : '#/';
}

export async function renderGuide(ctx: AppContext): Promise<void> {
  markTipSeen(GUIDE_TIP_KEY);
  let index = resumeIndex ?? 0;
  resumeIndex = null;
  const keepPlace = () => {
    resumeIndex = index;
  };
  const total = GUIDE_STEPS.length;
  const finish = () => ctx.navigate(exitRoute());

  const draw = () => {
    index = clampStep(index, total);
    const step = GUIDE_STEPS[index];
    const key = (suffix: 'Title' | 'Body' | 'Fr') => `guide${step.id}${suffix}` as MessageKey;
    const last = index === total - 1;
    mount(
      ctx.root,
      h(
        'header',
        { class: 'topbar' },
        h('h1', null, t('guideTitle')),
        last
          ? h('span', { class: 'topbar__spacer' })
          : h('button', { class: 'link-btn', type: 'button', onclick: finish, 'data-testid': 'guide-skip' }, t('guideSkip')),
      ),
      h(
        'main',
        { class: 'content guide', 'data-testid': 'guide', 'data-step': step.id },
        mascotLine(step.pose, t(key('Fr')), '', true, step.buddy),
        h('h2', { class: 'guide__title' }, t(key('Title'))),
        h('p', { class: 'guide__body' }, t(key('Body'))),
        last
          ? h(
              'p',
              { class: 'guide__links small' },
              h('a', { href: '#/legal/terms', onclick: keepPlace }, t('aboutTerms')),
              ' ・ ',
              h('a', { href: '#/legal/privacy', onclick: keepPlace }, t('aboutPrivacy')),
            )
          : null,
        h(
          'div',
          { class: 'guide__dots', 'aria-label': t('guideStepOf', { current: index + 1, total }) },
          GUIDE_STEPS.map((_, i) => h('span', { class: `guide__dot${i === index ? ' is-on' : ''}` })),
        ),
      ),
      h(
        'footer',
        { class: 'actions row' },
        index > 0
          ? h('button', { class: 'btn', type: 'button', onclick: () => { index -= 1; draw(); }, 'data-testid': 'guide-back' }, t('guideBack'))
          : null,
        h(
          'button',
          {
            class: 'btn btn--primary',
            type: 'button',
            onclick: () => {
              if (last) finish();
              else {
                index += 1;
                draw();
              }
            },
            'data-testid': 'guide-next',
          },
          last ? t('guideDone') : t('guideNext'),
        ),
      ),
    );
    window.scrollTo(0, 0);
  };
  draw();
}
