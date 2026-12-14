import { chapterProgress, computeStats, remainingQuota } from '../core/srs';
import { sortChapters } from '../core/wordFilter';
import { t } from '../i18n';
import { getAll, getChapters, getWords, countReviewedOn } from '../db/repo';
import type { ReviewLog } from '../core/types';
import { weakPracticeWords } from '../core/weak';
import type { AppContext } from './app';
import { brandLogo } from './brand';
import { firstTime, mascotLine } from './mascot';
import { h, mount } from './dom';
import { tabBar } from './tabbar';
import { backupNudgeCard } from './backup';
import { setFlash, takeFlash } from './flash';

function stat(label: string, value: number, testId: string) {
  return h('div', { class: 'stat', 'data-testid': testId }, h('div', { class: 'stat__value' }, value), h('div', { class: 'stat__label' }, label));
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_R = 34;

/** 今日の進み具合の輪。done = 今日採点した語数、total = それに今日の残りを足した数。 */
function progressRing(done: number, total: number): HTMLElement {
  const length = 2 * Math.PI * RING_R;
  const ratio = total > 0 ? Math.min(1, done / total) : 0;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.setAttribute('aria-hidden', 'true');
  for (const cls of ratio > 0 ? ['ring__track', 'ring__fill'] : ['ring__track']) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', '40');
    c.setAttribute('cy', '40');
    c.setAttribute('r', String(RING_R));
    c.setAttribute('class', cls);
    if (cls === 'ring__fill') c.setAttribute('stroke-dasharray', `${(length * ratio).toFixed(1)} ${length.toFixed(1)}`);
    svg.appendChild(c);
  }
  const el = h('div', { class: 'ring', 'data-testid': 'today-progress' }, h('span', { class: 'ring__text' }, t('homeDoneOf', { done, total })));
  el.prepend(svg);
  return el;
}

export async function renderHome(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const flash = takeFlash();
  const [words, chapters, reviewedToday, logs, nudge] = await Promise.all([
    getWords(ctx.db),
    getChapters(ctx.db),
    countReviewedOn(ctx.db, today),
    getAll<ReviewLog>(ctx.db, 'reviewLogs'),
    // 書き出した・「あとで」を押したら、ホームを作り直して案内を消す
    backupNudgeCard(ctx, (message) => {
      if (message) setFlash(message);
      void renderHome(ctx);
    }),
  ]);
  const stats = computeStats(words, today);
  const weakCount = weakPracticeWords(logs, words).length;
  const remaining = remainingQuota(ctx.settings.dailyLimit, reviewedToday);
  const todayCount = Math.min(stats.due, remaining);

  const names = new Map(chapters.map((c) => [c.id, c]));
  // 章の管理で決めた順(order、無ければ名前順)。章なしは最後
  const rank = new Map(sortChapters(chapters).map((c, i) => [c.id, i]));
  const rankOf = (id: string | null) => (id == null ? Number.MAX_SAFE_INTEGER : (rank.get(id) ?? Number.MAX_SAFE_INTEGER - 1));
  const progress = chapterProgress(words, today).sort((a, b) => rankOf(a.chapterId) - rankOf(b.chapterId));

  let note: string | null = null;
  if (todayCount === 0) note = stats.due > 0 && remaining === 0 ? t('homeLimitReached', { limit: ctx.settings.dailyLimit }) : t('homeNothing');

  const startLabel = reviewedToday > 0 && todayCount > 0 ? t('homeContinue') : t('homeStart');
  const mascot = firstTime('welcome')
    ? mascotLine('happy', t('mascotHelloFr'), t('mascotWelcome'))
    : todayCount > 0
      ? mascotLine('normal', t('mascotHelloFr'), t('mascotHomeDue', { count: todayCount }))
      : stats.due > 0 && remaining === 0
        ? mascotLine('think', t('mascotOkFr'), t('mascotHomeLimit', { limit: ctx.settings.dailyLimit }))
        : mascotLine('happy', t('mascotBravoFr'), t('mascotHomeDone'));

  mount(
    ctx.root,
    h('header', { class: 'topbar topbar--root' }, brandLogo()),
    h(
      'main',
      { class: 'content home' },
      ctx.importedCount != null ? h('p', { class: 'notice' }, t('importDone', { count: ctx.importedCount })) : null,
      flash ? h('p', { class: 'notice', role: 'status', 'data-testid': 'home-flash' }, flash) : null,
      h(
        'section',
        { class: 'hero', 'aria-label': t('homeTodayCount') },
        h(
          'div',
          { class: 'hero__top' },
          progressRing(reviewedToday, reviewedToday + todayCount),
          h(
            'div',
            { class: 'hero__main' },
            h('div', { class: 'hero__label' }, t('homeTodayCount')),
            h('div', { class: 'hero__value' }, h('span', { 'data-testid': 'today-count' }, todayCount), h('span', { class: 'hero__unit' }, t('homeWords'))),
          ),
        ),
        h('button', { class: 'btn btn--hero', type: 'button', 'data-testid': 'home-start', disabled: todayCount === 0, onclick: () => ctx.navigate('#/study') }, startLabel),
        note ? h('p', { class: 'hero__note', 'data-testid': 'home-note' }, note) : null,
      ),
      mascot,
      nudge,
      h(
        'section',
        { class: 'stats stats--3' },
        stat(t('homeOverdue'), stats.overdue, 'overdue-count'),
        stat(t('homeMastered'), stats.mastered, 'mastered-count'),
        stat(t('homeTotal'), stats.total, 'total-count'),
      ),
      // 習得済みの見直し: 習得済みが1語以上あるときだけ出す(今日の復習とは別枠)
      stats.mastered > 0
        ? h('button', { class: 'btn btn--sub', type: 'button', 'data-testid': 'review-mastered', onclick: () => ctx.navigate('#/study/mastered') }, t('homeReviewMastered', { count: stats.mastered }))
        : null,
      // 苦手な単語の練習: 苦手な単語が1語以上あるときだけ出す(練習のみ・今日の復習とは別枠)
      weakCount > 0
        ? h('button', { class: 'btn btn--sub', type: 'button', 'data-testid': 'practice-weak', onclick: () => ctx.navigate('#/study/weak') }, t('homeWeakPractice', { count: weakCount }))
        : null,
      h('h2', null, t('homeChapters')),
      h(
        'ul',
        { class: 'chapters group' },
        progress.map((p) =>
          h(
            'li',
            { class: 'chapter' },
            h(
              'div',
              { class: 'chapter__head' },
              h('span', { class: 'chapter__name' }, p.chapterId ? (names.get(p.chapterId)?.name ?? p.chapterId) : t('noChapter')),
              h('span', { class: 'chapter__line muted' }, t('homeChapterLine', { mastered: p.mastered, total: p.total, due: p.due })),
            ),
            h('div', { class: 'bar' }, h('div', { class: 'bar__fill', style: `width:${p.total ? Math.round((p.mastered / p.total) * 100) : 0}%` })),
          ),
        ),
      ),
    ),
    tabBar('home'),
  );
  // 取り込み完了のお知らせは最初の表示だけ
  ctx.importedCount = null;
}
