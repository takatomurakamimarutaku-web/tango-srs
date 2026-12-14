// 学習履歴と統計の画面(#/stats)。
import { dailyCounts, isLogCorrect, levelDistribution, recentLogs, summarize, weakWords, type Accuracy, type LevelBucket } from '../core/stats';
import { t } from '../i18n';
import { getDeckLogs, getWords } from '../db/repo';
import { weakPracticeWords } from '../core/weak';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { tabBar } from './tabbar';
import { formatBuildTime } from './version';
import { daySeed, statsLine } from '../core/mascot';
import { mascotSay } from '../i18n/mascotLines';
import { mascotLine } from './mascot';

const DAILY_DAYS = 14;
const WEAK_LIMIT = 10;
const RECENT_LIMIT = 30;

function rateTile(label: string, a: Accuracy, testId: string) {
  return h(
    'div',
    { class: 'stat', 'data-testid': testId },
    h('div', { class: 'stat__value' }, a.rate == null ? t('statsRateNone') : `${a.rate}%`),
    h('div', { class: 'stat__label' }, label),
    a.reviews ? h('div', { class: 'stat__sub muted' }, t('statsRateDetail', { correct: a.correct, reviews: a.reviews })) : null,
  );
}

function levelLabel(key: LevelBucket['key']): string {
  return key === 'new' ? t('listLevelNew') : key === 'mastered' ? t('listMastered') : t('listLevelN', { level: key });
}

function progressLabel(level: number | null, mastered: boolean): string {
  return mastered ? t('listMastered') : level == null ? t('listLevelNew') : String(level);
}

export async function renderStats(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const [words, logs] = await Promise.all([getWords(ctx.db, ctx.deckId), getDeckLogs(ctx.db, ctx.deckId)]);
  const header = h('header', { class: 'topbar topbar--root' }, h('h1', null, t('statsTitle')));

  // ヨコンのひとこと(1画面に1回。日替わり)。数字は画面が見せるので、感想だけを言う
  const yokon = (state: Parameters<typeof statsLine>[0]) => {
    const line = statsLine(state, daySeed(today));
    const el = mascotLine(line.pose, ...mascotSay(line.scene, daySeed(today), { days: state.streak }));
    el.classList.add('mascot--tip');
    return el;
  };

  const levels = levelDistribution(words, ctx.settings.levels);
  const maxLevel = Math.max(1, ...levels.map((b) => b.count));
  const levelSection = h(
    'ul',
    { class: 'level-dist card', 'data-testid': 'stats-levels' },
    levels.map((b) =>
      h(
        'li',
        { class: 'level-dist__row' },
        h('span', { class: 'level-dist__label' }, levelLabel(b.key)),
        h('span', { class: 'level-dist__track' }, h('span', { class: 'level-dist__fill', style: `width:${Math.round((b.count / maxLevel) * 100)}%` })),
        h('span', { class: 'level-dist__count' }, b.count),
      ),
    ),
  );

  if (logs.length === 0) {
    mount(ctx.root, header, h('main', { class: 'content' }, yokon({ reviews: 0, streak: 0, weekReviews: 0, weekRate: null }), h('p', { class: 'notice', 'data-testid': 'stats-empty' }, t('statsEmpty')), h('h2', null, t('statsLevels')), levelSection), tabBar('stats'));
    return;
  }

  const s = summarize(logs, today);
  const daily = dailyCounts(logs, today, DAILY_DAYS);
  const maxDaily = Math.max(1, ...daily.map((d) => d.reviews));
  const chart = h(
    'div',
    { class: 'daily card', 'data-testid': 'stats-daily' },
    h(
      'div',
      { class: 'daily__bars' },
      daily.map((d) => {
        const wrong = d.reviews - d.correct;
        return h(
          'div',
          { class: 'daily__col', role: 'img', 'aria-label': t('statsDailyAria', { day: d.day, reviews: d.reviews, correct: d.correct }) },
          h('div', { class: 'daily__num' }, d.reviews || ''),
          h(
            'div',
            { class: 'daily__stack', style: `height:${Math.round((d.reviews / maxDaily) * 100)}%` },
            wrong ? h('div', { class: 'daily__ng', style: `flex:${wrong}` }) : null,
            d.correct ? h('div', { class: 'daily__ok', style: `flex:${d.correct}` }) : null,
          ),
          h('div', { class: 'daily__day muted' }, d.day === today ? t('statsDailyToday') : String(Number(d.day.slice(8)))),
        );
      }),
    ),
    h(
      'p',
      { class: 'daily__legend muted' },
      h('span', { class: 'daily__key daily__key--ok' }, '■'),
      ` ${t('statsLegendOk')}  `,
      h('span', { class: 'daily__key daily__key--ng' }, '■'),
      ` ${t('statsLegendNg')} (${t('statsLegendNote')})`,
    ),
  );

  const weak = weakWords(logs, words, WEAK_LIMIT);
  const weakPracticeCount = weakPracticeWords(logs, words).length;
  const byId = new Map(words.map((w) => [w.id, w]));
  const recent = recentLogs(logs, RECENT_LIMIT);

  mount(
    ctx.root,
    header,
    h(
      'main',
      { class: 'content' },
      h(
        'section',
        { class: 'stats' },
        h('div', { class: 'stat stat--hero', 'data-testid': 'stats-streak' }, h('div', { class: 'stat__value' }, t('statsStreakValue', { n: s.streak })), h('div', { class: 'stat__label' }, t('statsStreak'))),
        rateTile(t('statsRate7'), s.last7, 'stats-rate7'),
        rateTile(t('statsRate30'), s.last30, 'stats-rate30'),
      ),
      yokon({ reviews: s.all.reviews, streak: s.streak, weekReviews: s.last7.reviews, weekRate: s.last7.rate }),
      h('p', { class: 'muted stats-totals', 'data-testid': 'stats-totals' }, t('statsTotals', { reviews: s.all.reviews, words: s.wordsStudied, days: s.studyDays, first: s.firstDay ?? '' }), ` · ${t('statsRateAll')} ${s.all.rate ?? t('statsRateNone')}%`),
      h('h2', null, t('statsDaily')),
      chart,
      h('h2', null, t('statsLevels')),
      levelSection,
      h('h2', null, t('statsWeak')),
      weakPracticeCount > 0
        ? h('button', { class: 'btn btn--sub', type: 'button', 'data-testid': 'stats-practice-weak', onclick: () => ctx.navigate('#/study/weak') }, `${t('statsWeakPractice')}(${weakPracticeCount})`)
        : null,
      weak.length === 0
        ? h('p', { class: 'muted' }, t('statsWeakNone'))
        : h(
            'ul',
            { class: 'list words group', 'data-testid': 'stats-weak' },
            weak.map((x) =>
              h(
                'li',
                { class: 'word-item' },
                h(
                  'a',
                  { class: 'word-item__link', href: `#/word/${encodeURIComponent(x.word.id)}` },
                  h('div', { class: 'word-item__word' }, x.word.word),
                  h('div', { class: 'word-item__sub muted' }, [x.word.reading, x.word.meaning].filter(Boolean).join(' · ')),
                  h('div', { class: 'badges' }, h('span', { class: 'badge badge--ng' }, t('statsWeakLine', { wrong: x.wrong, reviews: x.reviews })), h('span', { class: 'badge badge--plain' }, levelLabel(x.word.mastered ? 'mastered' : (x.word.level ?? 'new')))),
                ),
              ),
            ),
          ),
      h('h2', null, t('statsRecent')),
      h(
        'ul',
        { class: 'list recent group', 'data-testid': 'stats-recent' },
        recent.map((l) => {
          const w = byId.get(l.wordId);
          const ok = isLogCorrect(l);
          return h(
            'li',
            { class: 'recent__row' },
            h('span', { class: `recent__mark ${ok ? 'is-ok' : 'is-ng'}` }, ok ? '○' : '×'),
            h('span', { class: 'recent__word' }, w ? w.word : t('statsDeletedWord')),
            h(
              'span',
              { class: 'recent__meta muted' },
              `${formatBuildTime(l.reviewedAt).slice(5)} · ${t('statsLevelUp', { from: progressLabel(l.levelBefore, false), to: progressLabel(l.levelAfter, l.masteredAfter) })}${l.manualLevel ? ` ${t('statsManualLevel')}` : ''}`,
            ),
          );
        }),
      ),
    ),
    tabBar('stats'),
  );
}
