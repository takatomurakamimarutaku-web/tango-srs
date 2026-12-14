// 単語の追加・編集・削除(#/word/new、#/word/<id>)。
import { manualLevels } from '../core/srs';
import { sortChapters } from '../core/wordFilter';
import {
  applyForm,
  emptyForm,
  findDuplicates,
  formFromWord,
  isFormDirty,
  validateForm,
  type FormError,
  type Progress,
  type WordForm,
} from '../core/wordEdit';
import type { Word } from '../core/types';
import { t } from '../i18n';
import type { MessageKey } from '../i18n/ja';
import { deleteWord, getChapters, getWord, getWords, newId, putWord } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { mascotSay } from '../i18n/mascotLines';
import { setFlash } from './flash';
import { romajiToHiragana } from '../core/furigana';
import { headwordContent } from './ruby';
import { listChapterForNew } from './list';
import { dictionaryPanel } from './dictionary';
import { frontQuery } from '../core/dictionary';
import { confirmSheet } from './confirm';

const ERROR_TEXT: Record<FormError, MessageKey> = {
  wordRequired: 'editErrWordRequired',
  meaningRequired: 'editErrMeaningRequired',
  nextDueInvalid: 'editErrNextDueInvalid',
  levelInvalid: 'editErrLevelInvalid',
};
const ERROR_FIELD: Record<FormError, keyof WordForm> = {
  wordRequired: 'word',
  meaningRequired: 'meaning',
  nextDueInvalid: 'nextDue',
  levelInvalid: 'progress',
};

type Field = { wrap: HTMLElement; input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement; error: HTMLElement; note?: HTMLElement };

function field(label: string, input: Field['input'], opts: { required?: boolean; help?: string; testId: string }): Field {
  input.classList.add('field__input');
  input.setAttribute('data-testid', opts.testId);
  input.id = opts.testId;
  const error = h('div', { class: 'field__error', role: 'alert' });
  const note = h('div', { class: 'field__note' });
  const wrap = h(
    'div',
    { class: 'field' },
    h('label', { class: 'field__label muted', for: opts.testId }, label, opts.required ? h('span', { class: 'field__req' }, ` ${t('editRequired')}`) : null),
    input,
    opts.help ? h('div', { class: 'field__help muted' }, opts.help) : null,
    note,
    error,
  );
  return { wrap, input, error, note };
}

function textInput(value: string, attrs: Record<string, unknown> = {}): HTMLInputElement {
  const el = h('input', { type: 'text', autocomplete: 'off', ...attrs });
  el.value = value;
  return el;
}

function parseProgress(v: string): Progress {
  if (v === 'new' || v === 'mastered') return v;
  return Number(v);
}

export async function renderEdit(ctx: AppContext, id: string | null): Promise<void> {
  const [existing, words, chaptersRaw] = await Promise.all([id ? getWord(ctx.db, id) : Promise.resolve(undefined), getWords(ctx.db, ctx.deckId), getChapters(ctx.db, ctx.deckId)]);
  const chapters = sortChapters(chaptersRaw);
  const chapterName = (cid: string | null) => (cid == null ? t('noChapter') : (chapters.find((c) => c.id === cid)?.name ?? cid));

  const back = h('button', { type: 'button', class: 'topbar__link link-btn', 'data-testid': 'edit-back' }, `‹ ${t('editBack')}`);
  const header = (title: string) => h('header', { class: 'topbar' }, back, h('h1', null, title), h('span', { class: 'topbar__spacer' }));

  if (id && !existing) {
    back.addEventListener('click', () => ctx.navigate('#/list'));
    mount(ctx.root, header(t('editTitleEdit')), h('main', { class: 'content' }, h('p', { class: 'muted center' }, t('editNotFound'))));
    return;
  }

  const base: Word | null = existing ?? null;
  const initial: WordForm = base ? formFromWord(base) : emptyForm(listChapterForNew(chapters.map((c) => c.id)));
  const form: WordForm = { ...initial };

  // 入力欄
  const fWord = field(t('editWord'), textInput(form.word, { enterkeyhint: 'next' }), { required: true, testId: 'edit-word' });
  const fFocus = field(t('editFocus'), textInput(form.focus, { enterkeyhint: 'next' }), { help: t('editFocusHelp'), testId: 'edit-focus' });
  const fReading = field(t('editReading'), textInput(form.reading, { autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'next' }), { help: t('editReadingHelp'), testId: 'edit-reading' });
  // ふりがなの確認: 見出し語・注目語・読みから作ったふりがなを表示する(設定で「表示しない」なら出さない)
  const furiganaPreview = h('div', { class: 'field__help furigana-preview', 'data-testid': 'edit-furigana' });
  if (ctx.deck.front === 'ja' && ctx.settings.furigana !== 'off') fReading.wrap.appendChild(furiganaPreview);
  const fMeaning = field(t('editMeaning'), textInput(form.meaning, { lang: ctx.deck.back, autocapitalize: 'off', enterkeyhint: 'next' }), { required: true, testId: 'edit-meaning' });

  // 辞書で調べる: 入力中の注目語(無ければ見出し語)と意味で引く
  const dict = dictionaryPanel(() => [
    { text: frontQuery({ word: fWord.input.value, focus: fFocus.input.value }), lang: ctx.deck.front, otherLang: ctx.deck.back },
    { text: fMeaning.input.value, lang: ctx.deck.back, otherLang: ctx.deck.front },
  ], 'edit-dict');
  fMeaning.wrap.appendChild(dict.el);
  for (const el of [fWord.input, fFocus.input, fMeaning.input]) el.addEventListener('input', dict.refresh);

  const chapterSel = h('select');
  for (const c of chapters) chapterSel.appendChild(h('option', { value: c.id }, c.name));
  chapterSel.appendChild(h('option', { value: '' }, t('noChapter')));
  // 一覧に無い章IDを持つ単語でも値を失わないようにする
  if (form.chapterId && !chapters.some((c) => c.id === form.chapterId)) chapterSel.appendChild(h('option', { value: form.chapterId }, form.chapterId));
  chapterSel.value = form.chapterId ?? '';
  const fChapter = field(t('editChapter'), chapterSel, { testId: 'edit-chapter' });

  const memo = h('textarea', { rows: 3 });
  memo.value = form.memo;
  const fMemo = field(t('editMemo'), memo, { testId: 'edit-memo' });

  const needsFix = h('input', { type: 'checkbox', 'data-testid': 'edit-needsfix' });
  needsFix.checked = form.needsFix;
  const needsFixRow = h('label', { class: 'check' }, needsFix, h('span', null, t('editNeedsFix')));

  const progressSel = h('select');
  const progressOptions: [string, string][] = [
    ['new', t('listLevelNew')],
    ...manualLevels().map((l): [string, string] => [String(l), t('listLevelN', { level: l })]),
    ['mastered', t('listMastered')],
  ];
  for (const [v, text] of progressOptions) progressSel.appendChild(h('option', { value: v }, text));
  progressSel.value = String(form.progress);
  const fProgress = field(t('editProgress'), progressSel, { testId: 'edit-progress' });

  const nextDue = h('input', { type: 'date' });
  nextDue.value = form.nextDue;
  const fNextDue = field(t('editNextDue'), nextDue, { help: t('editNextDueHelp'), testId: 'edit-nextdue' });

  const fields: Partial<Record<keyof WordForm, Field>> = {
    word: fWord,
    focus: fFocus,
    reading: fReading,
    meaning: fMeaning,
    progress: fProgress,
    nextDue: fNextDue,
  };

  const read = () => {
    form.word = fWord.input.value;
    form.focus = fFocus.input.value;
    form.reading = fReading.input.value;
    form.meaning = fMeaning.input.value;
    form.chapterId = chapterSel.value === '' ? null : chapterSel.value;
    form.memo = memo.value;
    form.needsFix = needsFix.checked;
    form.progress = parseProgress(progressSel.value);
    form.nextDue = nextDue.value;
  };

  // 入力中の注意(保存は止めない)
  const refreshNotes = () => {
    read();
    const dups = findDuplicates(words, form.word, base?.id ?? null);
    fWord.note!.textContent = dups.length ? t('editDuplicate', { chapters: dups.map((d) => chapterName(d.chapterId)).join(t('joinSep')) }) : '';
    const focus = form.focus.trim();
    fFocus.note!.textContent = focus !== '' && form.word.trim() !== '' && !form.word.includes(focus) ? t('editFocusNotFound') : '';
    fNextDue.wrap.hidden = typeof form.progress !== 'number';
    refreshFurigana();
  };
  const refreshFurigana = () => {
    const w = { word: form.word.trim(), focus: form.focus.trim() || null, reading: form.reading.trim() || null };
    const label = h('span', { class: 'muted' }, `${t('editFuriganaPreview')}: `);
    if (!w.reading || w.word === '') {
      furiganaPreview.replaceChildren(label, h('span', { class: 'muted' }, t('editFuriganaNone')));
    } else if (!romajiToHiragana(w.reading)) {
      furiganaPreview.replaceChildren(label, h('span', { class: 'muted' }, t('editFuriganaUnknown')));
    } else {
      furiganaPreview.replaceChildren(label, h('span', { class: 'furigana-preview__word' }, ...headwordContent(w, true, 'furigana-preview__alt')));
    }
  };
  for (const el of [fWord.input, fFocus.input, fReading.input]) el.addEventListener('input', refreshNotes);
  progressSel.addEventListener('change', refreshNotes);

  const showErrors = (errors: FormError[]) => {
    for (const f of Object.values(fields)) {
      f!.error.textContent = '';
      f!.input.removeAttribute('aria-invalid');
    }
    for (const e of errors) {
      const f = fields[ERROR_FIELD[e]];
      if (!f) continue;
      f.error.textContent = t(ERROR_TEXT[e]);
      f.input.setAttribute('aria-invalid', 'true');
    }
    if (errors.length) {
      const first = fields[ERROR_FIELD[errors[0]]];
      first?.wrap.scrollIntoView({ block: 'center' });
    }
  };

  const saveBtn = h('button', { type: 'button', class: 'btn btn--primary', 'data-testid': 'edit-save' }, t('editSave'));
  saveBtn.addEventListener('click', async () => {
    read();
    const errors = validateForm(form);
    showErrors(errors);
    if (errors.length) return;
    saveBtn.disabled = true;
    try {
      const saved = applyForm(base, form, { id: newId(), deckId: ctx.deckId, nowIso: new Date().toISOString(), today: ctx.today() });
      await putWord(ctx.db, saved);
      if (base) setFlash(t('editSaved', { word: saved.word }));
      else {
        // 追加したときは、ヨコンがおじぎでひとこと
        const [fr, text] = mascotSay('wordAdded', Math.floor(Math.random() * 1000));
        setFlash(text, fr);
      }
      ctx.navigate('#/list');
    } finally {
      saveBtn.disabled = false;
    }
  });

  back.addEventListener('click', async () => {
    read();
    if (isFormDirty(initial, form) && !(await confirmSheet({ message: t('editConfirmDiscard'), ok: t('confirmDiscard'), danger: true }))) return;
    ctx.navigate('#/list');
  });

  const deleteBtn = base
    ? h('button', { type: 'button', class: 'btn btn--danger', 'data-testid': 'edit-delete' }, t('editDelete'))
    : null;
  deleteBtn?.addEventListener('click', async () => {
    if (!base) return;
    // ユーザーデータを消すので必ず確認する(CLAUDE.md)
    if (!(await confirmSheet({ message: t('editConfirmDelete', { word: base.word }), ok: t('confirmDelete'), danger: true }))) return;
    deleteBtn.disabled = true;
    try {
      await deleteWord(ctx.db, base.id);
      setFlash(t('editDeleted', { word: base.word }));
      ctx.navigate('#/list');
    } finally {
      deleteBtn.disabled = false;
    }
  });

  const info = base
    ? h(
        'section',
        { class: 'card edit-info' },
        h('div', { class: 'kv' }, h('span', { class: 'muted' }, t('editLast')), h('span', { class: 'kv__v' }, base.lastReviewed ?? t('listNone'))),
        h('div', { class: 'kv' }, h('span', { class: 'muted' }, t('editCreated')), h('span', { class: 'kv__v' }, base.createdAt.slice(0, 10))),
      )
    : null;

  mount(
    ctx.root,
    header(t(base ? 'editTitleEdit' : 'editTitleNew')),
    h(
      'main',
      { class: 'content' },
      h(
        'form',
        { class: 'edit-form', novalidate: true, onsubmit: (ev: Event) => ev.preventDefault() },
        fWord.wrap,
        fFocus.wrap,
        fReading.wrap,
        fMeaning.wrap,
        fChapter.wrap,
        fMemo.wrap,
        needsFixRow,
        fProgress.wrap,
        fNextDue.wrap,
      ),
      info,
      deleteBtn,
    ),
    h('footer', { class: 'actions' }, saveBtn),
  );
  refreshNotes();
  if (!base) fWord.input.focus();
}
