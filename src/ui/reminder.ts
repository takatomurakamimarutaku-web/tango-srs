// 設定画面の「リマインド」と、ホーム画面アイコンのバッジ。
// iPhone のホーム画面Webアプリは、サーバーなしで時刻指定の通知を出せないため、
// 通知は iPhone の「カレンダー」の予定(.ics)に任せ、アプリはアイコンの件数(Badging API)だけを更新する。
import { badgeCount, buildReminderIcs, parseReminderTime, reminderFileName, reminderStartDate } from '../core/reminder';
import { countTodayQuestions, dailyQuota } from '../core/srs';
import type { Settings } from '../core/types';
import { t } from '../i18n';
import { countTodayOn, getDecks, getWords, saveSettings } from '../db/repo';
import type { AppContext } from './app';
import { downloadText } from './backup';
import { reportError } from './debug';
import { h } from './dom';

type BadgeNavigator = Navigator & {
  setAppBadge?: (n?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/** Badging API が使えるか(iPhone ではホーム画面に追加したアプリだけ)。 */
export function badgeSupported(): boolean {
  return typeof (navigator as BadgeNavigator).setAppBadge === 'function' && typeof Notification !== 'undefined';
}

/** 設定とデータからアイコンのバッジを更新する。失敗しても画面は止めない。 */
export async function updateBadge(ctx: AppContext): Promise<void> {
  const nav = navigator as BadgeNavigator;
  if (!badgeSupported() || Notification.permission !== 'granted') return;
  try {
    if (!ctx.settings.badge) {
      await nav.clearAppBadge?.();
      return;
    }
    const today = ctx.today();
    // 1日の上限は単語帳ごとなので、単語帳ごとの今日の出題数を足す
    let n = 0;
    for (const deck of await getDecks(ctx.db)) {
      const [words, counts] = await Promise.all([getWords(ctx.db, deck.id), countTodayOn(ctx.db, today, deck.id)]);
      const quota = dailyQuota(ctx.settings, counts);
      n += badgeCount(countTodayQuestions(words, today, quota), quota.total);
    }
    if (n > 0) await nav.setAppBadge?.(n);
    else await nav.clearAppBadge?.();
  } catch (err) {
    reportError(err, 'badge');
  }
}

/** アプリに戻ったとき・離れたときにバッジを更新する。 */
export function installBadgeUpdater(ctx: AppContext): void {
  document.addEventListener('visibilitychange', () => void updateBadge(ctx));
}

function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, location.href).href;
}

/**
 * @param onSaved 設定を保存したとき
 * @param show 画面上部にメッセージを出す(エラーは isError=true)
 */
export function reminderSection(ctx: AppContext, onSaved: () => void, show: (message: string, isError?: boolean) => void) {
  const save = async (patch: Partial<Settings>) => {
    const next: Settings = { ...ctx.settings, ...patch };
    await saveSettings(ctx.db, next);
    ctx.settings = next;
    onSaved();
  };

  const time = h('input', { id: 'set-reminder-time', class: 'field__input', type: 'time', 'data-testid': 'set-reminder-time' });
  time.value = ctx.settings.reminderTime;
  const timeError = h('div', { class: 'field__error', role: 'alert' });
  time.addEventListener('change', () => {
    if (!parseReminderTime(time.value)) {
      timeError.textContent = t('reminderTimeError');
      return;
    }
    timeError.textContent = '';
    if (time.value !== ctx.settings.reminderTime) void save({ reminderTime: time.value });
  });

  const exportIcs = () => {
    const now = new Date();
    const reminderTime = parseReminderTime(time.value) ? time.value : ctx.settings.reminderTime;
    const url = appUrl();
    const ics = buildReminderIcs({
      time: reminderTime,
      startDate: reminderStartDate(ctx.today(), now.getHours() * 60 + now.getMinutes(), reminderTime),
      title: t('reminderEventTitle'),
      description: t('reminderEventDesc', { url }),
      url,
      now,
    });
    const name = reminderFileName();
    downloadText(name, ics, 'text/calendar');
    show(t('reminderCalendarDone', { file: name }));
  };

  const badge = h('input', { type: 'checkbox', 'data-testid': 'set-badge' });
  badge.checked = ctx.settings.badge && badgeSupported() && Notification.permission === 'granted';
  badge.addEventListener('change', async () => {
    if (!badge.checked) {
      await save({ badge: false });
      if (badgeSupported() && Notification.permission === 'granted') await (navigator as BadgeNavigator).clearAppBadge?.();
      return;
    }
    if (!badgeSupported()) {
      badge.checked = false;
      show(t('reminderBadgeUnsupported'), true);
      return;
    }
    // 許可のダイアログはタップ(ユーザー操作)の中で出す必要がある
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission !== 'granted') {
      badge.checked = false;
      show(t('reminderBadgeDenied'), true);
      return;
    }
    await save({ badge: true });
    await updateBadge(ctx);
  });

  return h(
    'section',
    { class: 'card edit-form' },
    h(
      'div',
      { class: 'field' },
      h('label', { class: 'field__label muted', for: 'set-reminder-time' }, t('reminderTime')),
      time,
      timeError,
    ),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: exportIcs, 'data-testid': 'reminder-calendar' }, t('reminderCalendar')),
    h('div', { class: 'field__help muted' }, t('reminderCalendarHelp')),
    h('label', { class: 'check' }, badge, h('span', null, t('reminderBadge'))),
    h('div', { class: 'field__help muted' }, t('reminderBadgeHelp')),
  );
}
