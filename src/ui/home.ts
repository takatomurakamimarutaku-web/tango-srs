import { chapterProgress, computeStats, countTodayQuestions, dailyQuota } from '../core/srs';
import { sortChapters } from '../core/wordFilter';
import { t } from '../i18n';
import { getAll, getChapters, getWords, countTodayOn } from '../db/repo';
import { homeMascot, streakStatus, todayGoal, type StreakStatus } from '../core/dailyGoal';
import type { ReviewLog } from '../core/types';
import { weakPracticeWords } from '../core/weak';
import { todayAgainWords } from '../core/again';
import type { AppContext } from './app';
import { brandLogo } from './brand';
import { firstTime, mascotLine } from './mascot';
import { daySeed, homeLine, isNightHour } from '../core/mascot';
import { mascotSay } from '../i18n/mascotLines';
import { h, mount } from './dom';
import { tabBar } from './tabbar';
import { backupNudgeCard } from './backup';
import { setFlash, takeFlashEntry } from './flash';
import { answerModeSwitch } from './answerMode';
import { computePace } from '../core/pace';
import { paceSummary } from './pace';
import { sessionLengthSwitch } from './sessionLength';
import { showListChapter } from './list';
import { showToast } from './toast';

function stat(label: string, value: number, testId: string) {
  return h('div', { class: 'stat', 'data-testid': testId }, h('div', { class: 'stat__value' }, value), h('div', { class: 'stat__label' }, label));
}

/** 別枠の学習への入口(習得済みの見直し・苦手な単語の練習)。数字を大きく、名前を下に */
function tile(label: string, count: number, testId: string, onclick: () => void) {
  return h(
    'button',
    { class: 'tile', type: 'button', 'data-testid': testId, onclick },
    h('span', { class: 'tile__value' }, count, h('span', { class: 'tile__unit' }, t('homeWords'))),
    h('span', { class: 'tile__label' }, label),
  );
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_R = 34;

/** 連続学習日数の小さな札(炎の印 + 文)。docs/01 §6 の1「今日の目標と連続学習」 */
function streakChip(s: StreakStatus): HTMLElement {
  const text = s.days === 0 ? t('homeStreakZero') : s.pending ? t('homeStreakPending', { n: s.days, next: s.days + 1 }) : t('homeStreak', { n: s.days });
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'streak__icon');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 3c1 3.2 4.6 5.4 4.6 10a4.6 4.6 0 0 1-9.2 0c0-2.3 1.2-3.7 2.3-4.8.2 1.6 1 2.6 2 2.9C11 9 11 6 12 3z');
  svg.appendChild(path);
  const el = h(
    'div',
    { class: `streak${s.studiedToday ? ' is-today' : ''}`, 'data-testid': 'home-streak', 'data-days': String(s.days), 'aria-label': `${t('homeStreakAria')}: ${text}` },
    h('span', { class: 'streak__text' }, text),
  );
  el.prepend(svg);
  return el;
}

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
  const flash = takeFlashEntry();
  // ふつうのお知らせは下のトーストで出す(ヨコンのお礼だけ画面の上に出す)
  if (flash && !flash.fr) showToast(flash.message);
  const [words, chapters, counts, logs, nudge] = await Promise.all([
    getWords(ctx.db, ctx.deckId),
    getChapters(ctx.db, ctx.deckId),
    countTodayOn(ctx.db, today, ctx.deckId),
    // 連続学習日数は単語帳をまたいで数える(どの単語帳でも学習した日は続いている)
    getAll<ReviewLog>(ctx.db, 'reviewLogs'),
    // 書き出した・「あとで」を押したら、ホームを作り直して案内を消す
    backupNudgeCard(ctx, (message) => {
      // 書き出したら、ヨコンがおじぎでお礼を言う
      if (message) {
        const [fr, text] = mascotSay('backupDone', Math.floor(Math.random() * 1000));
        setFlash(text, fr);
      }
      void renderHome(ctx);
    }),
  ]);
  const stats = computeStats(words, today);
  const weakCount = weakPracticeWords(logs, words).length;
  // 今日の単語をもう一度(今日の分が出せなくなったら、開始ボタンの代わりに出す)。履歴は全単語帳なので、この単語帳の単語だけが対象になる
  const againCount = todayAgainWords(logs, words, today).all.length;
  const reviewedToday = counts.reviewed;
  const quota = dailyQuota(ctx.settings, counts);
  const todayCount = countTodayQuestions(words, today, quota);
  // 出題対象はあるのに今日は出せない理由: 全体の上限 / 新しい単語の上限
  const blocked: 'limit' | 'newLimit' | null = todayCount > 0 || stats.due === 0 ? null : quota.total === 0 ? 'limit' : 'newLimit';
  const goal = todayGoal(reviewedToday, todayCount);
  const streak = streakStatus(logs, today);
  // 目標日(単語帳ごと)があれば、ペースの要約を1行出す(§6 の10)
  const pace = ctx.deck.targetDate ? computePace(words, today, ctx.deck.targetDate, ctx.settings.levels) : null;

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
          ? t('homeNewLimitReached', { limit: ctx.settings.newPerDay ?? 0 })
          : t('homeNothing');

  const startLabel = reviewedToday > 0 && todayCount > 0 ? t('homeContinue') : t('homeStart');
  const m = homeMascot(goal, todayCount, stats.due, streak);
  // 夜(18時〜翌5時前)のあいさつは Bonsoir と提灯のヨコン
  const hour = new Date().getHours();
  const night = isNightHour(hour);
  // セリフは場面ごとに日替わり。新しい単語の上限で止まっているときは、その上限の案内(下の t)を使う
  const seed = daySeed(today);
  const line = blocked === 'newLimit' ? null : homeLine(m.key, m.pose, stats.overdue, hour, seed, streak.days);
  const mascot = firstTime('welcome')
    ? mascotLine(night ? 'night' : 'greet', t(night ? 'mascotBonsoirFr' : 'mascotHelloFr'), t('mascotWelcome'))
    : line
      ? mascotLine(
          line.pose,
          ...mascotSay(line.scene, seed, {
            count: line.scene === 'dueMany' ? stats.overdue : todayCount,
            limit: ctx.settings.dailyLimit,
            days: line.scene === 'comeback' ? (streak.brokenSince ?? 0) : streak.days,
          }),
        )
      : mascotLine(
        night && m.pose === 'greet' ? 'night' : m.pose,
        t(night && m.fr === 'mascotHelloFr' ? 'mascotBonsoirFr' : m.fr),
        // 新しい単語の上限で止まっているときは、その上限の案内にする
        t(blocked === 'newLimit' && m.key === 'mascotHomeLimit' ? 'mascotHomeNewLimit' : m.key, {
          count: todayCount,
          limit: blocked === 'newLimit' ? (ctx.settings.newPerDay ?? 0) : ctx.settings.dailyLimit,
          n: streak.days,
          next: streak.days + 1,
          days: streak.brokenSince ?? 0,
        }),
      );

  mount(
    ctx.root,
    h(
      'header',
      { class: 'topbar topbar--root' },
      brandLogo(),
      // 開いている単語帳の名前。タップで単語帳の管理(切り替え・追加)へ
      h('a', { class: 'deck-chip', href: '#/decks', 'aria-label': `${t('deckSwitch')}: ${ctx.deck.name}`, 'data-testid': 'deck-switch' }, h('span', { class: 'deck-chip__name' }, ctx.deck.name), h('span', { 'aria-hidden': 'true' }, '▾')),
    ),
    h(
      'main',
      { class: 'content home' },
      ctx.importedCount != null ? h('p', { class: 'notice' }, t('importDone', { count: ctx.importedCount })) : null,
      flash?.fr ? mascotLine('bow', flash.fr, flash.message) : null,
      h(
        'section',
        { class: `hero${goal.achieved ? ' hero--done' : ''}`, 'aria-label': t('homeGoal') },
        h(
          'div',
          { class: 'hero__top' },
          progressRing(goal.done, goal.total),
          h(
            'div',
            { class: 'hero__main' },
            // 目標あり: 「今日の目標 N語・残り」+ 残りの数。達成: 「今日の目標を達成」+ 今日採点した数。目標なし: 従来どおり「今日の復習 0」
            h('div', { class: 'hero__label', 'data-testid': 'home-goal' }, goal.achieved ? t('homeGoalDone') : goal.total > 0 ? t('homeGoalLeft', { total: goal.total }) : t('homeTodayCount')),
            h('div', { class: 'hero__value' }, h('span', { 'data-testid': 'today-count' }, goal.achieved ? goal.done : todayCount), h('span', { class: 'hero__unit' }, t('homeWords'))),
            streakChip(streak),
          ),
        ),
        // 主役は開始ボタン。その下に、回答の方法(○×/入力)と学習の長さ(すべて/10語/20語/5分/10分)の小さな切り替えを1行で置く
        // どちらもタップですぐ保存し、設定画面の同じ項目と同じ値(幅が足りない言語では2行に折り返す)
        // 今日の分が終わって出題できないときは、今日採点した単語をもう一度練習するボタンにする(§6 2g)
        todayCount === 0 && againCount > 0
          ? h('button', { class: 'btn btn--hero', type: 'button', 'data-testid': 'home-again', onclick: () => ctx.navigate('#/study/again') }, t('homeAgain', { count: againCount }))
          : h('button', { class: 'btn btn--hero', type: 'button', 'data-testid': 'home-start', disabled: todayCount === 0, onclick: () => ctx.navigate('#/study') }, startLabel),
        note ? h('p', { class: 'hero__note', 'data-testid': 'home-note' }, note) : null,
        h('div', { class: 'hero__opts' }, answerModeSwitch(ctx, 'mini', 'home-answer-mode'), sessionLengthSwitch(ctx, 'home-session-length')),
      ),
      // ヨコンは1画面に1回だけ(お礼のおじぎを出したときは、いつものひとことを出さない)
      // バックアップの案内が出ている日は、ヨコンのひとことを書き出しの催促にする(案内の帯にはヨコンを出さない)
      flash?.fr ? null : nudge ? mascotLine('alert', ...mascotSay('backupRemind', seed)) : mascot,
      nudge,
      h(
        'section',
        { class: 'stats stats--3' },
        stat(t('homeOverdue'), stats.overdue, 'overdue-count'),
        stat(t('homeMastered'), stats.mastered, 'mastered-count'),
        stat(t('homeTotal'), stats.total, 'total-count'),
      ),
      pace
        ? h('ul', { class: 'card link-list' }, h('li', null, h('a', { href: '#/pace', 'data-testid': 'home-pace' }, paceSummary(pace))))
        : null,
      // 習得済みの見直し・苦手な単語の練習(今日の復習とは別枠)。それぞれ1語以上あるときだけ、横に並ぶタイルで出す
      stats.mastered > 0 || weakCount > 0
        ? h(
            'div',
            { class: 'tiles' },
            stats.mastered > 0 ? tile(t('homeTileMastered'), stats.mastered, 'review-mastered', () => ctx.navigate('#/study/mastered')) : null,
            weakCount > 0 ? tile(t('homeTileWeak'), weakCount, 'practice-weak', () => ctx.navigate('#/study/weak')) : null,
          )
        : null,
      h('h2', null, t('homeChapters')),
      h(
        'ul',
        { class: 'chapters group' },
        progress.map((p) =>          {
            const name = p.chapterId ? (names.get(p.chapterId)?.name ?? p.chapterId) : t('noChapter');
            // タップで、その章に絞り込んだ単語一覧を開く
            const open = () => {
              showListChapter(p.chapterId ?? 'none');
              ctx.navigate('#/list');
            };
            return h(
              'li',
              { class: 'chapter chapter--link' },
              h(
                'button',
                { type: 'button', class: 'chapter__btn', 'data-testid': 'home-chapter', 'aria-label': t('homeChapterOpen', { name }), onclick: open },
                h(
                  'span',
                  { class: 'chapter__head' },
                  h('span', { class: 'chapter__name' }, name),
                  h('span', { class: 'chapter__line muted' }, t('homeChapterLine', { mastered: p.mastered, total: p.total, due: p.due })),
                ),
                h('span', { class: 'bar' }, h('span', { class: 'bar__fill', style: `width:${p.total ? Math.round((p.mastered / p.total) * 100) : 0}%` })),
              ),
            );
          },
        ),
      ),
    ),
    tabBar('home'),
  );
  // 取り込み完了のお知らせは最初の表示だけ
  ctx.importedCount = null;
}
