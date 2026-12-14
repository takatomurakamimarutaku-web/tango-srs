// 章の管理(#/chapters): 追加、名前の変更、並び替え、削除。
import { addChapter, countWordsByChapter, detachWords, moveChapter, renameChapter, validateChapterName, type ChapterNameError } from '../core/chapters';
import { sortChapters } from '../core/wordFilter';
import type { Chapter, Word } from '../core/types';
import { t } from '../i18n';
import { deleteChapter, getChapters, getWords, newId, putChapters } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { confirmSheet } from './confirm';

const ERR = { nameRequired: 'chaptersErrRequired', nameDuplicate: 'chaptersErrDuplicate' } as const;
const errText = (e: ChapterNameError | null) => (e ? t(ERR[e]) : '');

export async function renderChapters(ctx: AppContext): Promise<void> {
  let chapters: Chapter[] = sortChapters(await getChapters(ctx.db, ctx.deckId));
  let words: Word[] = await getWords(ctx.db, ctx.deckId);
  let editingId: string | null = null;
  let busy = false;

  const status = h('p', { class: 'notice', role: 'status', 'data-testid': 'chapters-status', hidden: true });
  const say = (msg: string) => {
    status.textContent = msg;
    status.hidden = false;
  };

  /** 書き込みを1つずつ行う(二重タップ対策) */
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } finally {
      busy = false;
      draw();
    }
  };

  // 追加フォーム
  const newName = h('input', { type: 'text', class: 'field__input', placeholder: t('chaptersNewPlaceholder'), 'aria-label': t('chaptersNewPlaceholder'), autocomplete: 'off', enterkeyhint: 'done', 'data-testid': 'chapters-new' });
  const newError = h('div', { class: 'field__error', role: 'alert' });
  const add = () =>
    run(async () => {
      const err = validateChapterName(newName.value, chapters, null);
      newError.textContent = errText(err);
      if (err) return;
      const next = addChapter(chapters, newName.value, newId(), ctx.deckId);
      await putChapters(ctx.db, next);
      chapters = next;
      say(t('chaptersAdded', { name: next[next.length - 1].name }));
      newName.value = '';
    });
  newName.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void add();
    }
  });
  const addForm = h(
    'div',
    { class: 'field' },
    h('div', { class: 'row' }, newName, h('button', { type: 'button', class: 'btn btn--primary btn--auto', 'data-testid': 'chapters-add', onclick: () => void add() }, t('chaptersAdd'))),
    newError,
  );

  const listEl = h('ul', { class: 'list group chapter-admin' });

  const move = (id: string, dir: -1 | 1) =>
    run(async () => {
      const next = moveChapter(chapters, id, dir);
      await putChapters(ctx.db, next);
      chapters = next;
    });

  const editPanel = (c: Chapter, count: number): HTMLElement => {
    const input = h('input', { type: 'text', class: 'field__input', 'aria-label': t('chaptersRename'), autocomplete: 'off', enterkeyhint: 'done', 'data-testid': 'chapter-rename-input' });
    input.value = c.name;
    const error = h('div', { class: 'field__error', role: 'alert' });
    const save = () =>
      run(async () => {
        const err = validateChapterName(input.value, chapters, c.id);
        error.textContent = errText(err);
        if (err) return;
        const next = renameChapter(chapters, c.id, input.value);
        const changed = next.find((x) => x.id === c.id)!;
        await putChapters(ctx.db, [changed]);
        chapters = next;
        editingId = null;
        say(t('chaptersRenamed', { name: changed.name }));
      });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void save();
      }
    });
    const remove = () =>
      run(async () => {
        // ユーザーデータを変えるので必ず確認する(CLAUDE.md)
        if (!(await confirmSheet({ message: t('chaptersConfirmDelete', { name: c.name, count }), ok: t('confirmDelete'), danger: true }))) return;
        const detached = detachWords(words, c.id, new Date().toISOString());
        await deleteChapter(ctx.db, c.id, detached);
        const ids = new Map(detached.map((w) => [w.id, w]));
        words = words.map((w) => ids.get(w.id) ?? w);
        chapters = chapters.filter((x) => x.id !== c.id);
        editingId = null;
        say(t('chaptersDeleted', { name: c.name }));
      });
    queueMicrotask(() => input.focus());
    return h(
      'div',
      { class: 'chapter-admin__edit' },
      input,
      error,
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'btn btn--primary', 'data-testid': 'chapter-save', onclick: () => void save() }, t('chaptersSave')),
        h('button', { type: 'button', class: 'btn', onclick: () => { editingId = null; draw(); } }, t('chaptersCancel')),
      ),
      h('button', { type: 'button', class: 'btn btn--danger', 'data-testid': 'chapter-delete', onclick: () => void remove() }, t('chaptersDelete')),
    );
  };

  const draw = () => {
    const counts = countWordsByChapter(words);
    const rows = chapters.map((c, i) => {
      const count = counts.get(c.id) ?? 0;
      return h(
        'li',
        { class: 'chapter-admin__row', 'data-testid': 'chapter-row', 'data-id': c.id },
        h(
          'div',
          { class: 'chapter-admin__main' },
          h(
            'button',
            { type: 'button', class: 'chapter-admin__name', 'aria-expanded': String(editingId === c.id), 'aria-label': `${c.name} ${t('chaptersRename')}`, onclick: () => { editingId = editingId === c.id ? null : c.id; draw(); } },
            h('span', { class: 'chapter-admin__title' }, c.name),
            h('span', { class: 'muted small' }, t('chaptersCount', { count })),
          ),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('chaptersUp'), disabled: i === 0, 'data-testid': 'chapter-up', onclick: () => void move(c.id, -1) }, '↑'),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('chaptersDown'), disabled: i === chapters.length - 1, 'data-testid': 'chapter-down', onclick: () => void move(c.id, 1) }, '↓'),
        ),
        editingId === c.id ? editPanel(c, count) : null,
      );
    });
    listEl.replaceChildren(...rows);
    if (chapters.length === 0) listEl.appendChild(h('li', { class: 'muted center list-empty' }, t('chaptersEmpty')));
    const none = counts.get(null) ?? 0;
    noneEl.textContent = none > 0 ? t('chaptersNoChapterRow', { count: none }) : '';
  };
  const noneEl = h('p', { class: 'muted small' });

  draw();
  mount(
    ctx.root,
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/list' }, `‹ ${t('editBack')}`), h('h1', null, t('chaptersTitle')), h('span', { class: 'topbar__spacer' })),
    h('main', { class: 'content' }, status, addForm, h('p', { class: 'muted small' }, t('chaptersHelp')), listEl, noneEl),
  );
}
