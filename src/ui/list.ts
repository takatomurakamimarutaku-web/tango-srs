// 単語一覧: 検索、1行のチップ(復習対象・要修正・章・レベル)での絞り込み。タップで編集、右上のボタンで追加。
// 右上の「選択」で選択モードにし、選んだ単語の章の移動・レベルの変更・削除をまとめて行う(下の操作バー)。
import { bulkMoveChapter, bulkSetProgress, pickSelected } from '../core/bulk';
import { manualLevels } from '../core/srs';
import type { Progress } from '../core/wordEdit';
import { diffDays } from '../core/date';
import type { Chapter, Word } from '../core/types';
import { EMPTY_QUERY, filterWords, isNewWord, isQueryActive, sortChapters, type LevelFilter, type WordQuery } from '../core/wordFilter';
import { t } from '../i18n';
import { deleteWords, getChapters, getWords, putWords } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { tabBar } from './tabbar';
import { setFlash, takeFlashEntry } from './flash';
import { mascotLine } from './mascot';
import { plainHeadwordWithRuby } from './ruby';
import { confirmSheet } from './confirm';
import { showToast } from './toast';
import { daySeed, listLine } from '../core/mascot';
import { mascotSay } from '../i18n/mascotLines';

// 画面を離れて戻ってきても条件を保つ(アプリを開いている間だけ)
let query: WordQuery = { ...EMPTY_QUERY };
// 選択モードと選んだ単語(一括操作の後の描き直しでは保つ。タブなどから開き直したら解除)
let selecting = false;
let selected = new Set<string>();

function levelBadge(w: Word): HTMLElement {
  if (w.mastered) return h('span', { class: 'badge badge--ok' }, t('listMastered'));
  if (isNewWord(w)) return h('span', { class: 'badge' }, t('listLevelNew'));
  return h('span', { class: 'badge' }, t('listLevelN', { level: w.level ?? '?' }));
}

function dueBadge(w: Word, today: string): HTMLElement | null {
  if (w.mastered || w.nextDue == null) return null;
  const days = diffDays(w.nextDue, today);
  if (days > 0) return h('span', { class: 'badge badge--ng' }, t('listOverdue', { days }));
  if (days === 0) return h('span', { class: 'badge badge--warn' }, t('listDueToday'));
  return h('span', { class: 'badge badge--plain' }, t('listDue', { date: w.nextDue }));
}

function wordItem(w: Word, today: string, furigana: boolean, select: { checked: boolean; onToggle: (on: boolean) => void } | null): HTMLElement {
  let check: HTMLInputElement | null = null;
  if (select) {
    check = h('input', { type: 'checkbox', class: 'word-item__check', 'data-testid': 'word-check', 'aria-label': w.word });
    check.checked = select.checked;
    const c = check;
    c.addEventListener('change', () => {
      c.closest('li')?.classList.toggle('is-selected', c.checked);
      select.onToggle(c.checked);
    });
  }
  return h(
    'li',
    { class: `word-item${select?.checked ? ' is-selected' : ''}`, 'data-testid': 'word-item', 'data-id': w.id },
    h(
      select ? 'label' : 'a',
      select ? { class: 'word-item__link word-item__link--select' } : { class: 'word-item__link', href: `#/word/${encodeURIComponent(w.id)}` },
      check,
      h('div', { class: 'word-item__word' }, ...(furigana ? plainHeadwordWithRuby(w) : [w.word])),
      h('div', { class: 'word-item__sub muted' }, [w.reading, w.meaning].filter((s) => s && s.trim() !== '').join(' · ')),
      h(
        'div',
        { class: 'badges' },
        levelBadge(w),
        dueBadge(w, today),
        w.needsFix ? h('span', { class: 'badge badge--warn' }, t('listNeedsFix')) : null,
      ),
    ),
  );
}

/** ホームの章別の進捗から開くとき: ほかの条件を外して、その章だけに絞り込む('none' = 章なし) */
export function showListChapter(chapter: string): void {
  query = { ...EMPTY_QUERY, chapter };
}

/** 新しい単語の章の初期値: 一覧で章を絞り込んでいればその章 */
export function listChapterForNew(existingIds: readonly string[]): string | null {
  return query.chapter !== 'all' && query.chapter !== 'none' && existingIds.includes(query.chapter) ? query.chapter : null;
}

function select(label: string, value: string, options: [string, string][], onChange: (v: string) => void, testId: string): HTMLElement {
  // チップの形。何も絞り込んでいないときは項目名(章 / レベル)を見せる
  const el = h('select', { class: `chip chip--select${value !== 'all' ? ' is-on' : ''}`, 'data-testid': testId, 'aria-label': label });
  for (const [v, text] of options) {
    const o = h('option', { value: v }, v === 'all' ? label : text);
    if (v === value) o.selected = true;
    el.appendChild(o);
  }
  el.addEventListener('change', () => {
    el.classList.toggle('is-on', el.value !== 'all');
    onChange(el.value);
  });
  return el;
}

function checkbox(label: string, checked: boolean, onChange: (v: boolean) => void, testId: string): HTMLElement {
  const el = h('input', { type: 'checkbox', 'data-testid': testId });
  el.checked = checked;
  el.addEventListener('change', () => onChange(el.checked));
  // チェックボックスは見えなくし、ラベルをチップとして押せるようにする(読み上げとキーボード操作は残る)
  return h('label', { class: 'chip chip--toggle' }, el, h('span', null, label));
}

function parseLevel(v: string): LevelFilter {
  if (v === 'all' || v === 'new' || v === 'mastered') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 'all';
}

function progressLabel(p: Progress): string {
  if (p === 'new') return t('listLevelNew');
  if (p === 'mastered') return t('listMastered');
  return t('listLevelN', { level: p });
}

function parseProgress(v: string): Progress | null {
  if (v === 'new' || v === 'mastered') return v;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

/** 操作バーの選択欄(ボタンの見た目)。選ぶとすぐ onPick を呼び、表示は項目名に戻す。 */
function actionSelect(label: string, options: [string, string][], onPick: (v: string) => void, testId: string): HTMLSelectElement {
  const el = h('select', { class: 'btn btn--select', 'data-testid': testId, 'aria-label': label });
  const head = h('option', { value: '' }, label);
  head.disabled = true;
  head.selected = true;
  el.appendChild(head);
  for (const [v, text] of options) el.appendChild(h('option', { value: v }, text));
  el.addEventListener('change', () => {
    const v = el.value;
    el.value = '';
    if (v !== '') onPick(v);
  });
  return el;
}

export async function renderList(ctx: AppContext): Promise<void> {
  // タブなどから開いたときは選択モードを解除する
  selecting = false;
  selected = new Set();
  await draw(ctx);
}

async function draw(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const [words, chaptersRaw] = await Promise.all([getWords(ctx.db, ctx.deckId), getChapters(ctx.db, ctx.deckId)]);
  const chapters: Chapter[] = sortChapters(chaptersRaw);
  const names = new Map(chapters.map((c) => [c.id, c.name]));
  const flash = takeFlashEntry();
  // ふつうのお知らせ(保存・削除・一括操作の結果)は下のトーストで出す。ヨコンのお礼だけ画面の上に出す
  if (flash && !flash.fr) showToast(flash.message);

  // 存在しない章が条件に残っていたら外す
  if (query.chapter !== 'all' && query.chapter !== 'none' && !names.has(query.chapter)) query = { ...query, chapter: 'all' };

  const countEl = h('p', { class: 'muted small', 'data-testid': 'list-count', 'aria-live': 'polite' });
  const listEl = h('ul', { class: 'list words group' });
  const yokonEl = h('div', { class: 'list-yokon', 'data-testid': 'list-yokon' });
  const clearBtn = h('button', { type: 'button', class: 'link-btn', 'data-testid': 'list-clear' }, t('listClear'));

  // 選択モードの操作バー
  const selCount = h('span', { class: 'bulkbar__count', 'data-testid': 'bulk-count', 'aria-live': 'polite' });
  const selAllBtn = h('button', { type: 'button', class: 'link-btn', 'data-testid': 'bulk-select-all' });
  let shown: Word[] = [];
  const furigana = ctx.deck.front === 'ja' && ctx.settings.furigana !== 'off';
  const bulkControls: (HTMLButtonElement | HTMLSelectElement)[] = [];

  const refreshBulk = () => {
    selCount.textContent = t('listSelectedCount', { count: selected.size });
    const allOn = shown.length > 0 && shown.every((w) => selected.has(w.id));
    selAllBtn.textContent = t(allOn ? 'listSelectNone' : 'listSelectAll');
    selAllBtn.disabled = shown.length === 0;
    for (const c of bulkControls) c.disabled = selected.size === 0;
  };

  const update = () => {
    shown = filterWords(words, chapters, query, today);
    countEl.textContent = t('listCount', { count: shown.length, total: words.length });
    clearBtn.hidden = !isQueryActive(query);
    if (selecting) {
      // 絞り込みで見えなくなった単語は選択から外す(見えない単語を操作しないため)
      const visible = new Set(shown.map((w) => w.id));
      selected = new Set([...selected].filter((id) => visible.has(id)));
    }
    listEl.replaceChildren(
      ...shown.map((w) =>
        wordItem(
          w,
          today,
          furigana,
          selecting
            ? {
                checked: selected.has(w.id),
                onToggle: (on) => {
                  if (on) selected.add(w.id);
                  else selected.delete(w.id);
                  refreshBulk();
                },
              }
            : null,
        ),
      ),
    );
    if (shown.length === 0) listEl.appendChild(h('li', { class: 'muted center list-empty' }, t('listEmpty')));
    // ヨコンのひとこと(1画面に1回。お礼のおじぎを出しているときは出さない)
    const line = flash?.fr ? null : listLine({ total: words.length, shown: shown.length, needsFix: words.filter((w) => w.needsFix).length, filtered: isQueryActive(query), selecting });
    if (!line) yokonEl.replaceChildren();
    else if (yokonEl.dataset.scene !== line.scene) {
      const count = line.scene === 'listFix' ? words.filter((w) => w.needsFix).length : words.length;
      const el = mascotLine(line.pose, ...mascotSay(line.scene, daySeed(today), { count }), line.big);
      if (!line.big) el.classList.add('mascot--tip');
      yokonEl.replaceChildren(el);
    }
    yokonEl.dataset.scene = line?.scene ?? '';
    // 大きく出すのは0語のときだけ。そのときは一覧の下(「該当なし」の下)に置く
    yokonEl.classList.toggle('list-yokon--bottom', !!line?.big);
    if (selecting) refreshBulk();
  };

  const set = (patch: Partial<WordQuery>) => {
    query = { ...query, ...patch };
    update();
  };

  const search = h('input', {
    type: 'search',
    class: 'field__input',
    placeholder: t('listSearch'),
    'aria-label': t('listSearch'),
    enterkeyhint: 'search',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    'data-testid': 'list-search',
  });
  search.value = query.text;
  search.addEventListener('input', () => set({ text: search.value }));
  // 確定(検索キー)でキーボードを閉じ、結果を見やすくする
  search.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') search.blur();
  });

  const levelOptions: [string, string][] = [
    ['all', t('listAll')],
    ['new', t('listLevelNew')],
    ...manualLevels().map((l): [string, string] => [String(l), t('listLevelN', { level: l })]),
    ['mastered', t('listMastered')],
  ];
  const chapterOptions: [string, string][] = [['all', t('listAll')], ...chapters.map((c): [string, string] => [c.id, c.name])];
  if (words.some((w) => w.chapterId == null)) chapterOptions.push(['none', t('noChapter')]);

  // 「選択」は件数の行に置く(右上はフランス語だと幅が足りないため)
  const selectBtn =
    !selecting && words.length > 0
      ? h('button', { type: 'button', class: 'link-btn', 'data-testid': 'list-select', 'aria-label': t('listSelectAria'), onclick: () => setSelecting(true) }, t('listSelect'))
      : null;
  const filters = h('div', { class: 'filters' });
  const buildFilters = () => {
    filters.replaceChildren(
      search,
      h(
        'div',
        { class: 'chips', role: 'group', 'aria-label': t('listFilters') },
        checkbox(t('listDueChip'), query.dueOnly, (v) => set({ dueOnly: v }), 'list-due'),
        checkbox(t('listNeedsFixChip'), query.needsFixOnly, (v) => set({ needsFixOnly: v }), 'list-needsfix'),
        select(t('listChapter'), query.chapter, chapterOptions, (v) => set({ chapter: v }), 'list-chapter'),
        select(t('listLevel'), String(query.level), levelOptions, (v) => set({ level: parseLevel(v) }), 'list-level'),
      ),
      h('div', { class: 'row between' }, countEl, h('div', { class: 'filters__links' }, clearBtn, selectBtn)),
    );
  };
  clearBtn.addEventListener('click', () => {
    query = { ...EMPTY_QUERY };
    search.value = '';
    buildFilters();
    update();
  });

  selAllBtn.addEventListener('click', () => {
    const allOn = shown.length > 0 && shown.every((w) => selected.has(w.id));
    selected = allOn ? new Set() : new Set(shown.map((w) => w.id));
    update();
  });

  // 一括操作の後: お知らせを出して描き直す(選択モードはそのまま。削除の後は解除)
  const after = async (message: string) => {
    setFlash(message);
    await draw(ctx);
  };
  const run = async (task: () => Promise<void>) => {
    for (const c of bulkControls) c.disabled = true;
    try {
      await task();
    } finally {
      if (ctx.root.contains(selCount)) refreshBulk();
    }
  };

  const moveOptions: [string, string][] = [...chapters.map((c): [string, string] => [c.id, c.name]), ['none', t('noChapter')]];
  const moveSel = actionSelect(t('listBulkMove'), moveOptions, (v) =>
    run(async () => {
      const chapterId = v === 'none' ? null : v;
      const changed = bulkMoveChapter(pickSelected(words, selected), chapterId, new Date().toISOString());
      await putWords(ctx.db, changed);
      const name = chapterId == null ? t('noChapter') : (names.get(chapterId) ?? '');
      await after(changed.length === 0 ? t('listBulkNoChange') : t('listBulkMoved', { count: changed.length, chapter: name }));
    }),
  'bulk-move');

  const levelSel = actionSelect(t('listBulkLevel'), levelOptions.filter(([v]) => v !== 'all'), (v) =>
    run(async () => {
      const p = parseProgress(v);
      if (p == null) return;
      const label = progressLabel(p);
      if (!(await confirmSheet({ message: t('listBulkConfirmLevel', { count: selected.size, level: label }), ok: t('confirmChange') }))) return;
      const changed = bulkSetProgress(pickSelected(words, selected), p, today, new Date().toISOString());
      await putWords(ctx.db, changed);
      await after(changed.length === 0 ? t('listBulkNoChange') : t('listBulkLevelDone', { count: changed.length, level: label }));
    }),
  'bulk-level');

  const deleteBtn = h('button', { type: 'button', class: 'btn btn--bulk-delete', 'data-testid': 'bulk-delete' }, t('listBulkDelete'));
  deleteBtn.addEventListener('click', () =>
    run(async () => {
      const targets = pickSelected(words, selected);
      if (targets.length === 0) return;
      // ユーザーデータを消すので必ず確認する(CLAUDE.md)。学習履歴は1語の削除と同じく残す
      if (!(await confirmSheet({ message: t('listBulkConfirmDelete', { count: targets.length }), ok: t('confirmDelete'), danger: true }))) return;
      await deleteWords(ctx.db, targets.map((w) => w.id));
      selecting = false;
      selected = new Set();
      await after(t('listBulkDeleted', { count: targets.length }));
    }),
  );
  bulkControls.push(moveSel, levelSel, deleteBtn);

  const setSelecting = (on: boolean) => {
    selecting = on;
    selected = new Set();
    void draw(ctx);
  };

  buildFilters();
  update();

  const topActions = selecting
    ? h('div', { class: 'topbar__actions' }, h('button', { type: 'button', class: 'link-btn topbar__done', 'data-testid': 'list-select-done', onclick: () => setSelecting(false) }, t('listSelectDone')))
    : h(
        'div',
        { class: 'topbar__actions' },
        h('a', { class: 'topbar__link', href: '#/chapters', 'data-testid': 'nav-chapters' }, t('navChapters')),
        h('button', { type: 'button', class: 'btn btn--primary btn--add', 'data-testid': 'list-add', 'aria-label': t('listAdd'), onclick: () => ctx.navigate('#/word/new') }, `+ ${t('listAddShort')}`),
      );

  const bottom = selecting
    ? h(
        'div',
        { class: 'bulkbar', role: 'group', 'aria-label': t('listBulkActions'), 'data-testid': 'bulkbar' },
        h('div', { class: 'row between bulkbar__head' }, selCount, selAllBtn),
        h('div', { class: 'bulkbar__buttons' }, moveSel, levelSel, deleteBtn),
      )
    : tabBar('list');
  if (selecting) refreshBulk();

  mount(
    ctx.root,
    h(
      'header',
      { class: 'topbar topbar--root' },
      h('h1', null, t('listTitle')),
      topActions,
    ),
    h('main', { class: `content${selecting ? ' is-selecting' : ''}` }, flash?.fr ? mascotLine('bow', flash.fr, flash.message) : null, filters, h('div', { class: 'list-body' }, yokonEl, listEl)),
    bottom,
  );
}
