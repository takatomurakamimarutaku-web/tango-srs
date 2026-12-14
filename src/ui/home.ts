import { chapterProgress, computeStats, countTodayQuestions, dailyQuota } from '../core/srs';
import { sortChapters } from '../core/wordFilter';
import { t } from '../i18n';
import { getChapters, getWords, countTodayOn } from '../db/repo';
import type { AppContext } from './app';
import { brandLogo } from './brand';
import { firstTime, mascotLine } from './mascot';
import { h, mount } from './dom';
import { backupNudgeCard } from './backup';
import { setFlash, takeFlash } from './flash';

function stat(label: string, value: number, testId: string, extraClass = '') {
  return h('div', { class: `stat${extraClass ? ` ${extraClass}` : ''}`, 'data-testid': testId }, h('div', { class: 'stat__value' }, value), h('div', { class: 'stat__label' }, label));
}

export async function renderHome(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const flash = takeFlash();
  const [words, chapters, counts, nudge] = await Promise.all([
    getWords(ctx.db),
    getChapters(ctx.db),
    countTodayOn(ctx.db, today),
    // 書き出した・「あとで」を押したら、ホームを作り直して案内を消す
    backupNudgeCard(ctx, (message) => {
      if (message) setFlash(message);
      void renderHome(ctx);
    }),
  ]);
  const stats = computeStats(words, today);
  const quota = dailyQuota(ctx.settings, counts);
  const todayCount = countTodayQuestions(words, today, quota);
  // 出題対象はあるのに今日は出せない理由: 全体の上限 / 新しい単語の上限
  const blocked: 'limit' | 'newLimit' | null = todayCount > 0 || stats.due === 0 ? null : quota.total === 0 ? 'limit' : 'newLimit';

  const names = new Map(chapters.map((c) => [c.id, c]));
  // 章の管理で決めた順(order、無ければ名前順)。章なしは最後
  const rank = new Map(sortChapters(chapters).map((c, i) => [c.id, i]));
  const rankOf = (id: string | null) => (id == null ? Number.MAX_SAFE_INTEGER : (rank.get(id) ?? Number.MAX_SAFE_INTEGER - 1));
  const progress = chapterProgress(words, today).sort((a, b) => rankOf(a.chapterId) - rankOf(b.chapterId));

  let note: string | null = null;
  if (todayCount === 0)
    note =
      blocked === 'limit'
        ? t('homeLimitReached', { limit: ctx.settings.dailyLimit })
        : blocked === 'newLimit'
          ? t('homeNewLimitReached', { limit: ctx.settings.newPerDay })
          : t('homeNothing');

  mount(
    ctx.root,
    h(
      'header',
      { class: 'topbar' },
      brandLogo(),
      h(
        'nav',
        { class: 'topbar__nav' },
        h('a', { class: 'topbar__link', href: '#/list', 'data-testid': 'nav-list' }, t('navList')),
        h('a', { class: 'topbar__link', href: '#/stats', 'data-testid': 'nav-stats' }, t('navStats')),
        h('a', { class: 'topbar__link', href: '#/settings' }, t('navSettings')),
      ),
    ),
    h(
      'main',
      { class: 'content' },
      ctx.importedCount != null ? h('p', { class: 'notice' }, t('importDone', { count: ctx.importedCount })) : null,
      flash ? h('p', { class: 'notice', role: 'status', 'data-testid': 'home-flash' }, flash) : null,
      nudge,
      firstTime('welcome')
        ? mascotLine('happy', t('mascotHelloFr'), t('mascotWelcome'))
        : todayCount > 0
          ? mascotLine('normal', t('mascotHelloFr'), t('mascotHomeDue', { count: todayCount }))
          : blocked === 'limit'
            ? mascotLine('think', t('mascotOkFr'), t('mascotHomeLimit', { limit: ctx.settings.dailyLimit }))
            : blocked === 'newLimit'
              ? mascotLine('think', t('mascotOkFr'), t('mascotHomeNewLimit', { limit: ctx.settings.newPerDay }))
            : mascotLine('happy', t('mascotBravoFr'), t('mascotHomeDone')),
      h(
        'section',
        { class: 'stats' },
        stat(t('homeTodayCount'), todayCount, 'today-count', 'stat--hero'),
        stat(t('homeOverdue'), stats.overdue, 'overdue-count'),
        stat(t('homeMastered'), stats.mastered, 'mastered-count'),
        stat(t('homeTotal'), stats.total, 'total-count'),
      ),
      h('h2', null, t('homeChapters')),
      h(
        'ul',
        { class: 'chapters' },
        progress.map((p) =>
          h(
            'li',
            { class: 'chapter' },
            h('div', { class: 'chapter__name' }, p.chapterId ? (names.get(p.chapterId)?.name ?? p.chapterId) : t('noChapter')),
            h('div', { class: 'chapter__line muted' }, t('homeChapterLine', { mastered: p.mastered, total: p.total, due: p.due })),
            h('div', { class: 'bar' }, h('div', { class: 'bar__fill', style: `width:${p.total ? Math.round((p.mastered / p.total) * 100) : 0}%` })),
          ),
        ),
      ),
    ),
    h(
      'footer',
      { class: 'actions' },
      note ? h('p', { class: 'center muted' }, note) : null,
      h('button', { class: 'btn btn--primary', type: 'button', disabled: todayCount === 0, onclick: () => ctx.navigate('#/study') }, `${t('homeStart')}(${todayCount})`),
      // 習得済みの見直し: 習得済みが1語以上あるときだけ出す(今日の復習とは別枠)
      stats.mastered > 0
        ? h('button', { class: 'btn btn--sub', type: 'button', 'data-testid': 'review-mastered', onclick: () => ctx.navigate('#/study/mastered') }, t('homeReviewMastered', { count: stats.mastered }))
        : null,
    ),
  );
  // 取り込み完了のお知らせは最初の表示だけ
  ctx.importedCount = null;
}
