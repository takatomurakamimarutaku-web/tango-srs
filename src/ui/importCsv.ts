// CSV を取り込む画面(#/import)。形式を選ぶ → ファイルを選ぶ → 内容の確認 → 取り込む。
// 形式は Oboé標準CSV(以前の汎用CSVを含む)と Notion の CSV。取り込み先は開いている単語帳。
import { GENERIC_TEMPLATE, decodeCsvBytes, planGenericImport } from '../core/genericCsv';
import { hasChanges, planNotionImport, type CsvImportError, type CsvWarning, type ImportPlan } from '../core/notionCsv';
import { t } from '../i18n';
import { downloadText } from './backup';
import { getChapters, getWords, newId } from '../db/repo';
import { applyNotionImport } from '../db/notionImport';
import type { AppContext } from './app';
import { reportError } from './debug';
import { h, mount } from './dom';
import { setFlash } from './flash';

const MAX_WARNINGS = 20;
const MAX_PREVIEW = 10;

type CsvFormat = 'generic' | 'notion';

function errorText(e: CsvImportError, format: CsvFormat): string {
  switch (e.code) {
    case 'empty':
      return t('csvErrEmpty');
    case 'noRows':
      return t('csvErrNoRows');
    case 'columns':
      return format === 'notion' ? t('csvErrColumns', { columns: e.missing.join(', ') }) : t('csvErrColumnsGeneric');
  }
}

function warningText(w: CsvWarning): string {
  switch (w.code) {
    case 'noWord':
      return t('csvWarnNoWord', { row: w.row });
    case 'noMeaning':
      return t('csvWarnNoMeaning', { row: w.row, word: w.word });
    case 'duplicate':
      return t('csvWarnDuplicate', { row: w.row, word: w.word });
    case 'level':
      return t('csvWarnLevel', { row: w.row, word: w.word, value: w.value });
    case 'date':
      return t('csvWarnDate', { row: w.row, word: w.word, column: w.column, value: w.value });
    case 'value':
      return t('csvWarnValue', { row: w.row, word: w.word, column: w.column, value: w.value });
  }
}

export async function renderImportCsv(ctx: AppContext): Promise<void> {
  let format: CsvFormat = location.hash.includes('notion') ? 'notion' : 'generic';
  let fileName = '';
  let text: string | null = null;
  let busy = false;

  const status = h('p', { class: 'notice', role: 'status', 'data-testid': 'csv-status', hidden: true });
  const say = (msg: string, isError = false) => {
    status.textContent = msg;
    status.classList.toggle('notice--error', isError);
    status.hidden = false;
  };

  const update = h('input', { type: 'checkbox', id: 'csv-update', 'data-testid': 'csv-update' });
  const progress = h('input', { type: 'checkbox', id: 'csv-progress', 'data-testid': 'csv-progress' });
  const preview = h('div', { class: 'csv-preview', 'data-testid': 'csv-preview' });

  const fileInput = h('input', { type: 'file', accept: '.csv,text/csv,text/comma-separated-values', hidden: true, 'data-testid': 'csv-file' });

  const run = async (plan: ImportPlan) => {
    if (busy) return;
    busy = true;
    try {
      const nowIso = new Date().toISOString();
      await applyNotionImport(ctx.db, plan, nowIso, fileName);
      setFlash(t('csvDone', { added: plan.added.length, updated: plan.updated.length }));
      ctx.navigate('#/list');
    } catch (err) {
      reportError(err, 'csv import');
      say(t('csvErrWrite'), true);
    } finally {
      busy = false;
    }
  };

  /** 選んだファイルと「更新する」の選択から、取り込む内容を作って表示する */
  const draw = async () => {
    preview.replaceChildren();
    if (text == null) return;
    const [words, chapters] = await Promise.all([getWords(ctx.db, ctx.deckId), getChapters(ctx.db, ctx.deckId)]);
    const base = { updateExisting: update.checked, nowIso: new Date().toISOString(), newId, deckId: ctx.deckId };
    const r =
      format === 'notion'
        ? planNotionImport(text, { words, chapters }, base)
        : planGenericImport(text, { words, chapters }, { ...base, updateProgress: progress.checked, today: ctx.today() });
    if (!r.ok) {
      say(errorText(r.error, format), true);
      return;
    }
    status.hidden = true;
    const p = r.plan;
    const kv = (label: string, value: string | number, testId: string) =>
      h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, label), h('span', { class: 'kv__v', 'data-testid': testId }, String(value)));
    const warnings = p.warnings.slice(0, MAX_WARNINGS).map((w) => h('li', null, warningText(w)));
    if (p.warnings.length > MAX_WARNINGS) warnings.push(h('li', { class: 'muted' }, t('csvMore', { count: p.warnings.length - MAX_WARNINGS })));
    const added = p.added.slice(0, MAX_PREVIEW).map((w) => h('li', null, h('span', { class: 'csv-preview__word' }, w.word), ' ', h('span', { class: 'muted' }, w.meaning)));
    if (p.added.length > MAX_PREVIEW) added.push(h('li', { class: 'muted' }, t('csvMore', { count: p.added.length - MAX_PREVIEW })));
    const can = hasChanges(p);

    mount(
      preview,
      h(
        'section',
        { class: 'card' },
        kv(t('csvFile'), fileName, 'csv-file-name'),
        kv(t('csvRows'), p.rows, 'csv-rows'),
        kv(t('csvAdded'), p.added.length, 'csv-added'),
        kv(t('csvUpdated'), p.updated.length, 'csv-updated'),
        kv(t('csvUnchanged'), p.unchanged, 'csv-unchanged'),
        kv(t('csvNewChapters'), p.newChapters.length === 0 ? '0' : p.newChapters.map((c) => c.name).join(t('joinSep')), 'csv-chapters'),
      ),
      added.length > 0 ? h('h2', null, t('csvAddedList')) : null,
      added.length > 0 ? h('ul', { class: 'card csv-preview__list' }, added) : null,
      warnings.length > 0 ? h('h2', null, t('csvWarnings', { count: p.warnings.length })) : null,
      warnings.length > 0 ? h('ul', { class: 'card csv-preview__list csv-preview__warn', 'data-testid': 'csv-warnings' }, warnings) : null,
      can ? null : h('p', { class: 'muted' }, t('csvNothing')),
      h(
        'button',
        { class: 'btn btn--primary', type: 'button', disabled: !can, 'data-testid': 'csv-run', onclick: () => void run(p) },
        t('csvRun', { added: p.added.length, updated: p.updated.length }),
      ),
    );
  };

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    fileInput.value = ''; // 同じファイルをもう一度選べるようにする
    if (!f) return;
    try {
      // Excel の日本語 CSV(Shift_JIS)も読めるようにする
      text = decodeCsvBytes(new Uint8Array(await f.arrayBuffer()));
      fileName = f.name;
    } catch (err) {
      reportError(err, 'csv read');
      text = null;
      preview.replaceChildren();
      say(t('csvErrRead'), true);
      return;
    }
    await draw();
  });
  update.addEventListener('change', () => void draw());
  progress.addEventListener('change', () => void draw());

  // 形式ごとの説明
  const help = h('div', { class: 'csv-help' });
  const drawHelp = () => {
    if (format === 'notion') {
      help.replaceChildren(
        h('p', { class: 'field__help muted' }, t('csvHelp')),
        h('ol', { class: 'field__help muted csv-steps' }, h('li', null, t('csvStep1')), h('li', null, t('csvStep2')), h('li', null, t('csvStep3'))),
      );
      updateHelp.textContent = t('csvUpdateHelp');
      progressRow.hidden = true;
    } else {
      help.replaceChildren(
        h('p', { class: 'field__help muted' }, t('csvGenericHelp')),
        h('ul', { class: 'field__help muted csv-steps' }, h('li', null, t('csvGenericCols')), h('li', null, t('csvGenericNoHeader')), h('li', null, t('csvGenericExcel'))),
        h('button', { class: 'btn', type: 'button', 'data-testid': 'csv-template', onclick: () => downloadText('oboe-template.csv', `\uFEFF${GENERIC_TEMPLATE}`, 'text/csv') }, t('csvTemplate')),
      );
      updateHelp.textContent = t('csvGenericUpdateHelp');
      progressRow.hidden = false;
    }
  };
  const updateHelp = h('p', { class: 'field__help muted' });
  const progressRow = h(
    'div',
    { 'data-testid': 'csv-progress-row' },
    h('label', { class: 'check', for: 'csv-progress' }, progress, h('span', null, t('csvUpdateProgress'))),
    h('p', { class: 'field__help muted' }, t('csvUpdateProgressHelp')),
  );
  const formatSel = h('select', { id: 'csv-format', class: 'field__input', 'data-testid': 'csv-format' });
  formatSel.append(h('option', { value: 'generic' }, t('csvFormatGeneric')), h('option', { value: 'notion' }, t('csvFormatNotion')));
  formatSel.value = format;
  formatSel.addEventListener('change', () => {
    format = formatSel.value === 'notion' ? 'notion' : 'generic';
    drawHelp();
    void draw();
  });
  drawHelp();

  mount(
    ctx.root,
    h('header', { class: 'topbar' }, h('a', { class: 'topbar__link', href: '#/settings' }, `‹ ${t('settingsTitle')}`), h('h1', null, t('csvTitle'))),
    h(
      'main',
      { class: 'content' },
      status,
      h(
        'section',
        { class: 'card data-actions' },
        h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, t('csvTarget')), h('span', { class: 'kv__v', 'data-testid': 'csv-target' }, ctx.deck.name)),
        h('label', { class: 'field', for: 'csv-format' }, h('span', { class: 'field__label muted' }, t('csvFormat')), formatSel),
        help,
        h('label', { class: 'check', for: 'csv-update' }, update, h('span', null, t('csvUpdateExisting'))),
        updateHelp,
        progressRow,
        h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click(), 'data-testid': 'csv-pick' }, t('csvPick')),
        fileInput,
      ),
      preview,
    ),
  );
}
