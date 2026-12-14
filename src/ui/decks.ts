// 単語帳の管理(#/decks): 切り替え、追加、名前と言語の変更、削除。
import { DECK_LANGS, createDeck, updateDeck, validateDeckName, type DeckNameError } from '../core/deck';
import type { Deck } from '../core/types';
import { langName, t } from '../i18n';
import { countByDeck, deleteDeck, getActiveDeckId, getDeck, getDecks, newId, putDeck, setActiveDeckId } from '../db/repo';
import type { AppContext } from './app';
import { h, mount } from './dom';
import { setFlash } from './flash';
import { confirmSheet } from './confirm';

const ERR = { empty: 'decksErrEmpty', tooLong: 'decksErrTooLong', duplicate: 'decksErrDuplicate' } as const;
const errText = (e: DeckNameError | null) => (e ? t(ERR[e]) : '');

/** 開く単語帳を変える。ctx の deckId と deck をそろえて変える。 */
export async function openDeck(ctx: AppContext, deck: Deck): Promise<void> {
  await setActiveDeckId(ctx.db, deck.id);
  ctx.deckId = deck.id;
  ctx.deck = deck;
}

/** DB に保存されている「開いている単語帳」を読み直す(復元・削除のあと)。 */
export async function reloadActiveDeck(ctx: AppContext): Promise<void> {
  const id = await getActiveDeckId(ctx.db);
  ctx.deckId = id;
  ctx.deck = (await getDeck(ctx.db, id))!;
}

function langSelect(id: string, value: string, label: string): HTMLSelectElement {
  const sel = h('select', { id, class: 'field__input', 'aria-label': label, 'data-testid': id });
  const codes: string[] = [...DECK_LANGS];
  // 一覧に無い言語(バックアップから来たものなど)も選べるようにする
  if (!codes.includes(value)) codes.push(value);
  for (const c of codes) sel.appendChild(h('option', { value: c }, langName(c)));
  sel.value = value;
  return sel;
}

/** 名前・表の言語・裏の言語の入力欄。 */
function deckFields(prefix: string, init: { name: string; front: string; back: string }) {
  const name = h('input', { id: `${prefix}-name`, type: 'text', class: 'field__input', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('decksNamePlaceholder'), 'data-testid': `${prefix}-name` });
  name.value = init.name;
  const front = langSelect(`${prefix}-front`, init.front, t('decksFront'));
  const back = langSelect(`${prefix}-back`, init.back, t('decksBack'));
  const error = h('div', { class: 'field__error', role: 'alert' });
  const el = h(
    'div',
    { class: 'deck-form' },
    h('label', { class: 'field' }, h('span', { class: 'field__label muted' }, t('decksName')), name),
    h(
      'div',
      { class: 'row deck-form__langs' },
      h('label', { class: 'field' }, h('span', { class: 'field__label muted' }, t('decksFront')), front),
      h('span', { class: 'deck-form__arrow', 'aria-hidden': 'true' }, '→'),
      h('label', { class: 'field' }, h('span', { class: 'field__label muted' }, t('decksBack')), back),
    ),
    error,
  );
  return { el, name, error, value: () => ({ name: name.value, front: front.value, back: back.value }) };
}

export async function renderDecks(ctx: AppContext): Promise<void> {
  let decks = await getDecks(ctx.db);
  const counts = new Map<string, number>();
  for (const d of decks) counts.set(d.id, await countByDeck(ctx.db, 'words', d.id));
  let editingId: string | null = null;
  let busy = false;

  const status = h('p', { class: 'notice', role: 'status', 'data-testid': 'decks-status', hidden: true });
  const say = (msg: string) => {
    status.textContent = msg;
    status.hidden = false;
  };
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

  const open = (d: Deck) =>
    run(async () => {
      await openDeck(ctx, d);
      setFlash(t('decksOpened', { name: d.name }));
      ctx.navigate('#/');
    });

  // 追加フォーム(既定は 日本語 → 英語)
  const addFields = deckFields('deck-new', { name: '', front: ctx.deck.front, back: 'en' });
  const add = () =>
    run(async () => {
      const v = addFields.value();
      const err = validateDeckName(v.name, decks, null);
      addFields.error.textContent = errText(err);
      if (err) return;
      const deck = createDeck(decks, v, newId(), new Date().toISOString());
      await putDeck(ctx.db, deck);
      await openDeck(ctx, deck);
      setFlash(t('decksCreated', { name: deck.name }));
      ctx.navigate('#/');
    });

  const editPanel = (d: Deck): HTMLElement => {
    const f = deckFields('deck-edit', d);
    const save = () =>
      run(async () => {
        const v = f.value();
        const err = validateDeckName(v.name, decks, d.id);
        f.error.textContent = errText(err);
        if (err) return;
        const next = updateDeck(d, v, new Date().toISOString());
        await putDeck(ctx.db, next);
        decks = decks.map((x) => (x.id === d.id ? next : x));
        if (ctx.deckId === d.id) ctx.deck = next;
        editingId = null;
        say(t('decksSaved', { name: next.name }));
      });
    const remove = () =>
      run(async () => {
        // ユーザーデータを消すので必ず確認する(CLAUDE.md)
        const logs = await countByDeck(ctx.db, 'reviewLogs', d.id);
        if (!(await confirmSheet({ message: t('decksConfirmDelete', { name: d.name, words: counts.get(d.id) ?? 0, logs }), ok: t('confirmDelete'), danger: true }))) return;
        if (!(await deleteDeck(ctx.db, d.id))) return;
        decks = decks.filter((x) => x.id !== d.id);
        await reloadActiveDeck(ctx);
        editingId = null;
        say(t('decksDeleted', { name: d.name }));
      });
    queueMicrotask(() => f.name.focus());
    return h(
      'div',
      { class: 'deck__edit' },
      f.el,
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'btn btn--primary', 'data-testid': 'deck-save', onclick: () => void save() }, t('decksSave')),
        h('button', { type: 'button', class: 'btn', onclick: () => { editingId = null; draw(); } }, t('decksCancel')),
      ),
      decks.length > 1
        ? h('button', { type: 'button', class: 'btn btn--danger', 'data-testid': 'deck-delete', onclick: () => void remove() }, t('decksDelete'))
        : h('p', { class: 'muted small' }, t('decksLastOne')),
    );
  };

  const listEl = h('ul', { class: 'list group decks' });
  const draw = () => {
    listEl.replaceChildren(
      ...decks.map((d) => {
        const active = d.id === ctx.deckId;
        return h(
          'li',
          { class: `deck${active ? ' deck--active' : ''}`, 'data-testid': 'deck-row', 'data-id': d.id },
          h(
            'div',
            { class: 'deck__main' },
            h(
              'div',
              { class: 'deck__text' },
              h('div', { class: 'deck__name' }, d.name, active ? h('span', { class: 'badge badge--ok deck__badge', 'data-testid': 'deck-active' }, t('decksActive')) : null),
              h('div', { class: 'muted small' }, `${t('dirPair', { from: langName(d.front), to: langName(d.back) })}・${t('decksCount', { count: counts.get(d.id) ?? 0 })}`),
            ),
            active ? null : h('button', { type: 'button', class: 'btn btn--primary btn--auto', 'data-testid': 'deck-open', onclick: () => void open(d) }, t('decksOpen')),
            h(
              'button',
              { type: 'button', class: 'btn btn--auto', 'aria-expanded': String(editingId === d.id), 'data-testid': 'deck-edit', onclick: () => { editingId = editingId === d.id ? null : d.id; draw(); } },
              t('decksEdit'),
            ),
          ),
          editingId === d.id ? editPanel(d) : null,
        );
      }),
    );
  };
  draw();

  mount(
    ctx.root,
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/' }, `‹ ${t('navHome')}`), h('h1', null, t('decksTitle')), h('span', { class: 'topbar__spacer' })),
    h(
      'main',
      { class: 'content' },
      status,
      h('p', { class: 'muted small' }, t('decksHelp')),
      listEl,
      h('h2', null, t('decksAddTitle')),
      h(
        'section',
        { class: 'card deck-add' },
        addFields.el,
        h('button', { type: 'button', class: 'btn btn--primary', 'data-testid': 'deck-add', onclick: () => void add() }, t('decksAdd')),
      ),
    ),
  );
}
