// 汎用CSV(表・裏・読み・章・メモ)を読み、単語帳に取り込む内容(計画)を作る。
// DOM・IndexedDB に依存しない純粋関数のみ。書き込みは Notion の CSV と同じ src/db/notionImport.ts で行う。
//
// - 1行目が見出しなら列名で列を探す(日本語・英語・フランス語の名前。大文字・小文字と前後の空白は無視)。
// - 見出しが無い(表・裏の列名が見つからない)ときは、1列目=表、2列目=裏、3列目=読み、4列目=章、5列目=メモとみなす。
// - 既存の単語とは「表(見出し語)」の一致で照合する。照合と取り込みは開いている単語帳の中だけで行う。
// - 新しい単語は未学習として追加する(次の復習で新規語として出題される)。
import { parseCsv } from './csv';
import type { ImportOptions, ImportPlan, ImportResult } from './notionCsv';
import type { Chapter, Word } from './types';

const COLUMNS = {
  word: ['表', 'おもて', '見出し語', '単語', 'front', 'word', 'question', 'term', 'recto', 'mot'],
  meaning: ['裏', 'うら', '意味', '答え', 'back', 'meaning', 'answer', 'definition', 'verso', 'sens'],
  reading: ['読み', 'よみ', 'reading', 'pronunciation', 'lecture'],
  focus: ['フォーカス', '強調', 'focus'],
  chapter: ['章', 'chapter', 'chapitre', 'category', 'カテゴリ'],
  memo: ['メモ', 'memo', 'note', 'notes', 'example', '例文'],
} as const;
type ColumnKey = keyof typeof COLUMNS;

/** 見出しが無いときの列の順 */
const POSITIONAL: ColumnKey[] = ['word', 'meaning', 'reading', 'chapter', 'memo'];

/** ひな形の CSV(1行目が見出し、2行目が例)。 */
export const GENERIC_TEMPLATE = '表,裏,読み,章,メモ\r\n顔,visage,kao,体,例: 顔を洗う\r\n';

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

export function planGenericImport(text: string, existing: { words: readonly Word[]; chapters: readonly Chapter[] }, opts: Omit<ImportOptions, 'levels'>): ImportResult {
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

    const current = byWord.get(word);
    if (current) {
      if (!opts.updateExisting) {
        plan.unchanged++;
        return;
      }
      // CSV に無い列・空のセルは今の値のまま(読み・フォーカスは列があれば CSV の値にする)
      const next: Word = {
        ...current,
        meaning,
        reading: col.reading >= 0 ? reading : current.reading,
        focus: col.focus >= 0 ? focus : current.focus,
      };
      if (memo != null) next.memo = memo;
      const existingChapter = chapterName ? chapterByName.get(chapterName) : undefined;
      if (existingChapter) next.chapterId = existingChapter.id;
      const changed =
        next.meaning !== current.meaning ||
        next.reading !== current.reading ||
        next.focus !== current.focus ||
        next.memo !== current.memo ||
        next.chapterId !== current.chapterId ||
        (chapterName != null && !existingChapter);
      if (!changed) {
        plan.unchanged++;
        return;
      }
      if (chapterName && !existingChapter) next.chapterId = chapterIdFor(chapterName);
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
      createdAt: opts.nowIso,
      updatedAt: opts.nowIso,
      ...(memo != null ? { memo } : {}),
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
