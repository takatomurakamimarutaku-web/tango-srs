import { t } from '../i18n';
import { getWords } from '../db/repo';
import { SCHEMA_VERSION } from '../db/idb';
import type { AppContext } from './app';
import { clearErrors, debugInfoText, getErrors } from './debug';
import { h, mount } from './dom';
import { APP_VERSION, COMMIT, formatBuildTime } from './version';

function row(label: string, value: string, testId?: string) {
  return h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, label), h('span', { class: 'kv__v', 'data-testid': testId }, value));
}

export async function renderSettings(ctx: AppContext): Promise<void> {
  const words = await getWords(ctx.db);
  const info = () =>
    debugInfoText({
      schemaVersion: String(SCHEMA_VERSION),
      words: String(words.length),
      today: ctx.today(),
      settings: JSON.stringify(ctx.settings),
    });
  const textarea = h('textarea', { class: 'debug', readonly: true, rows: 12 });
  textarea.value = info();
  const status = h('p', { class: 'muted', 'aria-live': 'polite' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textarea.value);
      status.textContent = t('settingsCopied');
    } catch {
      textarea.focus();
      textarea.select();
      status.textContent = t('settingsCopyFailed');
    }
  };

  mount(
    ctx.root,
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/' }, `‹ ${t('navHome')}`), h('h1', null, t('settingsTitle'))),
    h(
      'main',
      { class: 'content' },
      h(
        'section',
        { class: 'card' },
        row(t('settingsVersion'), `v${APP_VERSION}`, 'app-version'),
        row(t('settingsBuild'), formatBuildTime(), 'build-time'),
        row(t('settingsCommit'), COMMIT, 'commit'),
        row(t('settingsDailyLimit'), `${ctx.settings.dailyLimit}${t('unit')}`),
        row(t('settingsOnWrong'), ctx.settings.onWrong === 'reset' ? t('onWrongReset') : t('onWrongDown')),
      ),
      h('h2', null, t('settingsDebug')),
      getErrors().length === 0 ? h('p', { class: 'muted' }, t('settingsNoErrors')) : null,
      textarea,
      status,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', type: 'button', onclick: copy }, t('settingsCopy')),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              clearErrors();
              textarea.value = info();
            },
          },
          t('settingsClearErrors'),
        ),
      ),
    ),
  );
}
