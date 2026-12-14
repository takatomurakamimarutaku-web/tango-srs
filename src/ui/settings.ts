import { DAILY_LIMIT_MAX, DAILY_LIMIT_MIN, NEW_PER_DAY_MAX, NEW_PER_DAY_MIN, isFuriganaMode, isStudyDirection, isTextSize, isUiLang, parseDailyLimit, parseNewPerDay } from '../core/settings';
import { isThemePref } from '../core/theme';
import type { AnswerMode, OnWrong, Settings } from '../core/types';
import { langName, setLang, t } from '../i18n';
import { getDeck, getWords, saveSettings } from '../db/repo';
import { DEFAULT_DECK_ID, DEFAULT_DECK_NAME } from '../core/deck';
import { SCHEMA_VERSION } from '../db/idb';
import type { AppContext } from './app';
import { clearErrors, debugInfoText, getErrors } from './debug';
import { h, mount } from './dom';
import { tabBar } from './tabbar';
import { setFlash, takeFlash } from './flash';
import { dataSection } from './backup';
import { APP_VERSION, COMMIT, formatBuildTime } from './version';
import { mascotLine } from './mascot';
import { canSpeak } from './speech';
import { applyTheme } from './theme';
import { applyTextSize } from './textSize';
import { reminderSection } from './reminder';
import { SESSION_LENGTHS, isSessionLength } from '../core/sessionLength';
import { sessionLengthLabel } from './sessionLength';
import { showToast } from './toast';

function row(label: string, value: string, testId?: string) {
  return h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, label), h('span', { class: 'kv__v', 'data-testid': testId }, value));
}

/** 設定を保存して ctx に反映する。保存に失敗したら ctx は変えない。 */
async function updateSettings(ctx: AppContext, patch: Partial<Settings>): Promise<void> {
  const next: Settings = { ...ctx.settings, ...patch };
  await saveSettings(ctx.db, next);
  ctx.settings = next;
}

function learningSection(ctx: AppContext, onSaved: (rerender: boolean) => void) {
  const range = { min: DAILY_LIMIT_MIN, max: DAILY_LIMIT_MAX };

  // 1日の上限: 数字キーボードを出すため text + inputmode。決定(change)で保存
  const limit = h('input', {
    id: 'set-daily-limit',
    class: 'field__input',
    type: 'text',
    inputmode: 'numeric',
    pattern: '[0-9]*',
    enterkeyhint: 'done',
    autocomplete: 'off',
    'data-testid': 'set-daily-limit',
  });
  limit.value = String(ctx.settings.dailyLimit);
  const limitError = h('div', { class: 'field__error', role: 'alert' });
  limit.addEventListener('change', () => {
    const r = parseDailyLimit(limit.value);
    if (!r.ok) {
      limit.setAttribute('aria-invalid', 'true');
      limitError.textContent = t('settingsDailyLimitError', range);
      return;
    }
    limit.removeAttribute('aria-invalid');
    limitError.textContent = '';
    limit.value = String(r.value);
    if (r.value === ctx.settings.dailyLimit) return;
    void updateSettings(ctx, { dailyLimit: r.value }).then(() => onSaved(false));
  });
  limit.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') limit.blur();
  });

  // 新しい単語の1日の上限: 1日の上限と同じ入力のしかた
  const newRange = { min: NEW_PER_DAY_MIN, max: NEW_PER_DAY_MAX };
  const newPerDay = h('input', {
    id: 'set-new-per-day',
    class: 'field__input',
    type: 'text',
    inputmode: 'numeric',
    pattern: '[0-9]*',
    enterkeyhint: 'done',
    autocomplete: 'off',
    'data-testid': 'set-new-per-day',
  });
  newPerDay.value = ctx.settings.newPerDay == null ? '' : String(ctx.settings.newPerDay);
  newPerDay.placeholder = t('settingsNewPerDayNone');
  const newPerDayError = h('div', { class: 'field__error', role: 'alert' });
  newPerDay.addEventListener('change', () => {
    const r = parseNewPerDay(newPerDay.value);
    if (!r.ok) {
      newPerDay.setAttribute('aria-invalid', 'true');
      newPerDayError.textContent = t('settingsDailyLimitError', newRange);
      return;
    }
    newPerDay.removeAttribute('aria-invalid');
    newPerDayError.textContent = '';
    newPerDay.value = r.value == null ? '' : String(r.value);
    if (r.value === ctx.settings.newPerDay) return;
    void updateSettings(ctx, { newPerDay: r.value }).then(() => onSaved(false));
  });
  newPerDay.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') newPerDay.blur();
  });

  const onWrong = h('select', { id: 'set-onwrong', class: 'field__input', 'data-testid': 'set-onwrong' });
  onWrong.append(h('option', { value: 'reset' }, t('onWrongReset')), h('option', { value: 'down' }, t('onWrongDown')));
  onWrong.value = ctx.settings.onWrong;
  onWrong.addEventListener('change', () => {
    void updateSettings(ctx, { onWrong: onWrong.value as OnWrong }).then(() => onSaved(false));
  });

  const answerMode = h('select', { id: 'set-answer-mode', class: 'field__input', 'data-testid': 'set-answer-mode' });
  answerMode.append(h('option', { value: 'self' }, t('answerModeSelf')), h('option', { value: 'typed' }, t('answerModeTyped')));
  answerMode.value = ctx.settings.answerMode;
  answerMode.addEventListener('change', () => {
    const v: AnswerMode = answerMode.value === 'typed' ? 'typed' : 'self';
    void updateSettings(ctx, { answerMode: v }).then(() => onSaved(false));
  });

  const dir = h('select', { id: 'set-direction', class: 'field__input', 'data-testid': 'set-direction' });
  // 方向の名前は、開いている単語帳の言語で出す(jaFr = 表→裏、frJa = 裏→表)
  const front = langName(ctx.deck.front);
  const back = langName(ctx.deck.back);
  dir.append(
    h('option', { value: 'jaFr' }, t('dirPair', { from: front, to: back })),
    h('option', { value: 'frJa' }, t('dirPair', { from: back, to: front })),
    h('option', { value: 'mixed' }, t('dirMixed')),
  );
  dir.value = ctx.settings.studyDirection;
  dir.addEventListener('change', () => {
    if (!isStudyDirection(dir.value)) return;
    void updateSettings(ctx, { studyDirection: dir.value }).then(() => onSaved(false));
  });

  // 学習の長さ(ホームの主役カードの切り替えと同じ値)
  const sessionLen = h('select', { id: 'set-session-length', class: 'field__input', 'data-testid': 'set-session-length' });
  for (const len of SESSION_LENGTHS) sessionLen.append(h('option', { value: len }, sessionLengthLabel(len)));
  sessionLen.value = ctx.settings.sessionLength;
  sessionLen.addEventListener('change', () => {
    if (!isSessionLength(sessionLen.value)) return;
    void updateSettings(ctx, { sessionLength: sessionLen.value }).then(() => onSaved(false));
  });

  const lang = h('select', { id: 'set-lang', class: 'field__input', 'data-testid': 'set-lang' });
  // 言語名はその言語で書く(どの画面の言語でも自分の言語を見つけられるように)
  lang.append(
    h('option', { value: 'ja' }, t('langJa')),
    h('option', { value: 'fr' }, t('langFr')),
    h('option', { value: 'en' }, t('langEn')),
  );
  lang.value = ctx.settings.uiLang;
  lang.addEventListener('change', () => {
    const v = lang.value;
    if (!isUiLang(v)) return;
    void updateSettings(ctx, { uiLang: v }).then(() => {
      setLang(v);
      onSaved(true);
    });
  });

  const furigana = h('select', { id: 'set-furigana', class: 'field__input', 'data-testid': 'set-furigana' });
  furigana.append(
    h('option', { value: 'answer' }, t('furiganaAnswer')),
    h('option', { value: 'always' }, t('furiganaAlways')),
    h('option', { value: 'off' }, t('furiganaOff')),
  );
  furigana.value = ctx.settings.furigana;
  furigana.addEventListener('change', () => {
    if (!isFuriganaMode(furigana.value)) return;
    void updateSettings(ctx, { furigana: furigana.value }).then(() => onSaved(false));
  });

  // 読み上げ: 答えを見たときに裏(意味)を単語帳の言語で自動で読む
  const autoSpeak = h('input', { id: 'set-autospeak', type: 'checkbox', 'data-testid': 'set-autospeak', disabled: !canSpeak() });
  autoSpeak.checked = ctx.settings.autoSpeak;
  autoSpeak.addEventListener('change', () => {
    void updateSettings(ctx, { autoSpeak: autoSpeak.checked }).then(() => onSaved(false));
  });
  // 入力式: 入力中に答えの文字数と位置ごとの ○× を表示する
  const typedMask = h('input', { id: 'set-typed-mask', type: 'checkbox', 'data-testid': 'set-typed-mask' });
  typedMask.checked = ctx.settings.typedMask;
  typedMask.addEventListener('change', () => {
    void updateSettings(ctx, { typedMask: typedMask.checked }).then(() => onSaved(false));
  });
  const typedMaskField = h(
    'div',
    { class: 'field' },
    h('label', { class: 'check' }, typedMask, h('span', null, t('settingsTypedMask'))),
    h('div', { class: 'field__help muted' }, t('settingsTypedMaskHelp')),
  );
  const speechField = h(
    'div',
    { class: 'field' },
    h('label', { class: 'check' }, autoSpeak, h('span', null, t('settingsAutoSpeak'))),
    h('div', { class: 'field__help muted' }, canSpeak() ? t('settingsAutoSpeakHelp') : t('settingsSpeechUnsupported')),
  );
  const theme = h('select', { id: 'set-theme', class: 'field__input', 'data-testid': 'set-theme' });
  theme.append(
    h('option', { value: 'system' }, t('themeSystem')),
    h('option', { value: 'light' }, t('themeLight')),
    h('option', { value: 'dark' }, t('themeDark')),
  );
  theme.value = ctx.settings.theme;
  theme.addEventListener('change', () => {
    const v = isThemePref(theme.value) ? theme.value : 'system';
    // 色はすぐ変える(保存は後から)
    applyTheme(v);
    void updateSettings(ctx, { theme: v }).then(() => onSaved(false));
  });

  // 文字の大きさ: 学習カードの見出し語と答え。見本をその場で大きくして見せる
  const textSize = h('select', { id: 'set-text-size', class: 'field__input', 'data-testid': 'set-text-size' });
  textSize.append(
    h('option', { value: 'normal' }, t('textSizeNormal')),
    h('option', { value: 'large' }, t('textSizeLarge')),
    h('option', { value: 'xlarge' }, t('textSizeXlarge')),
  );
  textSize.value = ctx.settings.textSize;
  textSize.addEventListener('change', () => {
    const v = isTextSize(textSize.value) ? textSize.value : 'normal';
    applyTextSize(v);
    void updateSettings(ctx, { textSize: v }).then(() => onSaved(false));
  });
  const textSizePreview = h(
    'div',
    { class: 'text-size-preview', 'aria-hidden': 'true', 'data-testid': 'text-size-preview' },
    h('span', { class: 'text-size-preview__word' }, t('textSizePreviewWord')),
    h('span', { class: 'text-size-preview__answer', lang: 'fr' }, t('textSizePreviewAnswer')),
  );

  const field = (id: string, label: string, input: HTMLElement, help: string | null, extra?: HTMLElement) =>
    h('div', { class: 'field' }, h('label', { class: 'field__label muted', for: id }, label), input, extra, help ? h('div', { class: 'field__help muted' }, help) : null);

  return h(
    'section',
    { class: 'card edit-form settings-rows' },
    field('set-daily-limit', t('settingsDailyLimit'), limit, t('settingsDailyLimitHelp', range), limitError),
    field('set-new-per-day', t('settingsNewPerDay'), newPerDay, t('settingsNewPerDayHelp', newRange), newPerDayError),
    field('set-session-length', t('sessionLength'), sessionLen, t('settingsSessionLengthHelp')),
    field('set-answer-mode', t('settingsAnswerMode'), answerMode, t('settingsAnswerModeHelp')),
    typedMaskField,
    field('set-direction', t('settingsDirection'), dir, t('settingsDirectionHelp', { front, back })),
    field('set-onwrong', t('settingsOnWrong'), onWrong, t('settingsOnWrongHelp')),
    field('set-furigana', t('settingsFurigana'), furigana, t('settingsFuriganaHelp')),
    field('set-lang', t('settingsLang'), lang, null),
    field('set-theme', t('settingsTheme'), theme, t('settingsThemeHelp')),
    field('set-text-size', t('settingsTextSize'), textSize, t('settingsTextSizeHelp'), textSizePreview),
    speechField,
  );
}

export async function renderSettings(ctx: AppContext): Promise<void> {
  const [words, seedDeck] = await Promise.all([getWords(ctx.db, ctx.deckId), getDeck(ctx.db, DEFAULT_DECK_ID)]);
  const flash = takeFlash();
  const saved = h('p', { class: 'notice', role: 'alert', 'data-testid': 'settings-error', hidden: true });
  if (flash) showToast(flash);
  // できたお知らせは下のトースト(スクロール位置は動かさない)。エラーは消えないよう画面の上に赤で出す
  const show = (message: string, isError = false) => {
    if (!isError) {
      saved.hidden = true;
      showToast(message);
      return;
    }
    saved.textContent = message;
    saved.classList.add('notice--error');
    saved.hidden = false;
    window.scrollTo(0, 0);
  };
  const afterDataChange = (message: string) => {
    setFlash(message);
    void renderSettings(ctx);
  };
  const onSaved = (rerender: boolean) => {
    if (rerender) {
      // 言語を変えたときは画面の文言を作り直す
      setFlash(t('settingsSaved'));
      void renderSettings(ctx);
      return;
    }
    saved.hidden = true;
    showToast(t('settingsSaved'));
    textarea.value = info();
  };
  const info = () =>
    debugInfoText({
      schemaVersion: String(SCHEMA_VERSION),
      words: String(words.length),
      today: ctx.today(),
      settings: JSON.stringify(ctx.settings),
    });
  const textarea = h('textarea', { class: 'debug', readonly: true, rows: 12 });
  textarea.value = info();
  const status = h('p', { class: 'muted', 'aria-live': 'polite' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(textarea.value);
      status.textContent = t('settingsCopied');
    } catch {
      textarea.focus();
      textarea.select();
      status.textContent = t('settingsCopyFailed');
    }
  };

  mount(
    ctx.root,
    h('header', { class: 'topbar topbar--root' }, h('h1', null, t('settingsTitle'))),
    h(
      'main',
      { class: 'content' },
      saved,
      h(
        'ul',
        { class: 'card link-list' },
        h('li', null, h('a', { href: '#/decks', 'data-testid': 'settings-decks' }, `${t('settingsDecks')}: ${ctx.deck.name}`)),
        // 目標日とペース(開いている単語帳ごと)。§6 の10
        h('li', null, h('a', { href: '#/pace', 'data-testid': 'settings-pace' }, `${t('paceTitle')}: ${ctx.deck.targetDate ?? t('paceNone')}`)),
      ),
      h('h2', null, t('settingsLearning')),
      mascotLine('teach', t('mascotConseilFr'), t('mascotLimitTip')),
      learningSection(ctx, onSaved),
      h('h2', null, t('settingsReminder')),
      reminderSection(ctx, () => onSaved(false), show),
      h('h2', null, t('settingsData')),
      mascotLine('alert', t('mascotAttentionFr'), t('mascotBackupTip')),
      dataSection(ctx, afterDataChange, show, seedDeck?.name ?? DEFAULT_DECK_NAME),
      h('h2', null, t('settingsAbout')),
      h(
        'ul',
        { class: 'card link-list', 'data-testid': 'about-links' },
        h('li', null, h('a', { href: '#/guide?from=settings', 'data-testid': 'about-guide' }, t('aboutGuide'))),
        h('li', null, h('a', { href: '#/legal/terms', 'data-testid': 'about-terms' }, t('aboutTerms'))),
        h('li', null, h('a', { href: '#/legal/privacy', 'data-testid': 'about-privacy' }, t('aboutPrivacy'))),
      ),
      h('h2', null, t('settingsAppInfo')),
      h(
        'section',
        { class: 'card' },
        row(t('settingsVersion'), `v${APP_VERSION}`, 'app-version'),
        row(t('settingsBuild'), formatBuildTime(), 'build-time'),
        row(t('settingsCommit'), COMMIT, 'commit'),
      ),
      // デバッグ情報は普段は閉じておく(開発・問い合わせ用)。エラーがあるときは最初から開く
      h(
        'details',
        { class: 'card debug-details', 'data-testid': 'debug-details', open: getErrors().length > 0 },
        h('summary', null, t('settingsDebug')),
        getErrors().length === 0 ? h('p', { class: 'muted' }, t('settingsNoErrors')) : null,
        textarea,
        status,
        h(
          'div',
          { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: copy }, t('settingsCopy')),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                clearErrors();
                textarea.value = info();
              },
            },
            t('settingsClearErrors'),
          ),
        ),
      ),
    ),
    tabBar('settings'),
  );
}
