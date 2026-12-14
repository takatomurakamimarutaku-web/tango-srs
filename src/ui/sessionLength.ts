// 学習の長さ(すべて / 10語 / 20語 / 5分 / 10分)の切り替え。ホームの主役カードで使う(docs/01 §6 の1)
// 設定画面の「学習の長さ」と同じ settings.sessionLength を読み書きし、タップしたらすぐ保存する
import { SESSION_LENGTHS, sessionMinutes, sessionWordCap } from '../core/sessionLength';
import type { SessionLength } from '../core/types';
import { t } from '../i18n';
import { saveSettings } from '../db/repo';
import type { AppContext } from './app';
import { h } from './dom';

/** 選択肢の短い名前(「すべて」「10語」「5分」) */
export function sessionLengthLabel(len: SessionLength): string {
  const n = sessionWordCap(len);
  if (n != null) return t('sessionWords', { n });
  const m = sessionMinutes(len);
  if (m != null) return t('sessionMinutes', { n: m });
  return t('sessionAll');
}

export function sessionLengthSwitch(ctx: AppContext, testId: string): HTMLElement {
  let saving = false;
  const buttons = SESSION_LENGTHS.map((len) =>
    h('button', { type: 'button', class: 'seg__btn', role: 'radio', 'data-len': len, 'data-testid': `${testId}-${len}`, onclick: () => void choose(len) }, sessionLengthLabel(len)),
  );
  const paint = () => {
    for (const b of buttons) {
      const on = b.dataset.len === ctx.settings.sessionLength;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    }
  };
  const choose = async (len: SessionLength) => {
    if (saving || len === ctx.settings.sessionLength) return;
    saving = true;
    try {
      const next = { ...ctx.settings, sessionLength: len };
      await saveSettings(ctx.db, next);
      ctx.settings = next;
    } finally {
      saving = false;
    }
    paint();
  };
  paint();
  return h(
    'div',
    { class: 'len-row' },
    h('span', { class: 'len-row__label', id: `${testId}-label` }, t('sessionLength')),
    h('div', { class: 'seg seg--hero seg--len', role: 'radiogroup', 'aria-labelledby': `${testId}-label`, 'data-testid': testId }, buttons),
  );
}
