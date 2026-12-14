// 学習画面: カード表示 → ヒント → 答えを見る → 読み・意味を ○/× で採点 → 次へ → 結果のまとめ
// 「次へ」の後でも「1つ前を取り消す」で直前の採点を取り消し、そのカードの採点画面に戻れる(何回でも1つずつ戻れる)
import { applyAnswer, hasReading, isAnswerCorrect, maskHint, remainingQuota, selectDueWords, splitFocus } from '../core/srs';
import type { Word } from '../core/types';
import { t } from '../i18n';
import { countReviewedOn, getChapters, getWords, saveReview, undoReview } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { poseForTier, resultTier, type ResultTier } from '../core/mascot';
import { firstTime, mascotLine, updateMascot } from './mascot';
import { speechText } from '../core/speech';
import { speak, speakButton, stopSpeaking } from './speech';

/** 1回の採点。取り消し用に、学習履歴の id と採点したときのカードの状態も持つ。 */
type Result = { before: Word; after: Word; correct: boolean; logId: string; card: CardState };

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

function gradeRow(label: string, answer: string, value: boolean | null, onSet: (v: boolean) => void, testId: string, answerClass = '', speaker: HTMLElement | null = null): HTMLElement {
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
  const results: Result[] = [];
  let index = 0;
  let card = freshCard();
  const opts = { levels: ctx.settings.levels, onWrong: ctx.settings.onWrong };
  let undoing = false;
  /** 取り消した直後のカードに案内を出す */
  let justUndone = false;

  const header = (right: string | null) =>
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/', onclick: () => stopSpeaking() }, `‹ ${t('studyQuit')}`), right ? h('div', { class: 'topbar__right', 'data-testid': 'progress' }, right) : null);

  const next = async () => {
    const w = queue[index];
    const needReading = hasReading(w);
    if (card.meaningOk == null || (needReading && card.readingOk == null) || card.saving) return;
    card.saving = true;
    draw();
    const { word: after, log } = applyAnswer(w, needReading ? card.readingOk : null, card.meaningOk, ctx.today(), new Date().toISOString(), opts);
    let logId: string;
    try {
      logId = (await saveReview(ctx.db, after, log)).id;
    } catch (err) {
      card.saving = false;
      draw();
      throw err;
    }
    results.push({ before: w, after, correct: isAnswerCorrect(log.readingOk, log.meaningOk), logId, card: { ...card, saving: false } });
    stopSpeaking();
    index++;
    card = freshCard();
    justUndone = false;
    draw();
  };

  /** 直前の採点を取り消す: 単語を採点前に戻して履歴を消し、そのカードを採点したときの状態で開き直す。 */
  const undo = async () => {
    const last = results[results.length - 1];
    if (!last || undoing || card.saving) return;
    undoing = true;
    try {
      await undoReview(ctx.db, last.before, last.logId);
    } finally {
      undoing = false;
    }
    results.pop();
    stopSpeaking();
    index--;
    card = { ...last.card, saving: false };
    justUndone = true;
    draw();
  };

  const undoButton = (label: string) =>
    h('button', { class: 'btn', type: 'button', onclick: (ev: Event) => { ev.stopPropagation(); void undo(); }, 'data-testid': 'undo' }, label);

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
    const undoLast = () => {
      timers.forEach((id) => clearTimeout(id));
      void undo();
    };
    mount(
      ctx.root,
      header(null),
      main,
      h(
        'footer',
        { class: 'actions row' },
        h('button', { class: 'btn', type: 'button', onclick: undoLast, 'data-testid': 'undo' }, t('studyUndoLast')),
        h('button', { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('#/') }, t('resultHome')),
      ),
    );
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

    const body = h(
      'section',
      { class: 'card study-card' },
      h('div', { class: 'card__chapter muted' }, w.chapterId ? (chapterName.get(w.chapterId) ?? '') : ''),
      headword(w),
      // 見出し語の読み上げは読みの答えになるので、答えを見たあとだけ出す
      card.revealed ? speakRow(speakButton(speechText(w, 'ja-JP'), 'ja-JP', 'speak-ja')) : null,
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
            gradeRow(t('studyMeaning'), w.meaning, card.meaningOk, (v) => { card.meaningOk = v; draw(); }, 'grade-meaning', 'grade__answer--fr', speakButton(speechText(w, 'fr-FR'), 'fr-FR', 'speak-fr')),
          )
        : null,
    );

    const footer = card.revealed
      ? h(
          'footer',
          { class: 'actions' },
          justUndone ? h('p', { class: 'center muted small', 'data-testid': 'undone' }, t('studyUndone')) : !graded ? h('p', { class: 'center muted small' }, t('studyGradeFirst')) : null,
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
    // 1つ前のカードがあれば、カードの上に取り消しボタンを出す(取り消した直後は同じカードに戻っているので、さらに前へ戻れる)
    const prev = results[results.length - 1];
    const undoRow = prev ? h('div', { class: 'undo-row' }, h('span', { class: 'undo-row__word muted small' }, t('studyUndoPrev', { word: prev.before.word })), undoButton(t('studyUndo'))) : null;
    mount(ctx.root, header(t('studyProgress', { current: index + 1, total: queue.length })), h('main', { class: 'content' }, tip, undoRow, body), footer);
  };

  draw();
}
