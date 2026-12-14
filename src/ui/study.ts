// 学習画面: カード表示 → ヒント → 答えを見る → 読み・意味を ○/× で採点 → 次へ → 結果のまとめ
import { applyAnswer, hasReading, isAnswerCorrect, maskHint, remainingQuota, selectDueWords, splitFocus } from '../core/srs';
import type { Word } from '../core/types';
import { t } from '../i18n';
import { countReviewedOn, getChapters, getWords, saveReview } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { moodForResult } from '../core/mascot';
import { mascotLine } from './mascot';

type Result = { before: Word; after: Word; correct: boolean };

type CardState = {
  revealed: boolean;
  hint: boolean;
  readingOk: boolean | null;
  meaningOk: boolean | null;
  saving: boolean;
};

const freshCard = (): CardState => ({ revealed: false, hint: false, readingOk: null, meaningOk: null, saving: false });

function headword(w: Word): HTMLElement {
  const parts = splitFocus(w.word, w.focus);
  if (!parts) {
    return h('div', { class: 'card__word', 'data-testid': 'headword' }, w.word, w.focus ? h('div', { class: 'card__focus-alt' }, h('mark', null, w.focus)) : null);
  }
  return h('div', { class: 'card__word', 'data-testid': 'headword' }, parts.before, h('mark', null, parts.focus), parts.after);
}

function gradeRow(label: string, answer: string, value: boolean | null, onSet: (v: boolean) => void, testId: string, answerClass = ''): HTMLElement {
  return h(
    'div',
    { class: 'grade', 'data-testid': testId },
    h('div', { class: 'grade__text' }, h('div', { class: 'grade__label muted' }, label), h('div', { class: `grade__answer${answerClass ? ` ${answerClass}` : ''}` }, answer)),
    h(
      'div',
      { class: 'grade__btns' },
      h('button', { type: 'button', class: `btn btn--grade ok${value === true ? ' is-on' : ''}`, 'aria-pressed': String(value === true), onclick: () => onSet(true) }, t('studyCorrect')),
      h('button', { type: 'button', class: `btn btn--grade ng${value === false ? ' is-on' : ''}`, 'aria-pressed': String(value === false), onclick: () => onSet(false) }, t('studyWrong')),
    ),
  );
}

export async function renderStudy(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const [words, chapters, reviewedToday] = await Promise.all([getWords(ctx.db), getChapters(ctx.db), countReviewedOn(ctx.db, today)]);
  const chapterName = new Map(chapters.map((c) => [c.id, c.name]));
  const queue = selectDueWords(words, today, remainingQuota(ctx.settings.dailyLimit, reviewedToday));
  const results: Result[] = [];
  let index = 0;
  let card = freshCard();
  const opts = { levels: ctx.settings.levels, onWrong: ctx.settings.onWrong };

  const header = (right: string | null) =>
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/' }, `‹ ${t('studyQuit')}`), right ? h('div', { class: 'topbar__right', 'data-testid': 'progress' }, right) : null);

  const next = async () => {
    const w = queue[index];
    const needReading = hasReading(w);
    if (card.meaningOk == null || (needReading && card.readingOk == null) || card.saving) return;
    card.saving = true;
    draw();
    const { word: after, log } = applyAnswer(w, needReading ? card.readingOk : null, card.meaningOk, ctx.today(), new Date().toISOString(), opts);
    try {
      await saveReview(ctx.db, after, log);
    } catch (err) {
      card.saving = false;
      draw();
      throw err;
    }
    results.push({ before: w, after, correct: isAnswerCorrect(log.readingOk, log.meaningOk) });
    index++;
    card = freshCard();
    draw();
  };

  const drawSummary = () => {
    const correct = results.filter((r) => r.correct).length;
    const newlyMastered = results.filter((r) => r.after.mastered && !r.before.mastered).length;
    const wrong = results.filter((r) => !r.correct);
    mount(
      ctx.root,
      header(null),
      h(
        'main',
        { class: 'content', 'data-testid': 'summary' },
        h('h1', null, t('resultTitle')),
        (() => {
          const mood = moodForResult(correct, results.length);
          if (mood === 'happy') return mascotLine(mood, t('mascotGoodFr'), t('mascotGood'), true);
          return mascotLine(mood, t('mascotOkFr'), mood === 'sad' ? t('mascotSad') : t('mascotOk'), true);
        })(),
        h(
          'section',
          { class: 'stats' },
          h('div', { class: 'stat' }, h('div', { class: 'stat__value' }, results.length), h('div', { class: 'stat__label' }, t('resultTotal'))),
          h('div', { class: 'stat' }, h('div', { class: 'stat__value ok' }, correct), h('div', { class: 'stat__label' }, t('resultCorrect'))),
          h('div', { class: 'stat' }, h('div', { class: 'stat__value ng' }, wrong.length), h('div', { class: 'stat__label' }, t('resultWrong'))),
          h('div', { class: 'stat' }, h('div', { class: 'stat__value' }, newlyMastered), h('div', { class: 'stat__label' }, t('resultNewMastered'))),
        ),
        wrong.length
          ? [
              h('h2', null, t('resultWrongList')),
              h(
                'ul',
                { class: 'list' },
                wrong.map((r) => h('li', null, h('div', null, r.before.word), h('div', { class: 'muted' }, [r.before.reading, r.before.meaning].filter(Boolean).join(' / ')))),
              ),
            ]
          : null,
      ),
      h('footer', { class: 'actions' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('#/') }, t('resultHome'))),
    );
  };

  const draw = () => {
    if (queue.length === 0) {
      mount(
        ctx.root,
        header(null),
        h('main', { class: 'content' }, mascotLine('normal', t('mascotOkFr'), t('mascotEmpty'), true)),
        h('footer', { class: 'actions' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('#/') }, t('resultHome'))),
      );
      return;
    }
    if (index >= queue.length) {
      drawSummary();
      return;
    }
    const w = queue[index];
    const needReading = hasReading(w);
    const graded = card.meaningOk != null && (!needReading || card.readingOk != null);

    const body = h(
      'section',
      { class: 'card study-card' },
      h('div', { class: 'card__chapter muted' }, w.chapterId ? (chapterName.get(w.chapterId) ?? '') : ''),
      headword(w),
      card.hint && !card.revealed
        ? h(
            'div',
            { class: 'hint', 'data-testid': 'hint' },
            needReading ? h('div', null, h('span', { class: 'muted' }, `${t('studyHintReading')}: `), maskHint(w.reading)) : null,
            h('div', null, h('span', { class: 'muted' }, `${t('studyHintMeaning')}: `), maskHint(w.meaning)),
          )
        : null,
      card.revealed
        ? h(
            'div',
            { class: 'answers' },
            needReading
              ? gradeRow(t('studyReading'), w.reading ?? '', card.readingOk, (v) => { card.readingOk = v; draw(); }, 'grade-reading')
              : h('div', { class: 'muted small' }, t('studyNoReading')),
            gradeRow(t('studyMeaning'), w.meaning, card.meaningOk, (v) => { card.meaningOk = v; draw(); }, 'grade-meaning', 'grade__answer--fr'),
          )
        : null,
    );

    const footer = card.revealed
      ? h(
          'footer',
          { class: 'actions' },
          !graded ? h('p', { class: 'center muted small' }, t('studyGradeFirst')) : null,
          h('button', { class: 'btn btn--primary', type: 'button', disabled: !graded || card.saving, onclick: () => void next(), 'data-testid': 'next' }, t('studyNext')),
        )
      : h(
          'footer',
          { class: 'actions row' },
          h('button', { class: 'btn', type: 'button', disabled: card.hint, onclick: () => { card.hint = true; draw(); }, 'data-testid': 'hint-btn' }, t('studyHint')),
          h('button', { class: 'btn btn--primary', type: 'button', onclick: () => { card.revealed = true; draw(); }, 'data-testid': 'reveal' }, t('studyShowAnswer')),
        );

    mount(ctx.root, header(t('studyProgress', { current: index + 1, total: queue.length })), h('main', { class: 'content' }, body), footer);
  };

  draw();
}
