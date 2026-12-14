// Oboé標準CSV(表・裏・読み・フォーカス・章・メモ・レベル・習得済み・次回・最終学習日・要修正)の
// 読み取り(取り込む内容=計画を作る)と書き出し。列は表・裏以外は省略できる(以前の汎用CSVもそのまま読める)。
// DOM・IndexedDB に依存しない純粋関数のみ。書き込みは Notion の CSV と同じ src/db/notionImport.ts で行う。
//
// - 1行目が見出しなら列名で列を探す(日本語・英語・フランス語の名前。大文字・小文字と前後の空白は無視)。
// - 見出しが無い(表・裏の列名が見つからない)ときは、1列目=表、2列目=裏、3列目=読み、4列目=章、5列目=メモとみなす。
// - 既存の単語とは「表(見出し語)」の一致で照合する。照合と取り込みは開いている単語帳の中だけで行う。
// - 新しい単語は、学習状況の列に値があればその状態で、無ければ未学習として追加する。
// - 既存の単語の学習状況は updateProgress のときだけ CSV の値にする。
import { addDays, type YMD } from './date';
import { parseCsv } from './csv';
import { parseNotionDate, type ImportOptions, type ImportPlan, type ImportResult } from './notionCsv';
import { isManualLevel } from './srs';
import type { Chapter, Word } from './types';

const COLUMNS = {
  word: ['表', 'おもて', '見出し語', '単語', 'front', 'word', 'question', 'term', 'recto', 'mot'],
  meaning: ['裏', 'うら', '意味', '答え', 'back', 'meaning', 'answer', 'definition', 'verso', 'sens'],
  reading: ['読み', 'よみ', 'reading', 'pronunciation', 'lecture'],
  focus: ['フォーカス', '強調', 'focus'],
  chapter: ['章', 'chapter', 'chapitre', 'category', 'カテゴリ'],
  memo: ['メモ', 'memo', 'note', 'notes', 'example', '例文'],
  level: ['レベル', 'level', 'niveau'],
  mastered: ['習得済み', '習得', 'mastered', 'acquis', 'maîtrisé'],
  next: ['次回', '次の復習', 'next', 'next review', 'due', 'prochaine révision', 'prochaine'],
  last: ['最終学習日', '最後に学習', 'last', 'last reviewed', 'dernière révision'],
  fix: ['要修正', 'needs fix', 'fix', 'à corriger'],
} as const;
type ColumnKey = keyof typeof COLUMNS;

/** 見出しが無いときの列の順 */
const POSITIONAL: ColumnKey[] = ['word', 'meaning', 'reading', 'chapter', 'memo'];

/** Oboé標準CSVの列(書き出しの順)。 */
export const STANDARD_COLUMNS = ['表', '裏', '読み', 'フォーカス', '章', 'メモ', 'レベル', '習得済み', '次回', '最終学習日', '要修正'] as const;

/**
 * 学習状況を含めないで書き出すときの列(人に渡す用)。標準の列の先頭6つで、
 * レベル・習得済み・次回・最終学習日と、自分用の印の要修正は出さない。
 */
export const SHARE_COLUMNS = STANDARD_COLUMNS.slice(0, 6) as readonly string[];

/** はい/いいえ の列(習得済み・要修正)で「はい」とみなす値と「いいえ」とみなす値(小文字で比べる) */
const YES = ['○', '◯', '〇', 'はい', 'yes', 'y', 'true', '1', 'x', '✓', '✔', 'oui', '済'];
const NO = ['', '×', '✕', 'いいえ', 'no', 'n', 'false', '0', '-', 'non'];

/** ひな形の CSV(1行目が見出し。例は 未学習 / レベル4で学習中 / 習得済み の3行)。 */
export const GENERIC_TEMPLATE =
  `${STANDARD_COLUMNS.join(',')}\r\n` +
  '顔,visage,kao,,体,例: 顔を洗う,,,,,\r\n' +
  '目,yeux,me,,体,,4,,,,\r\n' +
  'ありがとう,merci,arigatō,,あいさつ,,,○,,,\r\n';

export type StandardImportOptions = Omit<ImportOptions, 'levels'> & {
  /** true なら、同じ見出し語の既存の単語のレベル・習得済み・次回・最終学習日を CSV の値にする(列があるときだけ) */
  updateProgress?: boolean;
  /** 次回が空でレベルだけあるときの起点(端末のローカル日付) */
  today?: YMD;
};

const norm = (s: string) => s.replace(/^﻿/, '').trim().toLowerCase();
const blankToNull = (s: string): string | null => (s.trim() === '' ? null : s.trim());

/** 列の位置を決める。見出し行なら true を返す。 */
function detectColumns(first: readonly string[]): { col: Record<ColumnKey, number>; hasHeader: boolean } {
  const header = first.map(norm);
  const col = {} as Record<ColumnKey, number>;
  for (const key of Object.keys(COLUMNS) as ColumnKey[]) col[key] = header.findIndex((h) => (COLUMNS[key] as readonly string[]).includes(h));
  if (col.word >= 0 && col.meaning >= 0) return { col, hasHeader: true };
  const pos = {} as Record<ColumnKey, number>;
  for (const key of Object.keys(COLUMNS) as ColumnKey[]) {
    const i = POSITIONAL.indexOf(key);
    pos[key] = i >= 0 && i < first.length ? i : -1;
  }
  return { col: pos, hasHeader: false };
}

export function planGenericImport(text: string, existing: { words: readonly Word[]; chapters: readonly Chapter[] }, opts: StandardImportOptions): ImportResult {
  const table = parseCsv(text.replace(/^\uFEFF/, '')).filter((r) => r.some((c) => c.trim() !== ''));
  if (table.length === 0) return { ok: false, error: { code: 'empty' } };
  const { col, hasHeader } = detectColumns(table[0]);
  if (!hasHeader && table[0].length < 2) return { ok: false, error: { code: 'columns', missing: ['表', '裏'] } };
  const body = hasHeader ? table.slice(1) : table;
  if (body.length === 0) return { ok: false, error: { code: 'noRows' } };

  const byWord = new Map(existing.words.map((w) => [w.word.trim(), w]));
  const chapterByName = new Map(existing.chapters.map((c) => [c.name.trim(), c]));
  let nextOrder = existing.chapters.reduce((mx, c) => Math.max(mx, (c.order ?? -1) + 1), existing.chapters.length);
  const plan: ImportPlan = { rows: body.length, newChapters: [], added: [], updated: [], unchanged: 0, warnings: [] };
  const seen = new Set<string>();
  const hasProgress = col.level >= 0 || col.mastered >= 0;
  const today = opts.today ?? (opts.nowIso.slice(0, 10) as YMD);
  const chapterIdFor = (name: string): string => {
    let c = chapterByName.get(name);
    if (!c) {
      c = { id: opts.newId(), deckId: opts.deckId, name, order: nextOrder++ };
      chapterByName.set(name, c);
      plan.newChapters.push(c);
    }
    return c.id;
  };

  body.forEach((cells, i) => {
    const row = i + (hasHeader ? 2 : 1); // 表計算ソフトと同じ行番号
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
    const reading = blankToNull(cell('reading'));
    const focus = blankToNull(cell('focus'));
    const chapterName = blankToNull(cell('chapter'));
    const memo = blankToNull(cell('memo'));
    const yesNo = (key: 'mastered' | 'fix', column: string): boolean => {
      const v = cell(key);
      const l = v.toLowerCase();
      if (YES.includes(l)) return true;
      if (!NO.includes(l)) plan.warnings.push({ row, code: 'value', word, column, value: v });
      return false;
    };
    const date = (key: 'next' | 'last', column: string): YMD | null => {
      const v = cell(key);
      if (v === '') return null;
      const d = parseNotionDate(v);
      if (!d) plan.warnings.push({ row, code: 'date', word, column, value: v });
      return d?.ymd ?? null;
    };
    const needsFix = col.fix >= 0 ? yesNo('fix', '要修正') : undefined;
    const current = byWord.get(word);
    const progress = hasProgress ? readProgress(current) : null;
    /** 学習状況。既存の単語では、CSV に無い列(習得済み・最終学習日)は今の値を使う */
    function readProgress(base: Word | undefined): Pick<Word, 'level' | 'mastered' | 'nextDue' | 'lastReviewed'> {
      const rawLevel = cell('level');
      const mastered = col.mastered >= 0 ? yesNo('mastered', '習得済み') : rawLevel === '' && !!base?.mastered;
      const last = col.last >= 0 ? date('last', '最終学習日') : (base?.lastReviewed ?? null);
      let level: number | null = null;
      if (rawLevel !== '' && !mastered) {
        const n = Number(rawLevel.normalize('NFKC'));
        if (isManualLevel(n)) level = n;
        else plan.warnings.push({ row, code: 'value', word, column: 'レベル', value: rawLevel });
      }
      if (mastered) return { level: null, mastered: true, nextDue: null, lastReviewed: last };
      if (level == null) return { level: null, mastered: false, nextDue: null, lastReviewed: last };
      // 次回が空なら、最終学習日(無ければ今日)+レベルの日数
      const next = date('next', '次回') ?? addDays(last ?? today, level);
      return { level, mastered: false, nextDue: next, lastReviewed: last };
    }

    if (current) {
      if (!opts.updateExisting && !(opts.updateProgress && progress)) {
        plan.unchanged++;
        return;
      }
      // CSV に無い列は今の値のまま。列があって空のセルは初期値(読み・フォーカス・メモ・章は無し、要修正なし)にする
      const next: Word = { ...current };
      if (opts.updateExisting) {
        next.meaning = meaning;
        if (col.reading >= 0) next.reading = reading;
        if (col.focus >= 0) next.focus = focus;
        if (col.memo >= 0) {
          if (memo != null) next.memo = memo;
          else delete next.memo;
        }
        if (needsFix !== undefined) {
          if (needsFix) next.needsFix = true;
          else delete next.needsFix;
        }
      }
      if (opts.updateProgress && progress) Object.assign(next, progress);
      const updateChapter = opts.updateExisting && col.chapter >= 0;
      const existingChapter = updateChapter && chapterName ? chapterByName.get(chapterName) : undefined;
      if (updateChapter) next.chapterId = existingChapter ? existingChapter.id : chapterName == null ? null : current.chapterId;
      const newChapterNeeded = updateChapter && chapterName != null && !existingChapter;
      const changed =
        next.meaning !== current.meaning ||
        next.reading !== current.reading ||
        next.focus !== current.focus ||
        next.memo !== current.memo ||
        !!next.needsFix !== !!current.needsFix ||
        next.chapterId !== current.chapterId ||
        next.level !== current.level ||
        next.mastered !== current.mastered ||
        next.nextDue !== current.nextDue ||
        next.lastReviewed !== current.lastReviewed ||
        newChapterNeeded;
      if (!changed) {
        plan.unchanged++;
        return;
      }
      if (newChapterNeeded) next.chapterId = chapterIdFor(chapterName!);
      plan.updated.push({ ...next, updatedAt: opts.nowIso });
      return;
    }

    plan.added.push({
      id: opts.newId(),
      deckId: opts.deckId,
      word,
      focus,
      reading,
      meaning,
      chapterId: chapterName ? chapterIdFor(chapterName) : null,
      level: null,
      mastered: false,
      lastReviewed: null,
      nextDue: null,
      ...(progress ?? {}),
      createdAt: opts.nowIso,
      updatedAt: opts.nowIso,
      ...(memo != null ? { memo } : {}),
      ...(needsFix ? { needsFix: true } : {}),
    });
  });
  return { ok: true, plan };
}

/**
 * ファイルの中身を文字列にする。UTF-8 で読めない(Excel の日本語 CSV は Shift_JIS のことが多い)ときは Shift_JIS で読み直す。
 * 先頭の BOM は parseCsv 側で無視する。
 */
export function decodeCsvBytes(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  if (!utf8.includes('�')) return utf8;
  try {
    return new TextDecoder('shift_jis').decode(bytes);
  } catch {
    return utf8;
  }
}

/** CSV の1つのセル。カンマ・引用符・改行・前後の空白を含むときは引用符で囲む(RFC 4180)。 */
function csvCell(v: string): string {
  return /[",\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * 単語帳の単語を Oboé標準CSV にする(BOM なし。保存するときに BOM を付ける)。改行は CRLF。
 * 並びは章の順(章なしは最後)、同じ章の中は渡された順。
 * opts.progress=false(人に渡す用)なら SHARE_COLUMNS だけを書き出す(既定は true)。
 */
export function buildStandardCsv(
  words: readonly Word[],
  chapters: readonly Chapter[],
  opts: { progress?: boolean } = {},
): string {
  const progress = opts.progress ?? true;
  const columns = progress ? STANDARD_COLUMNS : SHARE_COLUMNS;
  const chapterById = new Map(chapters.map((c) => [c.id, c]));
  const orderOf = (w: Word) => {
    const c = w.chapterId ? chapterById.get(w.chapterId) : undefined;
    return c ? (c.order ?? 0) : Number.POSITIVE_INFINITY;
  };
  const sorted = words.map((w, i) => ({ w, i })).sort((a, b) => orderOf(a.w) - orderOf(b.w) || a.i - b.i);
  const lines = [columns.join(',')];
  for (const { w } of sorted) {
    const c = w.chapterId ? chapterById.get(w.chapterId) : undefined;
    const cells = [w.word, w.meaning, w.reading ?? '', w.focus ?? '', c?.name ?? '', w.memo ?? ''];
    if (progress) {
      cells.push(
        w.mastered || w.level == null ? '' : String(w.level),
        w.mastered ? '○' : '',
        w.mastered ? '' : (w.nextDue ?? ''),
        w.lastReviewed ?? '',
        w.needsFix ? '○' : '',
      );
    }
    lines.push(cells.map(csvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * 書き出すファイル名: oboe-<単語帳の名前>-YYYYMMDD.csv。
 * 日本語などのファイル名はブラウザによって無視され「download」になることがあるので、名前は英数字・-・_ だけを残す(残らなければ deck)。
 */
export function exportFileName(deckName: string, today: YMD): string {
  const safe = deckName.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'deck';
  return `oboe-${safe}-${today.replace(/-/g, '')}.csv`;
}
