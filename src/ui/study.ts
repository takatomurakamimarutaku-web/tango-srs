// 学習画面: カード表示 → ヒント → 答えを見る → 読み・意味を ○/× で採点 → 次へ → 結果のまとめ
// mode='mastered'(#/study/mastered)は習得済みの見直し: 語数を選ぶ → 同じカードで採点(applyMasteredReview)
// 入力式(settings.answerMode='typed')では「答えを見る」の代わりに読み・意味を入力して「答え合わせ」。判定は ○/× の初期値になり、手で直せる
import { applyAnswer, applyMasteredReview, hasReading, isAnswerCorrect, maskHint, masteredSessionSizes, remainingQuota, selectDueWords, selectMasteredWords } from '../core/srs';
import { showFuriganaOnCard } from '../core/furigana';
import { headwordContent } from './ruby';
import type { Word } from '../core/types';
import { t } from '../i18n';
import { countReviewedOn, getChapters, getWords, saveReview } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { poseForTier, resultTier, type ResultTier } from '../core/mascot';
import { firstTime, mascotLine, updateMascot } from './mascot';
import { speechText } from '../core/speech';
import { speak, speakButton, stopSpeaking } from './speech';
import { judgeMeaning, judgeReading, verdictToOk, type TypedVerdict } from '../core/typedAnswer';

type Result = { before: Word; after: Word; correct: boolean };

type CardState = {
  revealed: boolean;
  hint: boolean;
  readingOk: boolean | null;
  meaningOk: boolean | null;
  saving: boolean;
  /** 入力式のときの入力値と判定 */
  readingInput: string;
  meaningInput: string;
  readingVerdict: TypedVerdict | null;
  meaningVerdict: TypedVerdict | null;
};

const freshCard = (): CardState => ({
  revealed: false,
  hint: false,
  readingOk: null,
  meaningOk: null,
  saving: false,
  readingInput: '',
  meaningInput: '',
  readingVerdict: null,
  meaningVerdict: null,
});

type Typed = { input: string; verdict: TypedVerdict };

const VERDICT_KEY = {
  exact: 'verdictExact',
  accent: 'verdictAccent',
  close: 'verdictClose',
  wrong: 'verdictWrong',
} as const;

function typedLine(typed: Typed): HTMLElement {
  return h(
    'div',
    { class: `typed typed--${typed.verdict}`, 'data-verdict': typed.verdict },
    h('div', { class: 'typed__input' }, h('span', { class: 'muted' }, `${t('studyYourAnswer')}: `), typed.input.trim() || t('studyNoInput')),
    h('div', { class: 'typed__verdict' }, t(VERDICT_KEY[typed.verdict])),
  );
}

function typedField(id: string, label: string, placeholder: string, value: string, lang: string, enterkeyhint: string, onInput: (v: string) => void, onEnter: () => void): HTMLElement {
  const input = h('input', {
    id,
    class: 'field__input typed-input',
    type: 'text',
    lang,
    placeholder,
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint,
    'data-testid': id,
  });
  input.value = value;
  input.addEventListener('input', () => onInput(input.value));
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) {
      ev.preventDefault();
      onEnter();
    }
  });
  return h('div', { class: 'field' }, h('label', { class: 'field__label muted', for: id }, label), input);
}

function headword(w: Word, withFurigana: boolean): HTMLElement {
  return h('div', { class: 'card__word', 'data-testid': 'headword' }, ...headwordContent(w, withFurigana, 'card__focus-alt'));
}

function gradeRow(label: string, answer: string, value: boolean | null, onSet: (v: boolean) => void, testId: string, answerClass = '', speaker: HTMLElement | null = null, typed: Typed | null = null): HTMLElement {
  return h(
    'div',
    { class: 'grade', 'data-testid': testId },
    h('div', { class: 'grade__text' }, h('div', { class: 'grade__label muted' }, label), h('div', { class: 'grade__answer-row' }, h('div', { class: `grade__answer${answerClass ? ` ${answerClass}` : ''}` }, answer), speaker), typed ? typedLine(typed) : null),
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

export type StudyMode = 'due' | 'mastered';

export async function renderStudy(ctx: AppContext, mode: StudyMode = 'due'): Promise<void> {
  const isMastered = mode === 'mastered';
  let showHintTip: boolean | null = null;
  const today = ctx.today();
  const [words, chapters, reviewedToday] = await Promise.all([getWords(ctx.db), getChapters(ctx.db), countReviewedOn(ctx.db, today)]);
  const chapterName = new Map(chapters.map((c) => [c.id, c.name]));
  const masteredCount = words.filter((w) => w.mastered).length;
  // 見直しは語数を選んでから出題する(選ぶまでは null)
  let queue: Word[] | null = isMastered ? null : selectDueWords(words, today, remainingQuota(ctx.settings.dailyLimit, reviewedToday));
  const results: Result[] = [];
  let index = 0;
  let card = freshCard();
  const opts = { levels: ctx.settings.levels, onWrong: ctx.settings.onWrong };

  const header = (right: string | null) =>
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/', onclick: () => stopSpeaking() }, `‹ ${t('studyQuit')}`), right ? h('div', { class: 'topbar__right', 'data-testid': 'progress' }, right) : null);

  const next = async () => {
    if (!queue) return;
    const w = queue[index];
    const needReading = hasReading(w);
    if (card.meaningOk == null || (needReading && card.readingOk == null) || card.saving) return;
    card.saving = true;
    draw();
    const args = [w, needReading ? card.readingOk : null, card.meaningOk, ctx.today(), new Date().toISOString(), opts] as const;
    const { word: after, log } = isMastered ? applyMasteredReview(...args) : applyAnswer(...args);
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
    // 見直しでは ×=習得済みを外して復習に戻した数
    const backToReview = results.filter((r) => r.before.mastered && !r.after.mastered).length;
    // 結果発表: 「結果発表〜!」→「ドゥルルル…」→ 正解数とヨコンのしぐさ。タップで飛ばせる
    const tier = resultTier(correct, results.length);
    const mascot = mascotLine('normal', '', t('mascotAnnounce'), true);
    const reveal = h(
      'div',
      { class: 'result-reveal', 'data-testid': 'result-reveal' },
      h('p', { class: 'result-score', 'data-testid': 'result-score' }, `${correct} / ${results.length}`),
      h('p', { class: 'result-score__sub muted small' }, isMastered ? t('mascotScoreSubMastered', { back: backToReview }) : t('mascotScoreSub', { mastered: newlyMastered })),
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
          isMastered
            ? h('div', { class: 'stat', 'data-testid': 'result-back' }, h('div', { class: 'stat__value' }, backToReview), h('div', { class: 'stat__label' }, t('resultBackToReview')))
            : h('div', { class: 'stat' }, h('div', { class: 'stat__value' }, newlyMastered), h('div', { class: 'stat__label' }, t('resultNewMastered'))),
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

  const drawChooser = () => {
    const sizes = masteredSessionSizes(masteredCount);
    const start = (n: number) => {
      queue = selectMasteredWords(words, n);
      index = 0;
      card = freshCard();
      draw();
    };
    mount(
      ctx.root,
      header(null),
      h(
        'main',
        { class: 'content', 'data-testid': 'mastered-chooser' },
        h('h1', null, t('masteredTitle')),
        mascotLine('think', t('masteredIntroFr'), t('masteredIntro'), true),
        h('h2', null, t('masteredChoose')),
        h(
          'div',
          { class: 'size-choices' },
          sizes.map((n, i) =>
            h(
              'button',
              { type: 'button', class: `btn${i === sizes.length - 1 ? ' btn--primary' : ''}`, 'data-testid': `mastered-size-${n}`, onclick: () => start(n) },
              i === sizes.length - 1 ? t('masteredSizeAll', { count: n }) : t('masteredSizeN', { count: n }),
            ),
          ),
        ),
        h('p', { class: 'muted small' }, t('masteredNote', { level: ctx.settings.levels[0] })),
      ),
    );
  };

  const draw = () => {
    if (queue === null && masteredCount > 0) {
      drawChooser();
      return;
    }
    if (!queue || queue.length === 0) {
      mount(
        ctx.root,
        header(null),
        h('main', { class: 'content' }, mascotLine('happy', t('mascotOkFr'), isMastered ? t('masteredEmpty') : t('mascotEmpty'), true)),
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
    const typedMode = ctx.settings.answerMode === 'typed';

    const autoSpeakAnswer = () => {
      const fr = speechText(w, 'fr-FR');
      if (ctx.settings.autoSpeak && fr) speak(fr, 'fr-FR');
    };
    const check = () => {
      if (card.revealed) return;
      if (needReading) {
        card.readingVerdict = judgeReading(card.readingInput, w.reading ?? '');
        card.readingOk = verdictToOk(card.readingVerdict);
      }
      card.meaningVerdict = judgeMeaning(card.meaningInput, w.meaning);
      card.meaningOk = verdictToOk(card.meaningVerdict);
      card.revealed = true;
      (document.activeElement as HTMLElement | null)?.blur?.();
      draw();
      autoSpeakAnswer();
    };
    const typedOf = (input: string, verdict: TypedVerdict | null): Typed | null => (typedMode && verdict ? { input, verdict } : null);

    const inputs =
      typedMode && !card.revealed
        ? h(
            'div',
            { class: 'typed-form' },
            needReading
              ? typedField('typed-reading', t('studyTypeReading'), t('studyTypeReadingPh'), card.readingInput, 'ja', 'next', (v) => { card.readingInput = v; }, () => document.getElementById('typed-meaning')?.focus())
              : null,
            typedField('typed-meaning', t('studyTypeMeaning'), t('studyTypeMeaningPh'), card.meaningInput, 'fr', 'done', (v) => { card.meaningInput = v; }, check),
          )
        : null;

    const body = h(
      'section',
      { class: 'card study-card' },
      h('div', { class: 'card__chapter muted' }, w.chapterId ? (chapterName.get(w.chapterId) ?? '') : ''),
      headword(w, showFuriganaOnCard(ctx.settings.furigana, card.revealed)),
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
              ? gradeRow(t('studyReading'), w.reading ?? '', card.readingOk, (v) => { card.readingOk = v; draw(); }, 'grade-reading', '', null, typedOf(card.readingInput, card.readingVerdict))
              : h('div', { class: 'muted small' }, t('studyNoReading')),
            gradeRow(t('studyMeaning'), w.meaning, card.meaningOk, (v) => { card.meaningOk = v; draw(); }, 'grade-meaning', 'grade__answer--fr', speakButton(speechText(w, 'fr-FR'), 'fr-FR', 'speak-fr'), typedOf(card.meaningInput, card.meaningVerdict)),
            typedMode ? h('p', { class: 'muted small' }, t('studyTypedFixHint')) : null,
          )
        : null,
      inputs,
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
          typedMode
            ? h('button', { class: 'btn btn--primary', type: 'button', onclick: check, 'data-testid': 'check' }, t('studyCheck'))
            : h('button', { class: 'btn btn--primary', type: 'button', onclick: () => {
                card.revealed = true;
                draw();
                // タップの処理の中で読む(iPhone は操作なしの読み上げを止めるため)
                autoSpeakAnswer();
              }, 'data-testid': 'reveal' }, t('studyShowAnswer')),
        );

    // ヒントの案内は初回の1回だけ(学習カードの画面でヨコンを出すのはここだけ)
    if (showHintTip === null) showHintTip = firstTime('hint');
    const tip = showHintTip && index === 0 && !card.revealed && !card.hint ? mascotTip('think', t('mascotHintFr'), t('mascotHintTip')) : null;
    const progress = t(isMastered ? 'studyProgressMastered' : 'studyProgress', { current: index + 1, total: queue.length });
    mount(ctx.root, header(progress), h('main', { class: 'content' }, tip, body), footer);
  };

  draw();
}
