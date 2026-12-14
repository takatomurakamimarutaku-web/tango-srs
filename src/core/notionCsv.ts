// Notion の語彙データベースから書き出した CSV を読み、アプリに取り込む内容(計画)を作る。
// DOM・IndexedDB に依存しない純粋関数のみ。書き込みは src/db/notionImport.ts で行う。
//
// - 列は Notion の列名で探す(Vocabulaire / Sens が必須。大文字・小文字と前後の空白は無視)。
// - CSV にはページIDが無いので、既存の単語とは「見出し語(Vocabulaire)」の一致で照合する。
// - 章は「vocab chapter」の名前で既存の章と照合し、無ければ新しい章を作る。
// - 新しい単語の学習状況は Niveau / Last / Next から作る(tools/convert_notion_export.py と同じ考え方)。
import { addDays, isYmd, type YMD } from './date';
import { parseCsv } from './csv';
import { isManualLevel } from './srs';
import type { Chapter, Word } from './types';

/** Notion の列名(小文字)。左が正式名、右が別名。 */
const COLUMNS = {
  word: ['vocabulaire'],
  meaning: ['sens'],
  focus: ['mot focus'],
  reading: ['lecture'],
  chapter: ['vocab chapter', 'chapter', 'chapitre'],
  level: ['niveau'],
  last: ['last'],
  next: ['next'],
  first: ['first'],
  fix: ['màj', 'maj'],
} as const;
type ColumnKey = keyof typeof COLUMNS;

/** 検証用に Word.notion に残す元の値(seed と同じ列) */
const NOTION_KEEP = ['ok', 'Niveau', 'L-OK', 'S-OK', 'MàJ', 'Last', 'Next'];

export type CsvImportError =
  | { code: 'empty' }
  | { code: 'columns'; missing: string[] }
  | { code: 'noRows' };

export type CsvWarning =
  /** 見出し語が空の行は読み飛ばした */
  | { row: number; code: 'noWord' }
  /** 意味(Sens)が空の行は読み飛ばした */
  | { row: number; code: 'noMeaning'; word: string }
  /** 同じ見出し語が CSV の前の行にもあるので読み飛ばした */
  | { row: number; code: 'duplicate'; word: string }
  /** Niveau が読めないので未学習として取り込んだ */
  | { row: number; code: 'level'; word: string; value: string }
  /** 日付が読めないので空として取り込んだ */
  | { row: number; code: 'date'; word: string; column: string; value: string }
  /** 値が読めないので初期値(未学習・いいえ)として取り込んだ(Oboé標準CSVのレベル・習得済み・要修正) */
  | { row: number; code: 'value'; word: string; column: string; value: string };

export type ImportPlan = {
  /** データ行の数(見出し行を除く) */
  rows: number;
  newChapters: Chapter[];
  added: Word[];
  /** 内容を更新する既存の単語(更新後の値) */
  updated: Word[];
  /** 既存の単語と同じ見出し語で、変更しない(または変更が無い)もの */
  unchanged: number;
  warnings: CsvWarning[];
};

export type ImportOptions = {
  /** true なら、同じ見出し語の既存の単語の内容(意味・読み・フォーカス・章・要修正)を CSV の値にする。学習状況は変えない */
  updateExisting: boolean;
  nowIso: string;
  newId: () => string;
  /** 取り込み先の単語帳。新しい単語と章はこの単語帳に入れる */
  deckId: string;
};

export type ImportResult = { ok: true; plan: ImportPlan } | { ok: false; error: CsvImportError };

const norm = (s: string) => s.replace(/^﻿/, '').trim().toLowerCase();
const blankToNull = (s: string): string | null => (s.trim() === '' ? null : s.trim());

/** 「Apparence (https://www.notion.so/...)」→「Apparence」。複数の関連があるときは最初の1つ。 */
export function chapterNameFromCell(cell: string): string | null {
  let s = cell.trim();
  if (s === '') return null;
  // 「名前 (リンク)」のリンク部分を落とす。リンクは URL か、書き出したページのパス(.md / %20 を含む)
  const m = /^(.*?)\s*\(([^)]*)\)/.exec(s);
  if (m && /:\/\/|\.md$|%20/.test(m[2])) s = m[1];
  s = s.trim();
  return s === '' ? null : s;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function ymdOf(y: number, m: number, d: number): YMD | null {
  const s = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isYmd(s) ? s : null;
}

/**
 * Notion が書き出す日付を YYYY-MM-DD と時刻(あれば)にする。読めなければ null。
 * 対応: 2026-07-22 / 2026/07/22 / 22/07/2026(日/月/年。2つ目が13以上なら月/日/年)/
 * July 22, 2026 / 2026年7月22日。後ろに時刻(1:52 PM、13:52)が付いてもよい。
 */
export function parseNotionDate(raw: string): { ymd: YMD; time: { h: number; min: number } | null } | null {
  const s = raw.trim();
  if (s === '') return null;
  let ymd: YMD | null = null;
  let rest = '';
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(.*)$/.exec(s))) {
    ymd = ymdOf(+m[1], +m[2], +m[3]);
    rest = m[4];
  } else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/.exec(s))) {
    const a = +m[1];
    const b = +m[2];
    ymd = b > 12 ? ymdOf(+m[3], a, b) : ymdOf(+m[3], b, a);
    rest = m[4];
  } else if ((m = /^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})(.*)$/.exec(s))) {
    const mi = MONTHS.findIndex((name) => name.startsWith(m![1].toLowerCase()) && m![1].length >= 3);
    ymd = mi >= 0 ? ymdOf(+m[3], mi + 1, +m[2]) : null;
    rest = m[4];
  } else if ((m = /^(\d{4})年(\d{1,2})月(\d{1,2})日(.*)$/.exec(s))) {
    ymd = ymdOf(+m[1], +m[2], +m[3]);
    rest = m[4];
  }
  if (!ymd) return null;
  // 「→ 終了日」付きの期間は開始日だけ使う
  rest = rest.split('→')[0].replace(/^[\sT,]+/, '').trim();
  if (rest === '') return { ymd, time: null };
  const t = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i.exec(rest);
  if (!t) return { ymd, time: null };
  let h = +t[1];
  const ap = t[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h < 24 && +t[2] < 60 ? { ymd, time: { h, min: +t[2] } } : { ymd, time: null };
}

/** 端末のローカル時刻として ISO 文字列にする(seed の createdAt と同じ扱い) */
function toIso(d: { ymd: YMD; time: { h: number; min: number } | null }): string {
  const [y, mo, da] = d.ymd.split('-').map(Number);
  return new Date(y, mo - 1, da, d.time?.h ?? 0, d.time?.min ?? 0).toISOString();
}

export function planNotionImport(
  text: string,
  existing: { words: readonly Word[]; chapters: readonly Chapter[] },
  opts: ImportOptions,
): ImportResult {
  const table = parseCsv(text);
  if (table.length === 0) return { ok: false, error: { code: 'empty' } };
  const header = table[0].map(norm);
  const col = {} as Record<ColumnKey, number>;
  for (const key of Object.keys(COLUMNS) as ColumnKey[]) {
    col[key] = header.findIndex((h) => (COLUMNS[key] as readonly string[]).includes(h));
  }
  const missing = [col.word < 0 ? 'Vocabulaire' : null, col.meaning < 0 ? 'Sens' : null].filter((x): x is string => x != null);
  if (missing.length > 0) return { ok: false, error: { code: 'columns', missing } };
  const body = table.slice(1);
  if (body.length === 0) return { ok: false, error: { code: 'noRows' } };

  const rawHeader = table[0].map((h) => h.replace(/^﻿/, '').trim());
  const keepIdx = NOTION_KEEP.map((k) => [k, rawHeader.findIndex((h) => h.toLowerCase() === k.toLowerCase())] as const).filter(([, i]) => i >= 0);

  const byWord = new Map(existing.words.map((w) => [w.word.trim(), w]));
  const chapterByName = new Map(existing.chapters.map((c) => [c.name.trim(), c]));
  let nextOrder = existing.chapters.reduce((mx, c) => Math.max(mx, (c.order ?? -1) + 1), existing.chapters.length);

  const plan: ImportPlan = { rows: body.length, newChapters: [], added: [], updated: [], unchanged: 0, warnings: [] };
  const seen = new Set<string>();

  body.forEach((cells, i) => {
    const row = i + 2; // 表計算ソフトと同じ行番号(見出しが1行目)
    const cell = (key: ColumnKey) => (col[key] >= 0 ? (cells[col[key]] ?? '').trim() : '');
    const word = cell('word');
    if (word === '') {
      plan.warnings.push({ row, code: 'noWord' });
      return;
    }
    if (seen.has(word)) {
      plan.warnings.push({ row, code: 'duplicate', word });
      return;
    }
    seen.add(word);
    const meaning = cell('meaning');
    if (meaning === '') {
      plan.warnings.push({ row, code: 'noMeaning', word });
      return;
    }

    // 章。新しい章は、取り込む単語が実際に使うときだけ作る
    const chapterName = col.chapter >= 0 ? chapterNameFromCell(cells[col.chapter] ?? '') : null;
    const chapterIdFor = (name: string): string => {
      let c = chapterByName.get(name);
      if (!c) {
        c = { id: opts.newId(), deckId: opts.deckId, name, order: nextOrder++ };
        chapterByName.set(name, c);
        plan.newChapters.push(c);
      }
      return c.id;
    };
    const needsFix = cell('fix').toLowerCase() === 'yes' ? true : undefined;
    const focus = blankToNull(cell('focus'));
    const reading = blankToNull(cell('reading'));

    const current = byWord.get(word);
    if (current) {
      if (!opts.updateExisting) {
        plan.unchanged++;
        return;
      }
      // CSV に章が無いときは今の章のまま
      const existingChapter = chapterName ? chapterByName.get(chapterName) : undefined;
      const wantChapter = chapterName ? (existingChapter?.id ?? null) : current.chapterId;
      const next: Word = {
        ...current,
        meaning,
        focus,
        reading,
        chapterId: wantChapter,
        // MàJ=Yes なら要修正にする。No でも、アプリで付けた印は消さない
        needsFix: needsFix ?? current.needsFix,
      };
      const changed =
        next.meaning !== current.meaning ||
        next.focus !== current.focus ||
        next.reading !== current.reading ||
        next.chapterId !== current.chapterId ||
        next.needsFix !== current.needsFix;
      if (changed || (chapterName && !existingChapter)) {
        if (chapterName && !existingChapter) next.chapterId = chapterIdFor(chapterName);
        plan.updated.push({ ...next, updatedAt: opts.nowIso });
      } else plan.unchanged++;
      return;
    }

    // 新しい単語: 学習状況
    const dateOf = (key: 'last' | 'next' | 'first') => {
      const v = cell(key);
      if (v === '') return null;
      const d = parseNotionDate(v);
      if (!d) plan.warnings.push({ row, code: 'date', word, column: rawHeader[col[key]], value: v });
      return d;
    };
    const niveau = cell('level');
    let level: number | null = null;
    let mastered = false;
    if (niveau.toLowerCase() === 'x') mastered = true;
    else if (/^\d+$/.test(niveau) && isManualLevel(Number(niveau))) level = Number(niveau);
    else if (niveau !== '') plan.warnings.push({ row, code: 'level', word, value: niveau });

    const last = dateOf('last');
    const next = dateOf('next');
    const first = dateOf('first');
    const lastReviewed = last?.ymd ?? null;
    let nextDue: YMD | null = null;
    if (level != null) nextDue = next?.ymd ?? (lastReviewed ? addDays(lastReviewed, level) : null);

    const notion: Record<string, string> = {};
    for (const [k, idx] of keepIdx) notion[k] = (cells[idx] ?? '').trim();

    plan.added.push({
      id: opts.newId(),
      deckId: opts.deckId,
      word,
      focus,
      reading,
      meaning,
      chapterId: chapterName ? chapterIdFor(chapterName) : null,
      level: mastered ? null : level,
      mastered,
      // 未学習(Niveau が空・不正)なら学習日は持たない
      lastReviewed: mastered || level != null ? lastReviewed : null,
      nextDue,
      createdAt: first ? toIso(first) : opts.nowIso,
      updatedAt: opts.nowIso,
      ...(needsFix ? { needsFix } : {}),
      ...(keepIdx.length > 0 ? { notion } : {}),
    });
  });

  return { ok: true, plan };
}

/** 取り込むものがあるか */
export function hasChanges(plan: ImportPlan): boolean {
  return plan.added.length > 0 || plan.updated.length > 0;
}
