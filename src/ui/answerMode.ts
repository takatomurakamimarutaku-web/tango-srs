// 回答の方法(○×で答える / 入力で答える)の2択の切り替え。ホームの主役カードと学習画面の上で使う(docs/01 §6 の1・2)
// 設定画面の「回答の方法」と同じ settings.answerMode を読み書きし、タップしたらすぐ保存する
import type { AnswerMode } from '../core/types';
import { t } from '../i18n';
import { saveSettings } from '../db/repo';
import type { AppContext } from './app';
import { h } from './dom';

const MODES: AnswerMode[] = ['self', 'typed'];
const LABEL = { self: 'answerModeShortSelf', typed: 'answerModeShortTyped' } as const;
/** 学習画面の上の行に置く、いちばん短い名前 */
const MINI_LABEL = { self: 'answerModeMiniSelf', typed: 'answerModeMiniTyped' } as const;

/**
 * variant: 'hero' = ホームの主役カード(色の上に置く)、'compact' = 小さな切り替え、'mini' = 学習画面の上の行(短い名前。読み上げには長い名前を使う)。
 * onChange は保存できた後に呼ぶ。保存に失敗したら表示も ctx.settings も変えない(エラーは画面下の赤い帯に出る)。
 */
export function answerModeSwitch(ctx: AppContext, variant: 'hero' | 'compact' | 'mini', testId: string, onChange?: (mode: AnswerMode) => void): HTMLElement {
  let saving = false;
  const buttons = MODES.map((mode) =>
    h('button', { type: 'button', class: 'seg__btn', role: 'radio', 'data-mode': mode, 'data-testid': `${testId}-${mode}`, 'aria-label': variant === 'mini' ? t(LABEL[mode]) : null, onclick: () => void choose(mode) }, t(variant === 'mini' ? MINI_LABEL[mode] : LABEL[mode])),
  );
  const paint = () => {
    for (const b of buttons) {
      const on = b.dataset.mode === ctx.settings.answerMode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    }
  };
  const choose = async (mode: AnswerMode) => {
    if (saving || mode === ctx.settings.answerMode) return;
    saving = true;
    try {
      const next = { ...ctx.settings, answerMode: mode };
      await saveSettings(ctx.db, next);
      ctx.settings = next;
    } finally {
      saving = false;
    }
    paint();
    onChange?.(mode);
  };
  paint();
  return h('div', { class: `seg seg--${variant}`, role: 'radiogroup', 'aria-label': t('settingsAnswerMode'), 'data-testid': testId }, buttons);
}
