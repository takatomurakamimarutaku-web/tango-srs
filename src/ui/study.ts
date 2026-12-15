// 学習画面: カード表示 → ヒント → 答えを見る → 読み・意味を ○/× で採点 → 次へ → 結果のまとめ
// mode='mastered'(#/study/mastered)は習得済みの見直し: 語数を選ぶ → 同じカードで採点(applyMasteredReview)
// mode='weak'(#/study/weak)は苦手な単語の練習: 語数を選ぶ → 同じカードで採点(applyWeakPractice。練習のみで単語は変えない)
// mode='again'(#/study/again[/all|/wrong])は今日の単語をもう一度: 全部か間違えた単語だけを選ぶ → 同じカードで採点(applyAgainPractice。練習のみ)
// 出題方向(settings.studyDirection)が frJa のカードは、フランス語を見て日本語と読みを答える(採点の「意味」欄=日本語)
// 入力式(settings.answerMode='typed')では「答えを見る」の代わりに読み・意味を入力して「答え合わせ」。判定は ○/× の初期値になり、手で直せる
// 上の小さな切り替えで回答の方法を変えられる。答えを出す前のカードはすぐ切り替わり、答えを出した後は次のカードから(CardState.typed)
// 「次へ」の後でも「↶ 取り消す」で直前の採点を取り消し、そのカードの採点画面に戻れる(何回でも1つずつ戻れる)
// 答えを見た後の「次のレベル」で、自動のレベル変化の代わりに 1〜15 または習得済みを指定できる(採点と同じ1件の履歴に manualLevel=true で残す)
import { applyAnswer, applyMasteredReview, computeStats, dailyQuota, hasReading, isAnswerCorrect, manualLevels, maskHint, masteredSessionSizes, overrideLevel, selectDueWords, selectMasteredWords, type ManualTarget } from '../core/srs';
import { showFuriganaOnCard } from '../core/furigana';
import { headwordContent } from './ruby';
import type { CardDirection, Word } from '../core/types';
import { directionsFor } from '../core/direction';
import { addDays, diffDays } from '../core/date';
import { langName, meaningExample, readingExample, t } from '../i18n';
import { speechTagOf } from '../core/deck';
import { countTodayOn, getChapters, getDeckLogs, getWords, saveReview, undoReview } from '../db/repo';
import { applyWeakPractice, selectWeakWords, WEAK_GRADUATE_STREAK, weakPracticeWords } from '../core/weak';
import { applyAgainPractice, selectAgainWords, todayAgainWords, type AgainVariant } from '../core/again';
import type { ReviewLog } from '../core/types';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { milestoneReached, resultLineFor, resultTier } from '../core/mascot';
import { mascotSay } from '../i18n/mascotLines';
import { firstTime, mascotLine, updateMascot } from './mascot';
import { speechText } from '../core/speech';
import { speak, speakButton, stopSpeaking } from './speech';
import { isRomajiReading, judgeMeaning, judgeReadingFor, verdictToOk, type TypedVerdict } from '../core/typedAnswer';
import { meaningMask, readingMask, sanitizeRomaji, type MaskCell } from '../core/typedMask';
import { answerModeSwitch } from './answerMode';
import { dictionaryPanel } from './dictionary';
import { frontQuery } from '../core/dictionary';
import { formatRemaining, limitSession, sessionMinutes, sessionRemainingMs, sessionTimeUp, sessionWordCap } from '../core/sessionLength';

/** 1回の採点。取り消し用に、学習履歴の id と採点したときのカードの状態も持つ。 */
type Result = { before: Word; after: Word; correct: boolean; logId: string; card: CardState };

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
  /** 「次のレベル」で指定した値。null = 自動(○×の結果どおり) */
  manualLevel: ManualTarget | null;
  /** 答えを出したときの回答の方法(true = 入力式)。出す前は null で、そのときの設定に従う */
  typed: boolean | null;
  /** 「次のレベル」の選択欄を開いているか(「変更」で開く。手で指定したら開いたまま) */
  levelOpen: boolean;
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
  manualLevel: null,
  levelOpen: false,
  typed: null,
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

/** 入力欄の例(「例: …」)。その言語の例が無ければ空。 */
function examplePh(key: 'studyTypeMeaningPh' | 'studyTypeReadingFreePh', example: string | null): string {
  return example ? t(key, { example }) : '';
}

const MASK_CHAR: Record<MaskCell, string> = { ok: '○', ng: '×', empty: '・', over: '×', gap: '' };

/** 入力中の表示(答えの文字数ぶんの・と、位置ごとの ○×)を描き直す。入力欄は作り直さない(iPhone でフォーカスが外れないように) */
function paintMask(el: HTMLElement, cells: readonly MaskCell[]): void {
  el.replaceChildren(...cells.map((c) => h('span', { class: `mask__cell mask__cell--${c}` }, MASK_CHAR[c])));
  el.setAttribute('aria-label', `${t('studyMaskLabel')}: ${cells.filter((c) => c === 'ok').length} / ${cells.filter((c) => c !== 'gap' && c !== 'over').length}`);
}

type TypedFieldOpts = {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  lang: string;
  enterkeyhint: string;
  /** 読み(日本語)の欄: ローマ字だけを受け付ける */
  romajiOnly: boolean;
  /** 入力中の表示。null なら出さない */
  mask: ((input: string) => MaskCell[]) | null;
  onInput: (v: string) => void;
  onEnter: () => void;
};

function typedField(o: TypedFieldOpts): HTMLElement {
  const input = h('input', {
    id: o.id,
    class: 'field__input typed-input',
    type: 'text',
    lang: o.lang,
    placeholder: o.placeholder,
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: o.enterkeyhint,
    // ローマ字の欄: 英字のキーボードを出しやすくする(iPhone ではヒント。日本語キーボードに切り替えて入れた文字は下で取り除く)
    ...(o.romajiOnly ? { inputmode: 'email' } : {}),
    'data-testid': o.id,
  });
  input.value = o.value;
  const maskEl = o.mask ? h('div', { class: 'mask', 'data-testid': `${o.id}-mask`, role: 'img' }) : null;
  const note = o.romajiOnly ? h('p', { class: 'typed-note small', 'data-testid': `${o.id}-note`, hidden: true }, t('studyRomajiOnly')) : null;
  let composing = false;
  const update = () => {
    if (o.romajiOnly && !composing) {
      const r = sanitizeRomaji(input.value);
      if (r.value !== input.value) {
        // かな・漢字を取り除く。カーソルは末尾へ
        input.value = r.value;
      }
      if (note && r.removed) note.hidden = false;
    }
    if (composing) return; // 変換中は表示をそのままにする
    o.onInput(input.value);
    if (maskEl && o.mask) paintMask(maskEl, o.mask(input.value));
  };
  // 日本語キーボードの変換中(composition)は値を書き換えない。確定したときに取り除く
  input.addEventListener('compositionstart', () => {
    composing = true;
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    update();
  });
  input.addEventListener('input', update);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) {
      ev.preventDefault();
      o.onEnter();
    }
  });
  if (maskEl && o.mask) paintMask(maskEl, o.mask(input.value));
  return h('div', { class: 'field' }, h('label', { class: 'field__label muted', for: o.id }, o.label), input, maskEl, note);
}

function headword(w: Word, withFurigana: boolean): HTMLElement {
  return h('div', { class: 'card__word', 'data-testid': 'headword' }, ...headwordContent(w, withFurigana, 'card__focus-alt'));
}

/** フランス語→日本語のときの見出し(フランス語の意味) */
function frHeadword(w: Word): HTMLElement {
  return h('div', { class: 'card__word card__word--fr', 'data-testid': 'headword' }, w.meaning);
}

function gradeRow(label: string, answer: string | (Node | string | null)[], value: boolean | null, onSet: (v: boolean) => void, testId: string, answerClass = '', speaker: HTMLElement | null = null, typed: Typed | null = null, pop = false): HTMLElement {
  return h(
    'div',
    { class: `grade${pop ? ' is-pop' : ''}`, 'data-testid': testId },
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

function mascotTip(...args: Parameters<typeof mascotLine>): HTMLElement {
  const el = mascotLine(...args);
  el.classList.add('mascot--tip');
  return el;
}

export type StudyMode = 'due' | 'mastered' | 'weak' | 'again';

/** 「今日の単語をもう一度」の選択。全部 / 間違えた単語だけ(N語)。結果の画面と選ぶ画面で使う */
function againChoices(ctx: AppContext, all: number, wrong: number, testId: string, stop: () => void = () => {}): HTMLElement {
  const go = (v: AgainVariant) => (ev: Event) => {
    ev.stopPropagation();
    stop();
    ctx.navigate(`#/study/again/${v}`);
  };
  return h(
    'div',
    { class: 'size-choices', 'data-testid': testId },
    h('button', { type: 'button', class: 'btn btn--primary', 'data-testid': `${testId}-all`, onclick: go('all') }, t('againAll', { count: all })),
    wrong > 0 ? h('button', { type: 'button', class: 'btn', 'data-testid': `${testId}-wrong`, onclick: go('wrong') }, t('againWrong', { count: wrong })) : null,
  );
}

/** 「今日の単語をもう一度」の入口の経路を読む。#/study/again → null(選ぶ画面)、#/study/again/all・/wrong → その選択 */
export function againVariantOf(route: string): AgainVariant | null {
  const m = /^#\/study\/again\/(all|wrong)\b/.exec(route);
  return m ? (m[1] as AgainVariant) : null;
}

export async function renderStudy(ctx: AppContext, mode: StudyMode = 'due', againVariant: AgainVariant | null = null): Promise<void> {
  // 単語帳の言語: 読み上げ・方向の表示・入力欄の言語に使う。ふりがなは表が日本語の単語帳だけ
  const frontName = langName(ctx.deck.front);
  const backName = langName(ctx.deck.back);
  const frontTag = speechTagOf(ctx.deck.front);
  const backTag = speechTagOf(ctx.deck.back);
  const furiganaOk = ctx.deck.front === 'ja';
  const isMastered = mode === 'mastered';
  const isWeak = mode === 'weak';
  const isAgain = mode === 'again';
  /** 練習のみ(レベル・次回日を変えない)のモード */
  const isPractice = isWeak || isAgain;
  let showHintTip: boolean | null = null;
  const today = ctx.today();
  const [words, chapters, counts, initialLogs] = await Promise.all([
    getWords(ctx.db, ctx.deckId),
    getChapters(ctx.db, ctx.deckId),
    countTodayOn(ctx.db, today, ctx.deckId),
    // 履歴は、苦手な単語の判定と「今日の単語をもう一度」の対象に使う(この回の採点も足していく)
    isMastered ? Promise.resolve([] as ReviewLog[]) : getDeckLogs(ctx.db, ctx.deckId),
  ]);
  const chapterName = new Map(chapters.map((c) => [c.id, c.name]));
  // 苦手な単語の練習: 結果で「苦手から外れた数」を出すため、この回の採点も履歴に足していく
  const logs: ReviewLog[] = [...initialLogs];
  const weakEntries = isWeak ? weakPracticeWords(logs, words) : [];
  // 今日の単語をもう一度: 対象は今日通常の復習で採点した単語。間違えた単語が無いのに /wrong を開いたら選ぶ画面にする
  const againPool = isAgain ? todayAgainWords(logs, words, today) : null;
  if (againPool && againVariant === 'wrong' && againPool.wrong.length === 0) againVariant = null;
  // 語数を選ぶ画面の対象の数(見直し=習得済み、練習=苦手な単語、もう一度=今日の単語)
  const poolCount = isWeak ? weakEntries.length : isMastered ? words.filter((w) => w.mastered).length : againPool ? againPool.all.length : 0;
  // 復習を優先し、新しい単語は newPerDay まで(どちらも dailyLimit の内数)。見直し・練習は語数を選んでから出題する(選ぶまでは null)
  // 学習の長さ(今日の復習だけ): 語数の指定なら先頭から切り、時間の指定なら時間が過ぎたら採点を保存したところで終える
  const isDueMode = mode === 'due';
  const sessionLen = isDueMode ? ctx.settings.sessionLength : 'all';
  const dueAll = isDueMode ? selectDueWords(words, today, dailyQuota(ctx.settings, counts)) : [];
  // もう一度は、経路で全部 / 間違えた単語だけが決まっていればすぐ始める
  let queue: Word[] | null = isDueMode ? limitSession(dueAll, sessionLen) : againPool && againVariant ? selectAgainWords(againPool, againVariant) : null;
  const startedAt = Date.now();
  /** 時間の指定で時間が過ぎ、採点を保存したので終えた */
  let timeUp = false;
  // 残り時間の表示を毎秒更新する。描き直しても同じ回の表示だけを書き換える(別の回の学習画面とは data-session で区別)
  const sessionId = Math.random().toString(36).slice(2);
  const elapsed = () => Date.now() - startedAt;
  const timeText = () => {
    const ms = sessionRemainingMs(sessionLen, elapsed()) ?? 0;
    return ms > 0 ? t('studyTimeLeft', { time: formatRemaining(ms) }) : t('studyTimeLast');
  };
  if (sessionMinutes(sessionLen) != null) {
    const timer = window.setInterval(() => {
      const el = ctx.root.querySelector<HTMLElement>(`[data-testid="time-left"][data-session="${sessionId}"]`);
      if (!el) {
        // 結果の画面・ほかの画面に移ったら止める
        if (!ctx.root.querySelector(`[data-session="${sessionId}"]`)) window.clearInterval(timer);
        return;
      }
      el.textContent = timeText();
    }, 1000);
  }
  // 出題方向はカードごとに最初に決めておく(描き直しても変わらない)。見直しは語数を選んだときに決める
  let directions: CardDirection[] = queue ? directionsFor(ctx.settings.studyDirection, queue.length) : [];
  const results: Result[] = [];
  let index = 0;
  let card = freshCard();
  const opts = { levels: ctx.settings.levels, onWrong: ctx.settings.onWrong };
  let undoing = false;
  /** 次の描画で付ける動き(1回だけ)。reveal = 答えを出した、next = 次のカードへ、undo = 前のカードへ戻った、reading / meaning = その行を採点した */
  let motion: 'reveal' | 'next' | 'undo' | 'reading' | 'meaning' | null = null;
  /** 取り消した直後のカードに案内を出す */
  let justUndone = false;

  /** right = 「3 / 30」の表示。ratio(0〜1)を渡すと、上の帯の下に進み具合の線を出す。 */
  const header = (right: string | null, ratio: number | null = null) =>
    h(
      'header',
      { class: 'topbar' },
      h('a', { class: 'topbar__link', href: '#/', onclick: () => stopSpeaking() }, `‹ ${t('studyQuit')}`),
      ratio != null ? h('div', { class: 'topbar__progress', 'aria-hidden': 'true' }, h('div', { class: 'topbar__progress-fill', style: `width:${Math.round(ratio * 100)}%` })) : null,
      right
        ? h(
            'div',
            { class: 'topbar__right', 'data-testid': 'progress', 'data-session': sessionId },
            right,
            // 時間の指定のときは残り時間を添える(毎秒更新)
            sessionMinutes(sessionLen) != null ? [h('span', { class: 'topbar__time', 'data-testid': 'time-left', 'data-session': sessionId }, timeText())] : null,
          )
        : null,
    );

  const next = async () => {
    if (!queue) return;
    const w = queue[index];
    const needReading = hasReading(w);
    if (card.meaningOk == null || (needReading && card.readingOk == null) || card.saving) return;
    card.saving = true;
    draw();
    const today = ctx.today();
    const args = [w, needReading ? card.readingOk : null, card.meaningOk, today, new Date().toISOString(), opts] as const;
    // 苦手な単語の練習はレベルを変えないので、レベルの指定は使わない
    const auto = isWeak
      ? applyWeakPractice(w, args[1], args[2], args[4])
      : isAgain
        ? applyAgainPractice(w, args[1], args[2], args[4])
        : isMastered
          ? applyMasteredReview(...args)
          : applyAnswer(...args);
    const applied = card.manualLevel == null || isPractice ? auto : overrideLevel(auto, card.manualLevel, today);
    const after = applied.word;
    const log = { ...applied.log, direction: directions[index] };
    let logId: string;
    try {
      const saved = await saveReview(ctx.db, after, log);
      logId = saved.id;
      logs.push(saved);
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
    motion = 'next';
    // 時間の指定: 時間が過ぎていれば、ここで終えて結果を出す(カードの途中では切らない)
    if (queue && index < queue.length && sessionTimeUp(sessionLen, elapsed())) timeUp = true;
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
    const li = logs.findIndex((l) => l.id === last.logId);
    if (li >= 0) logs.splice(li, 1);
    stopSpeaking();
    index--;
    // 取り消したカードは採点し直せる(保存し直した後に、もう一度時間を見る)
    timeUp = false;
    card = { ...last.card, saving: false };
    justUndone = true;
    motion = 'undo';
    draw();
  };

  const drawSummary = () => {
    const correct = results.filter((r) => r.correct).length;
    const newlyMastered = results.filter((r) => r.after.mastered && !r.before.mastered).length;
    const wrong = results.filter((r) => !r.correct);
    // 見直しでは ×=習得済みを外して復習に戻した数
    const backToReview = results.filter((r) => r.before.mastered && !r.after.mastered).length;
    // 練習では、この回の採点で苦手から外れた(直近の連続正解に達した)単語の数
    const stillWeak = isWeak ? new Set(weakPracticeWords(logs, words).map((e) => e.word.id)) : null;
    const graduated = stillWeak ? new Set(results.map((r) => r.before.id).filter((id) => !stillWeak.has(id))).size : 0;
    // 結果発表: 「結果発表〜!」→「ドゥルルル…」→ 正解数とヨコンのしぐさ。タップで飛ばせる
    const tier = resultTier(correct, results.length);
    // セリフは回ごとにランダム。練習・見直しの回は習得や節目を祝わない
    const lineSeed = Math.floor(Math.random() * 1000);
    const gained = isDueMode ? newlyMastered : 0;
    const masteredBefore = words.filter((w) => w.mastered).length;
    const milestone = gained > 0 ? milestoneReached(masteredBefore, masteredBefore + gained) : null;
    const result = resultLineFor(tier, gained, milestone, results.length, lineSeed);
    const mascot = mascotLine('normal', '', t('mascotAnnounce'), true);
    // 明日の復習対象: この回の採点を反映した単語で、明日が期限のもの(期限切れの残りと新しい単語を含む。1日の上限は考えない)
    const afterById = new Map(results.map((r) => [r.after.id, r.after]));
    const tomorrowDue = computeStats(words.map((x) => afterById.get(x.id) ?? x), addDays(today, 1)).due;
    const ratio = results.length ? correct / results.length : 0;
    const ringLen = 2 * Math.PI * 34;
    const ring = h('div', { class: 'ring result-ring' }, h('p', { class: 'result-score', 'data-testid': 'result-score' }, `${correct} / ${results.length}`));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 80 80');
    svg.setAttribute('aria-hidden', 'true');
    for (const cls of ratio > 0 ? ['ring__track', 'ring__fill'] : ['ring__track']) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', '40');
      c.setAttribute('cy', '40');
      c.setAttribute('r', '34');
      c.setAttribute('class', cls);
      if (cls === 'ring__fill') c.setAttribute('stroke-dasharray', `${(ringLen * ratio).toFixed(1)} ${ringLen.toFixed(1)}`);
      svg.appendChild(c);
    }
    ring.prepend(svg);
    const reveal = h(
      'div',
      { class: 'result-reveal', 'data-testid': 'result-reveal' },
      ring,
      h('p', { class: 'result-score__sub muted small' }, isWeak ? t('mascotScoreSubWeak', { n: graduated }) : isAgain ? t('mascotScoreSubAgain') : isMastered ? t('mascotScoreSubMastered', { back: backToReview }) : t('mascotScoreSub', { mastered: newlyMastered })),
    );
    const timers: number[] = [];
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach((id) => clearTimeout(id));
      updateMascot(mascot, result.pose, ...mascotSay(result.scene, lineSeed, { count: newlyMastered, total: milestone ?? 0 }));
      reveal.classList.add('is-on');
      rest.classList.add('is-on');
      againBox?.classList.add('is-on');
      main.classList.remove('result-skip');
    };
    const rest = h(
      'div',
      { class: 'result-reveal result-rest' },
      h(
        'section',
        { class: `stats ${isAgain ? 'stats--2' : 'stats--3'}` },
        h('div', { class: 'stat' }, h('div', { class: 'stat__value ok' }, correct), h('div', { class: 'stat__label' }, t('resultCorrect'))),
        h('div', { class: 'stat' }, h('div', { class: 'stat__value' }, wrong.length), h('div', { class: 'stat__label' }, t('resultWrong'))),
        isAgain
          ? null
          : isWeak
          ? h('div', { class: 'stat', 'data-testid': 'result-graduated' }, h('div', { class: 'stat__value' }, graduated), h('div', { class: 'stat__label' }, t('resultWeakGraduated')))
          : isMastered
            ? h('div', { class: 'stat', 'data-testid': 'result-back' }, h('div', { class: 'stat__value' }, backToReview), h('div', { class: 'stat__label' }, t('resultBackToReview')))
            : h('div', { class: 'stat' }, h('div', { class: 'stat__value' }, newlyMastered), h('div', { class: 'stat__label' }, t('resultNewMastered'))),
      ),
      !isDueMode
        ? null
        : h('div', { class: 'card kv-line', 'data-testid': 'result-tomorrow' }, h('span', null, t('resultTomorrow')), h('strong', null, t('resultTomorrowN', { count: tomorrowDue }))),
      wrong.length
        ? h(
            'details',
            { class: 'card fold', 'data-testid': 'result-wrong', onclick: (ev: MouseEvent) => ev.stopPropagation() },
            h('summary', null, t('resultShowWrong', { count: wrong.length })),
            h(
              'ul',
              { class: 'fold__list' },
              wrong.map((r) => h('li', null, h('div', { class: 'fold__word' }, r.before.word), h('div', { class: 'muted small' }, [r.before.reading, r.before.meaning].filter(Boolean).join(' / ')))),
            ),
          )
        : null,
    );
    // 学習の長さで止めたとき: 今日の残りを出し、続けられるようにする(残りは今日の対象から採点した分を引いた数)
    const leftToday = isDueMode ? Math.max(0, dueAll.length - results.length) : 0;
    const cap = sessionWordCap(sessionLen);
    const sessionNote =
      leftToday > 0 && sessionLen !== 'all'
        ? h(
            'p',
            { class: 'notice result-session', 'data-testid': 'session-note' },
            timeUp
              ? t('resultSessionTimeUp', { n: sessionMinutes(sessionLen) ?? 0, count: leftToday })
              : t('resultSessionWordsDone', { n: cap != null ? Math.min(cap, results.length) : results.length, count: leftToday }),
          )
        : null;
    // 今日の単語をもう一度(今日の復習を最後までやった回と、もう一度の回の後)。この回の採点を足した履歴で数える
    const again = isAgain || (isDueMode && !sessionNote) ? todayAgainWords(logs, words, today) : null;
    const againBox =
      again && again.all.length > 0
        ? h(
            'section',
            { class: 'again result-reveal', 'data-testid': 'result-again' },
            h('h2', null, t('againAsk')),
            againChoices(ctx, again.all.length, again.wrong.length, 'result-again', () => timers.forEach((id) => clearTimeout(id))),
            h('p', { class: 'muted small' }, t('againNote')),
          )
        : null;
    const main = h(
      'main',
      { class: 'content result-skip', 'data-testid': 'summary', 'data-tier': tier, onclick: finish, 'aria-label': t('mascotTapSkip') },
      h('h1', null, t('resultTitle')),
      mascot,
      reveal,
      sessionNote,
      // 同じ長さでもう1回(今日の残りから新しく選び直す)
      sessionNote
        ? h('button', { class: 'btn btn--sub', type: 'button', 'data-testid': 'session-continue', onclick: (ev: Event) => { ev.stopPropagation(); timers.forEach((id) => clearTimeout(id)); ctx.navigate('#/study'); } }, t('resultSessionContinue'))
        : null,
      rest,
      againBox,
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
      timers.push(window.setTimeout(() => { if (!done) updateMascot(mascot, 'drum', ...mascotSay('drum', lineSeed)); }, 600));
      timers.push(window.setTimeout(finish, 1500));
    }
  };

  const drawChooser = () => {
    const sizes = masteredSessionSizes(poolCount);
    const start = (n: number) => {
      queue = isWeak ? selectWeakWords(weakEntries, n) : selectMasteredWords(words, n);
      directions = directionsFor(ctx.settings.studyDirection, queue.length);
      index = 0;
      card = freshCard();
      draw();
    };
    mount(
      ctx.root,
      header(null),
      h(
        'main',
        { class: 'content', 'data-testid': isWeak ? 'weak-chooser' : 'mastered-chooser' },
        h('h1', null, t(isWeak ? 'weakTitle' : 'masteredTitle')),
        isWeak ? mascotLine('think', t('weakIntroFr'), t('weakIntro'), true) : mascotLine('think', t('masteredIntroFr'), t('masteredIntro'), true),
        h('h2', null, t(isWeak ? 'weakChoose' : 'masteredChoose')),
        h(
          'div',
          { class: 'size-choices' },
          sizes.map((n, i) =>
            h(
              'button',
              { type: 'button', class: `btn${i === sizes.length - 1 ? ' btn--primary' : ''}`, 'data-testid': `${isWeak ? 'weak' : 'mastered'}-size-${n}`, onclick: () => start(n) },
              i === sizes.length - 1 ? t('masteredSizeAll', { count: n }) : t('masteredSizeN', { count: n }),
            ),
          ),
        ),
        h('p', { class: 'muted small' }, isWeak ? t('weakNote', { n: WEAK_GRADUATE_STREAK }) : t('masteredNote', { level: ctx.settings.levels[0] })),
      ),
    );
  };

  /** 今日の単語をもう一度: 全部か間違えた単語だけを選ぶ */
  const drawAgainChooser = () => {
    const pool = againPool!;
    mount(
      ctx.root,
      header(null),
      h(
        'main',
        { class: 'content', 'data-testid': 'again-chooser' },
        h('h1', null, t('againTitle')),
        mascotLine('think', t('againIntroFr'), t('againIntro'), true),
        h('h2', null, t('againChoose')),
        againChoices(ctx, pool.all.length, pool.wrong.length, 'again'),
        h('p', { class: 'muted small' }, t('againNote')),
      ),
    );
  };

  const draw = () => {
    if (queue === null && poolCount > 0) {
      if (isAgain) drawAgainChooser();
      else drawChooser();
      return;
    }
    if (!queue || queue.length === 0) {
      mount(
        ctx.root,
        header(null),
        h('main', { class: 'content' }, mascotLine('relax', t('mascotOkFr'), isWeak ? t('weakEmpty') : isAgain ? t('againEmpty') : isMastered ? t('masteredEmpty') : t('mascotEmpty'), true)),
        h('footer', { class: 'actions' }, h('button', { class: 'btn btn--primary', type: 'button', onclick: () => ctx.navigate('#/') }, t('resultHome'))),
      );
      return;
    }
    if (index >= queue.length || timeUp) {
      drawSummary();
      return;
    }
    const w = queue[index];
    const needReading = hasReading(w);
    const graded = card.meaningOk != null && (!needReading || card.readingOk != null);
    // 答えを出した後は、出したときの方法のまま(切り替えは次のカードから)。出す前は今の設定に従う
    const typedMode = card.typed ?? ctx.settings.answerMode === 'typed';
    // 表が日本語の単語帳では、読みはローマ字だけで入力して判定する
    const romaji = isRomajiReading(ctx.deck.front);
    const showMask = typedMode && ctx.settings.typedMask;
    const frJa = directions[index] === 'frJa';

    const autoSpeakAnswer = () => {
      const back = speechText(w, 'back');
      if (ctx.settings.autoSpeak && back) speak(back, backTag);
    };
    const check = () => {
      if (card.revealed) return;
      if (needReading) {
        card.readingVerdict = judgeReadingFor(card.readingInput, w.reading ?? '', ctx.deck.front);
        card.readingOk = verdictToOk(card.readingVerdict);
      }
      if (frJa) {
        // 日本語(漢字)の入力は判定しにくいので、読みだけ入力して判定し、日本語の ○/× は読みの判定を初期値にする(読みが無ければ自己採点)
        card.meaningOk = needReading ? card.readingOk : null;
      } else {
        card.meaningVerdict = judgeMeaning(card.meaningInput, w.meaning, ctx.deck.back);
        card.meaningOk = verdictToOk(card.meaningVerdict);
      }
      card.revealed = true;
      card.typed = true;
      (document.activeElement as HTMLElement | null)?.blur?.();
      motion = 'reveal';
      draw();
      autoSpeakAnswer();
    };
    /** 「次のレベル」: 既定は自動(○×の結果。採点済みなら行き先を添える)。1〜15 か習得済みを選ぶと、その値で保存する */
    const levelPicker = () => {
      const label = (lv: number | null, mastered: boolean) => (mastered ? t('listMastered') : t('listLevelN', { level: lv ?? '' }));
      let autoText = t('studyLevelAuto');
      if (graded) {
        const a = (isMastered ? applyMasteredReview : applyAnswer)(w, needReading ? card.readingOk : null, card.meaningOk ?? false, ctx.today(), '', opts).word;
        autoText = t('studyLevelAutoTo', { to: label(a.level, a.mastered) });
      }
      const sel = h('select', { class: 'field__input', id: 'study-level', 'data-testid': 'level-pick', disabled: card.saving });
      const options: [string, string][] = [['auto', autoText], ...manualLevels().map((l): [string, string] => [String(l), label(l, false)]), ['mastered', label(null, true)]];
      for (const [v, text] of options) sel.appendChild(h('option', { value: v }, text));
      sel.value = card.manualLevel == null ? 'auto' : String(card.manualLevel);
      sel.addEventListener('change', () => {
        const v = sel.value;
        card.manualLevel = v === 'auto' ? null : v === 'mastered' ? 'mastered' : Number(v);
        draw();
      });
      const now = w.mastered ? label(null, true) : w.level == null ? t('listLevelNew') : label(w.level, false);
      return h(
        'div',
        { class: 'level-pick' },
        h('label', { class: 'level-pick__label small', for: 'study-level' }, t('studyLevelPick'), h('span', { class: 'muted' }, ` ${t('studyLevelNow', { now })}`)),
        sel,
        card.manualLevel != null ? h('p', { class: 'muted small', 'data-testid': 'level-pick-note' }, t('studyLevelManualNote')) : null,
      );
    };
    /** 採点し終えたら、このまま「次へ」を押したときの結果を1行で出す(次の復習日とレベルの動き)。「変更」でレベルの選択欄を開く */
    const outcomeLine = () => {
      if (!graded) return null;
      const label = (lv: number | null, mastered: boolean) => (mastered ? t('listMastered') : lv == null ? t('listLevelNew') : t('listLevelN', { level: lv }));
      const today = ctx.today();
      const auto = (isMastered ? applyMasteredReview : applyAnswer)(w, needReading ? card.readingOk : null, card.meaningOk ?? false, today, '', opts);
      const after = (card.manualLevel == null ? auto : overrideLevel(auto, card.manualLevel, today)).word;
      const days = after.nextDue ? diffDays(today, after.nextDue) : null;
      const main = after.mastered || days == null ? t('studyOutcomeMastered') : days <= 1 ? t('studyOutcomeTomorrow') : t('studyOutcomeDays', { days });
      return h(
        'div',
        { class: 'outcome', 'data-testid': 'outcome', 'aria-live': 'polite' },
        h('span', { class: 'outcome__text' }, h('strong', null, main), h('span', { class: 'muted small' }, t('studyOutcomeLevel', { from: label(w.level, w.mastered), to: label(after.level, after.mastered) }))),
        card.levelOpen || card.manualLevel != null
          ? null
          : h('button', { type: 'button', class: 'link-btn outcome__change', 'data-testid': 'level-open', onclick: () => { card.levelOpen = true; draw(); } }, t('studyOutcomeChange')),
      );
    };
    const typedOf = (input: string, verdict: TypedVerdict | null): Typed | null => (typedMode && verdict ? { input, verdict } : null);

    const inputs =
      typedMode && !card.revealed
        ? h(
            'div',
            { class: 'typed-form' },
            needReading
              ? typedField({
                  id: 'typed-reading',
                  label: romaji ? t('studyTypeReading') : t('studyTypeReadingFree'),
                  placeholder: romaji ? t('studyTypeReadingPh') : examplePh('studyTypeReadingFreePh', readingExample(ctx.deck.front)),
                  value: card.readingInput,
                  lang: romaji ? 'ja-Latn' : ctx.deck.front,
                  enterkeyhint: frJa ? 'done' : 'next',
                  romajiOnly: romaji,
                  mask: showMask ? (v) => (romaji ? readingMask(v, w.reading ?? '') : meaningMask(v, w.reading ?? '', ctx.deck.front)) : null,
                  onInput: (v) => { card.readingInput = v; },
                  onEnter: frJa ? check : () => document.getElementById('typed-meaning')?.focus(),
                })
              : null,
            frJa
              ? needReading
                ? null
                : h('p', { class: 'muted small' }, t('studyTypedFrJaNoReading', { front: frontName }))
              : typedField({
                  id: 'typed-meaning',
                  label: t('studyTypeMeaning', { lang: backName }),
                  placeholder: examplePh('studyTypeMeaningPh', meaningExample(ctx.deck.back)),
                  value: card.meaningInput,
                  lang: ctx.deck.back,
                  enterkeyhint: 'done',
                  romajiOnly: false,
                  mask: showMask ? (v) => meaningMask(v, w.meaning, ctx.deck.back) : null,
                  onInput: (v) => { card.meaningInput = v; },
                  onEnter: check,
                }),
          )
        : null;

    const readingRow = needReading
      ? gradeRow(t('studyReading'), w.reading ?? '', card.readingOk, (v) => { card.readingOk = v; motion = 'reading'; draw(); }, 'grade-reading', '', null, typedOf(card.readingInput, card.readingVerdict), motion === 'reading')
      : h('div', { class: 'muted small' }, t('studyNoReading'));

    const body = h(
      'section',
      { class: `card study-card${motion === 'reveal' || motion === 'next' || motion === 'undo' ? ` is-${motion}` : ''}`, 'data-direction': directions[index] },
      h(
        'div',
        { class: 'card__chapter muted' },
        h('span', null, w.chapterId ? (chapterName.get(w.chapterId) ?? '') : ''),
        h('span', { class: 'card__dir', 'data-testid': 'card-direction' }, frJa ? t('dirPair', { from: backName, to: frontName }) : t('dirPair', { from: frontName, to: backName })),
      ),
      frJa ? frHeadword(w) : headword(w, furiganaOk && showFuriganaOnCard(ctx.settings.furigana, card.revealed)),
      // 日本語→フランス語: 見出し語の読み上げは読みの答えになるので、答えを見たあとだけ出す
      // フランス語→日本語: 見出しのフランス語はいつでも読み上げてよい(答えは分からない)
      frJa ? speakRow(speakButton(speechText(w, 'back'), backTag, backName, 'speak-back')) : card.revealed ? speakRow(speakButton(speechText(w, 'front'), frontTag, frontName, 'speak-front')) : null,
      card.hint && !card.revealed
        ? h(
            'div',
            { class: 'hint', 'data-testid': 'hint' },
            frJa ? h('div', null, h('span', { class: 'muted' }, `${frontName}: `), maskHint(w.word)) : null,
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
                  gradeRow(frontName, headwordContent(w, furiganaOk && ctx.settings.furigana !== 'off', 'card__focus-alt'), card.meaningOk, (v) => { card.meaningOk = v; motion = 'meaning'; draw(); }, 'grade-meaning', 'grade__answer--ja', speakButton(speechText(w, 'front'), frontTag, frontName, 'speak-front'), null, motion === 'meaning'),
                  readingRow,
                ]
              : [
                  readingRow,
                  gradeRow(t('studyMeaning'), w.meaning, card.meaningOk, (v) => { card.meaningOk = v; motion = 'meaning'; draw(); }, 'grade-meaning', 'grade__answer--fr', speakButton(speechText(w, 'back'), backTag, backName, 'speak-back'), typedOf(card.meaningInput, card.meaningVerdict), motion === 'meaning'),
                ],
            typedMode ? h('p', { class: 'muted small' }, t('studyTypedFixHint')) : null,
            // 辞書で調べる(答えを見た後だけ。見る前は答えが分かってしまうため)
            dictionaryPanel(() => [
              { text: frontQuery(w), lang: ctx.deck.front, otherLang: ctx.deck.back },
              { text: w.meaning, lang: ctx.deck.back, otherLang: ctx.deck.front },
            ], 'study-dict').el,
          )
        : null,
      inputs,
    );

    const footer = card.revealed
      ? h(
          'footer',
          { class: 'actions' },
          justUndone ? h('p', { class: 'center muted small', 'data-testid': 'undone' }, t('studyUndone')) : null,
          isPractice ? null : outcomeLine(),
          !isPractice && graded && (card.levelOpen || card.manualLevel != null) ? levelPicker() : null,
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
                card.typed = false;
                motion = 'reveal';
                draw();
                // タップの処理の中で読む(iPhone は操作なしの読み上げを止めるため)
                autoSpeakAnswer();
              }, 'data-testid': 'reveal' }, t('studyShowAnswer')),
        );

    // ヒントの案内は初回の1回だけ(学習カードの画面でヨコンを出すのはここだけ)
    if (showHintTip === null) showHintTip = firstTime('hint');
    const tip = showHintTip && index === 0 && !card.revealed && !card.hint ? mascotTip('teach', ...mascotSay('hint', 0)) : null;
    // 1つ前のカードがあれば、カードの上に取り消しボタンを出す(取り消した直後は同じカードに戻っているので、さらに前へ戻れる)
    const prev = results[results.length - 1];
    // 回答の方法の小さな切り替えと、1つ前の取り消しを1行に並べる。答えを出す前なら今のカードを描き直し、出した後なら「次のカードから」と添える
    const pending = card.revealed && typedMode !== (ctx.settings.answerMode === 'typed');
    const topRow = h(
      'div',
      { class: 'study-top' },
      answerModeSwitch(ctx, 'mini', 'study-answer-mode', () => draw()),
      pending
        ? h('span', { class: 'study-top__note muted small', 'data-testid': 'answer-mode-next' }, t('studyAnswerModeNext'))
        : prev
          ? h('span', { class: 'study-top__note muted small' }, t('studyUndoPrev', { word: prev.before.word }))
          : h('span', { class: 'study-top__note' }),
      prev ? h('button', { class: 'btn study-top__undo', type: 'button', onclick: () => void undo(), 'data-testid': 'undo' }, t('studyUndo')) : null,
    );
    // 進み具合の線は採点し終えた枚数(今のカードは含めない)
    mount(ctx.root, header(t(isWeak ? 'studyProgressWeak' : isAgain ? 'studyProgressAgain' : isMastered ? 'studyProgressMastered' : 'studyProgress', { current: index + 1, total: queue.length }), index / queue.length), h('main', { class: 'content study' }, topRow, tip, body), footer);
    motion = null;
  };

  draw();
}
