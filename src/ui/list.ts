// 単語一覧: 検索、1行のチップ(復習対象・要修正・章・レベル)での絞り込み。タップで編集、右上のボタンで追加。
import { manualLevels } from '../core/srs';
import { diffDays } from '../core/date';
import type { Chapter, Word } from '../core/types';
import { EMPTY_QUERY, filterWords, isNewWord, isQueryActive, sortChapters, type LevelFilter, type WordQuery } from '../core/wordFilter';
import { t } from '../i18n';
import { getChapters, getWords } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { tabBar } from './tabbar';
import { takeFlashEntry } from './flash';
import { mascotLine } from './mascot';
import { plainHeadwordWithRuby } from './ruby';

// 画面を離れて戻ってきても条件を保つ(アプリを開いている間だけ)
let query: WordQuery = { ...EMPTY_QUERY };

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

function wordItem(w: Word, today: string, furigana: boolean): HTMLElement {
  return h(
    'li',
    { class: 'word-item', 'data-testid': 'word-item', 'data-id': w.id },
    h(
      'a',
      { class: 'word-item__link', href: `#/word/${encodeURIComponent(w.id)}` },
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

export async function renderList(ctx: AppContext): Promise<void> {
  const today = ctx.today();
  const [words, chaptersRaw] = await Promise.all([getWords(ctx.db, ctx.deckId), getChapters(ctx.db, ctx.deckId)]);
  const chapters: Chapter[] = sortChapters(chaptersRaw);
  const names = new Map(chapters.map((c) => [c.id, c.name]));
  const flash = takeFlashEntry();

  // 存在しない章が条件に残っていたら外す
  if (query.chapter !== 'all' && query.chapter !== 'none' && !names.has(query.chapter)) query = { ...query, chapter: 'all' };

  const countEl = h('p', { class: 'muted small', 'data-testid': 'list-count', 'aria-live': 'polite' });
  const listEl = h('ul', { class: 'list words group' });
  const clearBtn = h('button', { type: 'button', class: 'link-btn', 'data-testid': 'list-clear' }, t('listClear'));

  const update = () => {
    const shown = filterWords(words, chapters, query, today);
    countEl.textContent = t('listCount', { count: shown.length, total: words.length });
    clearBtn.hidden = !isQueryActive(query);
    listEl.replaceChildren(...shown.map((w) => wordItem(w, today, ctx.deck.front === 'ja' && ctx.settings.furigana !== 'off')));
    if (shown.length === 0) listEl.appendChild(h('li', { class: 'muted center list-empty' }, t('listEmpty')));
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
      h('div', { class: 'row between' }, countEl, clearBtn),
    );
  };
  clearBtn.addEventListener('click', () => {
    query = { ...EMPTY_QUERY };
    search.value = '';
    buildFilters();
    update();
  });

  buildFilters();
  update();

  mount(
    ctx.root,
    h(
      'header',
      { class: 'topbar topbar--root' },
      h('h1', null, t('listTitle')),
      h(
        'div',
        { class: 'topbar__actions' },
        h('a', { class: 'topbar__link', href: '#/chapters', 'data-testid': 'nav-chapters' }, t('navChapters')),
        h('button', { type: 'button', class: 'btn btn--primary btn--add', 'data-testid': 'list-add', 'aria-label': t('listAdd'), onclick: () => ctx.navigate('#/word/new') }, `+ ${t('listAddShort')}`),
      ),
    ),
    h('main', { class: 'content' }, flash ? (flash.fr ? mascotLine('happy', flash.fr, flash.message) : h('p', { class: 'notice', role: 'status', 'data-testid': 'flash' }, flash.message)) : null, filters, listEl),
    tabBar('list'),
  );
}
