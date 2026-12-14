// 目標日とペース(#/pace): 開いている単語帳の目標日を決め、必要な1日の新しい単語の数を出す。docs/01 §6 の10
import { computePace, parseTargetDate, type Pace } from '../core/pace';
import type { Settings } from '../core/types';
import { t } from '../i18n';
import { getWords, putDeck, saveSettings } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { setFlash, takeFlash } from './flash';

/** ホームと設定に出す1行の要約。目標日が無ければ null。 */
export function paceSummary(p: Pace): string {
  if (p.status === 'past') return t('paceSummaryPast', { date: p.target });
  if (p.status === 'tooLate') return t('paceSummaryTooLate', { date: p.target, days: p.daysLeft });
  if (p.perDay != null) return t('paceSummary', { date: p.target, days: p.daysLeft, n: p.perDay });
  return t('paceSummaryNoNew', { date: p.target, days: p.daysLeft });
}

function row(label: string, value: string, testId: string) {
  return h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, label), h('span', { class: 'kv__v', 'data-testid': testId }, value));
}

export async function renderPace(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const words = await getWords(ctx.db, ctx.deckId);
  const flash = takeFlash();
  const status = h('p', { class: 'notice', role: 'status', 'data-testid': 'pace-status' }, flash ?? '');
  if (!flash) status.hidden = true;
  const say = (msg: string) => {
    status.textContent = msg;
    status.hidden = false;
  };

  // 日付の入力欄(iPhone ではカレンダーが出る)。決定(change)で保存する
  const input = h('input', { id: 'pace-date', type: 'date', class: 'field__input', min: today, 'data-testid': 'pace-date' });
  input.value = ctx.deck.targetDate ?? '';
  const error = h('div', { class: 'field__error', role: 'alert', 'data-testid': 'pace-error' });
  const result = h('div', { 'data-testid': 'pace-result' });

  const saveTarget = async (value: string | null) => {
    const next = { ...ctx.deck, updatedAt: new Date().toISOString() };
    if (value) next.targetDate = value;
    else delete next.targetDate;
    await putDeck(ctx.db, next);
    ctx.deck = next;
    // 消すボタンの有無も変わるので、画面ごと作り直す
    setFlash(value ? t('paceSaved', { date: value }) : t('paceCleared'));
    await renderPace(ctx);
  };

  input.addEventListener('change', () => {
    const r = parseTargetDate(input.value, today);
    if (!r.ok) {
      input.setAttribute('aria-invalid', 'true');
      error.textContent = t(r.error === 'past' ? 'paceErrPast' : 'paceErrInvalid');
      return;
    }
    input.removeAttribute('aria-invalid');
    error.textContent = '';
    if (r.value === (ctx.deck.targetDate ?? null)) return;
    void saveTarget(r.value);
  });

  const applyNewPerDay = async (n: number) => {
    const next: Settings = { ...ctx.settings, newPerDay: n };
    await saveSettings(ctx.db, next);
    ctx.settings = next;
    say(t('paceApplied', { n }));
    draw();
  };

  const draw = () => {
    const target = ctx.deck.targetDate;
    if (!target) {
      result.replaceChildren(h('p', { class: 'muted small', 'data-testid': 'pace-empty' }, t('paceEmpty')));
      return;
    }
    const p = computePace(words, today, target, ctx.settings.levels);
    const lines: (HTMLElement | null)[] = [];
    if (p.status === 'past') lines.push(h('p', { class: 'field__note', 'data-testid': 'pace-note' }, t('pacePast', { date: target })));
    else if (p.status === 'tooLate')
      lines.push(h('p', { class: 'field__note', 'data-testid': 'pace-note' }, t('paceTooLate', { days: p.daysLeft, min: p.minDays, n: p.newWords, earliest: p.earliestTarget })));
    else if (p.status === 'done') lines.push(h('p', { class: 'notice', 'data-testid': 'pace-note' }, t('paceDone')));
    if (p.status !== 'past' && p.learningLate > 0)
      lines.push(h('p', { class: 'field__note', 'data-testid': 'pace-learning-late' }, t('paceLearningLate', { n: p.learningLate })));

    const current = ctx.settings.newPerDay;
    const apply =
      p.perDay != null
        ? h(
            'section',
            { class: 'card' },
            h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, t('settingsNewPerDay')), h('span', { class: 'kv__v', 'data-testid': 'pace-current' }, current == null ? t('settingsNewPerDayNone') : t('paceWordsN', { n: current }))),
            h(
              'button',
              { type: 'button', class: 'btn btn--primary', 'data-testid': 'pace-apply', disabled: current === p.perDay, onclick: () => void applyNewPerDay(p.perDay!) },
              current === p.perDay ? t('paceApplyDone', { n: p.perDay }) : t('paceApply', { n: p.perDay }),
            ),
            h('p', { class: 'muted small' }, t('paceApplyHelp')),
            p.peakReviews != null && p.peakReviews > ctx.settings.dailyLimit
              ? h('p', { class: 'field__note', 'data-testid': 'pace-load' }, t('paceLoad', { n: p.peakReviews, limit: ctx.settings.dailyLimit }))
              : null,
          )
        : null;

    const summary =
      p.status === 'past'
        ? null
        : h(
            'section',
            { class: 'card' },
            p.perDay != null
              ? h('div', { class: 'pace__big' }, h('span', { class: 'muted small' }, t('pacePerDayLabel')), h('span', { class: 'pace__value', 'data-testid': 'pace-per-day' }, t('paceWordsN', { n: p.perDay })))
              : null,
            row(t('paceDaysLeft'), t('paceDaysN', { n: p.daysLeft }), 'pace-days-left'),
            row(t('paceNewWords'), t('paceWordsN', { n: p.newWords }), 'pace-new-words'),
            row(t('paceLearning'), t('paceWordsN', { n: p.learning }), 'pace-learning'),
            p.newWords > 0 && p.status === 'ok' ? row(t('paceLastStart'), p.lastStart, 'pace-last-start') : null,
          );
    result.replaceChildren(...[...lines, summary, apply].filter((x): x is HTMLElement => x != null));
  };
  draw();

  mount(
    ctx.root,
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/' }, `‹ ${t('navHome')}`), h('h1', null, t('paceTitle')), h('span', { class: 'topbar__spacer' })),
    h(
      'main',
      { class: 'content' },
      status,
      h('p', { class: 'muted small' }, t('paceHelp', { name: ctx.deck.name, min: ctx.settings.levels.reduce((s, n) => s + n, 0), steps: ctx.settings.levels.join('+') })),
      h(
        'section',
        { class: 'card edit-form' },
        h('div', { class: 'field' }, h('label', { class: 'field__label muted', for: 'pace-date' }, t('paceDate')), input, error),
        ctx.deck.targetDate
          ? h('button', { type: 'button', class: 'btn', 'data-testid': 'pace-clear', onclick: () => void saveTarget(null) }, t('paceClear'))
          : null,
      ),
      result,
    ),
  );
}
