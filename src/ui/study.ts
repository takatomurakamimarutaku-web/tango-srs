// 学習画面: カード表示 → ヒント → 答えを見る → 読み・意味を ○/× で採点 → 次へ → 結果のまとめ
import { applyAnswer, hasReading, isAnswerCorrect, maskHint, remainingQuota, selectDueWords, splitFocus } from '../core/srs';
import type { CardDirection, Word } from '../core/types';
import { directionsFor } from '../core/direction';
import { t } from '../i18n';
import { countReviewedOn, getChapters, getWords, saveReview } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { poseForTier, resultTier, type ResultTier } from '../core/mascot';
import { firstTime, mascotLine, updateMascot } from './mascot';
import { speechText } from '../core/speech';
import { speak, speakButton, stopSpeaking } from './speech';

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

/** フランス語→日本語のときの見出し(フランス語の意味) */
function frHeadword(w: Word): HTMLElement {
  return h('div', { class: 'card__word card__word--fr', 'data-testid': 'headword' }, w.meaning);
}

/** 答え欄の日本語(focus を強調) */
function jaAnswer(w: Word): (string | HTMLElement)[] {
  const parts = splitFocus(w.word, w.focus);
  return parts ? [parts.before, h('mark', null, parts.focus), parts.after] : [w.word];
}

function gradeRow(label: string, answer: string | (string | HTMLElement)[], value: boolean | null, onSet: (v: boolean) => void, testId: string, answerClass = '', speaker: HTMLElement | null = null): HTMLElement {
  return h(
    'div',
    { class: 'grade', 'data-testid': testId },
    h('div', { class: 'grade__text' }, h('div', { class: 'grade__label muted' }, label), h('div', { class: 'grade__answer-row' }, h('div', { class: `grade__answer${answerClass ? ` ${answerClass}` : ''}` }, answer), speaker)),
    h(
      'div',
      { class: 'grade__btns' },
      h('button', { type: 'button', class: `btn btn--grade ok${value === true ? ' is-on' : ''}`, 'aria-pressed': String(value === true), onclick: () => onSet(true) }, t('studyCorrect')),
      h('button', { type: 'button', class: `btn btn--grade ng${value === false ? ' is-on' : ''}`, 'aria-pressed': String(value === false), onclick: () => onSet(false) }, t('studyWrong')),
    ),
  );
}

const speakRow = (btn: HTMLElement | null) => (btn ? h('div', { class: 'card__speak' }, btn) : null);

function resultLine(tier: ResultTier): [string, string] {
  if (tier === 'perfect') return [t('mascotPerfectFr'), t('mascotPerfect')];
  if (tier === 'good') return [t('mascotGoodFr'), t('mascotGood')];
  if (tier === 'ok') return [t('mascotOkTierFr'), t('mascotOkTier')];
  return [t('mascotOkFr'), t('mascotLow')];
}

function mascotTip(...args: Parameters<typeof mascotLine>): HTMLElement {
  const el = mascotLine(...args);
  el.classList.add('mascot--tip');
  return el;
}

export async function renderStudy(ctx: AppContext): Promise<void> {
  let showHintTip: boolean | null = null;
  const today = ctx.today();
  const [words, chapters, reviewedToday] = await Promise.all([getWords(ctx.db), getChapters(ctx.db), countReviewedOn(ctx.db, today)]);
  const chapterName = new Map(chapters.map((c) => [c.id, c.name]));
  const queue = selectDueWords(words, today, remainingQuota(ctx.settings.dailyLimit, reviewedToday));
  // 出題方向はカードごとに最初に決めておく(描き直しても変わらない)
  const directions: CardDirection[] = directionsFor(ctx.settings.studyDirection, queue.length);
  const results: Result[] = [];
  let index = 0;
  let card = freshCard();
  const opts = { levels: ctx.settings.levels, onWrong: ctx.settings.onWrong };

  const header = (right: string | null) =>
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/', onclick: () => stopSpeaking() }, `‹ ${t('studyQuit')}`), right ? h('div', { class: 'topbar__right', 'data-testid': 'progress' }, right) : null);

  const next = async () => {
    const w = queue[index];
    const needReading = hasReading(w);
    if (card.meaningOk == null || (needReading && card.readingOk == null) || card.saving) return;
    card.saving = true;
    draw();
    const applied = applyAnswer(w, needReading ? card.readingOk : null, card.meaningOk, ctx.today(), new Date().toISOString(), opts);
    const after = applied.word;
    const log = { ...applied.log, direction: directions[index] };
    try {
      await saveReview(ctx.db, after, log);
    } catch (err) {
      card.saving = false;
      draw();
      throw err;
    }
    results.push({ before: w, after, correct: isAnswerCorrect(log.readingOk, log.meaningOk) });
    stopSpeaking();
    index++;
    card = freshCard();
    draw();
  };

  const drawSummary = () => {
    const correct = results.filter((r) => r.correct).length;
    const newlyMastered = results.filter((r) => r.after.mastered && !r.before.mastered).length;
    const wrong = results.filter((r) => !r.correct);
    // 結果発表: 「結果発表〜!」→「ドゥルルル…」→ 正解数とヨコンのしぐさ。タップで飛ばせる
    const tier = resultTier(correct, results.length);
    const mascot = mascotLine('normal', '', t('mascotAnnounce'), true);
    const reveal = h(
      'div',
      { class: 'result-reveal', 'data-testid': 'result-reveal' },
      h('p', { class: 'result-score', 'data-testid': 'result-score' }, `${correct} / ${results.length}`),
      h('p', { class: 'result-score__sub muted small' }, t('mascotScoreSub', { mastered: newlyMastered })),
    );
    const timers: number[] = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach((id) => clearTimeout(id));
      updateMascot(mascot, poseForTier(tier), ...resultLine(tier));
      reveal.classList.add('is-on');
      rest.classList.add('is-on');
      main.classList.remove('result-skip');
    };
    const rest = h(
      'div',
      { class: 'result-reveal' },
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
    );
    const main = h(
      'main',
      { class: 'content result-skip', 'data-testid': 'summary', 'data-tier': tier, onclick: finish, 'aria-label': t('mascotTapSkip') },
      h('h1', null, t('resultTitle')),
      mascot,
      reveal,
      rest,
    );
    mount(ctx.root, header(null), main, h('footer', { class: 'actions' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('#/') }, t('resultHome'))));
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      finish();
    } else {
      timers.push(window.setTimeout(() => { if (!done) updateMascot(mascot, 'normal', '', t('mascotDrum')); }, 600));
      timers.push(window.setTimeout(finish, 1500));
    }
  };

  const draw = () => {
    if (queue.length === 0) {
      mount(
        ctx.root,
        header(null),
        h('main', { class: 'content' }, mascotLine('happy', t('mascotOkFr'), t('mascotEmpty'), true)),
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

    const frJa = directions[index] === 'frJa';
    // 日本語→フランス語: 見出し=日本語、答え=読み・意味(フランス語)
    // フランス語→日本語: 見出し=フランス語、答え=日本語・読み。採点の「意味」は日本語を答えられたかに使う
    const readingRow = needReading
      ? gradeRow(t('studyReading'), w.reading ?? '', card.readingOk, (v) => { card.readingOk = v; draw(); }, 'grade-reading')
      : h('div', { class: 'muted small' }, t('studyNoReading'));
    const body = h(
      'section',
      { class: 'card study-card', 'data-direction': directions[index] },
      h(
        'div',
        { class: 'card__chapter muted' },
        h('span', null, w.chapterId ? (chapterName.get(w.chapterId) ?? '') : ''),
        h('span', { class: 'card__dir', 'data-testid': 'card-direction' }, frJa ? t('dirFrJa') : t('dirJaFr')),
      ),
      frJa ? frHeadword(w) : headword(w),
      // 日本語→フランス語: 見出し語の読み上げは読みの答えになるので、答えを見たあとだけ出す
      // フランス語→日本語: 見出しのフランス語はいつでも読み上げられる(答えは分からない)
      frJa ? speakRow(speakButton(speechText(w, 'fr-FR'), 'fr-FR', 'speak-fr')) : card.revealed ? speakRow(speakButton(speechText(w, 'ja-JP'), 'ja-JP', 'speak-ja')) : null,
      card.hint && !card.revealed
        ? h(
            'div',
            { class: 'hint', 'data-testid': 'hint' },
            frJa ? h('div', null, h('span', { class: 'muted' }, `${t('studyJapanese')}: `), maskHint(w.word)) : null,
            needReading ? h('div', null, h('span', { class: 'muted' }, `${t('studyHintReading')}: `), maskHint(w.reading)) : null,
            frJa ? null : h('div', null, h('span', { class: 'muted' }, `${t('studyHintMeaning')}: `), maskHint(w.meaning)),
          )
        : null,
      card.revealed
        ? h(
            'div',
            { class: 'answers' },
            frJa
              ? [
                  gradeRow(t('studyJapanese'), jaAnswer(w), card.meaningOk, (v) => { card.meaningOk = v; draw(); }, 'grade-meaning', 'grade__answer--ja', speakButton(speechText(w, 'ja-JP'), 'ja-JP', 'speak-ja')),
                  readingRow,
                ]
              : [
                  readingRow,
                  gradeRow(t('studyMeaning'), w.meaning, card.meaningOk, (v) => { card.meaningOk = v; draw(); }, 'grade-meaning', 'grade__answer--fr', speakButton(speechText(w, 'fr-FR'), 'fr-FR', 'speak-fr')),
                ],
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
          h('button', { class: 'btn btn--primary', type: 'button', onclick: () => {
            card.revealed = true;
            draw();
            // タップの処理の中で読む(iPhone は操作なしの読み上げを止めるため)
            const fr = speechText(w, 'fr-FR');
            if (ctx.settings.autoSpeak && fr) speak(fr, 'fr-FR');
          }, 'data-testid': 'reveal' }, t('studyShowAnswer')),
        );

    // ヒントの案内は初回の1回だけ(学習カードの画面でヨコンを出すのはここだけ)
    if (showHintTip === null) showHintTip = firstTime('hint');
    const tip = showHintTip && index === 0 && !card.revealed && !card.hint ? mascotTip('think', t('mascotHintFr'), t('mascotHintTip')) : null;
    mount(ctx.root, header(t('studyProgress', { current: index + 1, total: queue.length })), h('main', { class: 'content' }, tip, body), footer);
  };

  draw();
}
