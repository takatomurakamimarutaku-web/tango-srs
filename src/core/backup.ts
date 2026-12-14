// バックアップ(JSON)の作成と検証。DOMに依存しない。
import { isYmd } from './date';
import { normalizeSettings } from './settings';
import type { Chapter, ReviewLog, Settings, Word } from './types';

export const BACKUP_FORMAT = 'tango-srs-backup';
/** バックアップファイルの形式の版。形式を変えたら上げ、古い版の読み込みを parseBackup に足す。 */
export const BACKUP_VERSION = 1;

export type BackupData = {
  words: Word[];
  chapters: Chapter[];
  reviewLogs: ReviewLog[];
  settings: Settings;
};

export type BackupFile = BackupData & {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
};

export function buildBackup(data: BackupData, info: { schemaVersion: number; appVersion: string; exportedAt: string }): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: info.schemaVersion,
    appVersion: info.appVersion,
    exportedAt: info.exportedAt,
    settings: data.settings,
    chapters: data.chapters,
    words: data.words,
    reviewLogs: data.reviewLogs,
  };
}

/** 例: oboe-backup-2026-12-14.json */
export function backupFileName(today: string): string {
  return `oboe-backup-${today}.json`;
}

export type BackupError =
  | { code: 'json' }
  | { code: 'format' }
  | { code: 'version'; version: number }
  | { code: 'invalid'; where: string }
  | { code: 'duplicate'; where: string };

export type ParseResult = { ok: true; data: BackupData; exportedAt: string | null } | { ok: false; error: BackupError };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNonEmptyStr = (v: unknown): v is string => isStr(v) && v !== '';
const isStrOrNull = (v: unknown) => v === null || isStr(v);
const isNumOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v));
const isYmdOrNull = (v: unknown) => v === null || isYmd(v);
const isBoolOrNull = (v: unknown) => v === null || typeof v === 'boolean';
const optional = (v: unknown, check: (x: unknown) => boolean) => v === undefined || check(v);

function validWord(w: unknown): w is Word {
  return (
    isRec(w) &&
    isNonEmptyStr(w.id) &&
    isNonEmptyStr(w.word) &&
    isStr(w.meaning) &&
    isStrOrNull(w.focus) &&
    isStrOrNull(w.reading) &&
    isStrOrNull(w.chapterId) &&
    isNumOrNull(w.level) &&
    typeof w.mastered === 'boolean' &&
    isYmdOrNull(w.lastReviewed) &&
    isYmdOrNull(w.nextDue) &&
    isStr(w.createdAt) &&
    isStr(w.updatedAt) &&
    optional(w.needsFix, (x) => typeof x === 'boolean') &&
    optional(w.memo, isStr) &&
    optional(w.notion, isRec)
  );
}

function validChapter(c: unknown): c is Chapter {
  return isRec(c) && isNonEmptyStr(c.id) && isStr(c.name) && optional(c.order, (x) => typeof x === 'number' && Number.isFinite(x));
}

function validLog(l: unknown): l is ReviewLog {
  return (
    isRec(l) &&
    isNonEmptyStr(l.id) &&
    isNonEmptyStr(l.wordId) &&
    isStr(l.reviewedAt) &&
    !Number.isNaN(Date.parse(l.reviewedAt)) &&
    isBoolOrNull(l.readingOk) &&
    typeof l.meaningOk === 'boolean' &&
    isNumOrNull(l.levelBefore) &&
    isNumOrNull(l.levelAfter) &&
    typeof l.masteredAfter === 'boolean' &&
    optional(l.direction, (x) => x === 'jaFr' || x === 'frJa') &&
    optional(l.mode, (x) => x === 'mastered')
  );
}

function checkList<T extends { id: string }>(
  name: string,
  list: unknown,
  valid: (x: unknown) => x is T,
): { ok: true; items: T[] } | { ok: false; error: BackupError } {
  if (!Array.isArray(list)) return { ok: false, error: { code: 'invalid', where: name } };
  const ids = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (!valid(x)) return { ok: false, error: { code: 'invalid', where: `${name}[${i}]` } };
    if (ids.has(x.id)) return { ok: false, error: { code: 'duplicate', where: `${name}[${i}]` } };
    ids.add(x.id);
  }
  return { ok: true, items: list as T[] };
}

/** バックアップファイルの中身を検証する。1件でも不正なら全体を受け付けない(一部だけ復元しない)。 */
export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: { code: 'json' } };
  }
  if (!isRec(raw) || raw.format !== BACKUP_FORMAT) return { ok: false, error: { code: 'format' } };
  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > BACKUP_VERSION) {
    return { ok: false, error: { code: 'version', version: typeof version === 'number' ? version : NaN } };
  }
  const words = checkList('words', raw.words, validWord);
  if (!words.ok) return words;
  const chapters = checkList('chapters', raw.chapters, validChapter);
  if (!chapters.ok) return chapters;
  const logs = checkList('reviewLogs', raw.reviewLogs ?? [], validLog);
  if (!logs.ok) return logs;
  return {
    ok: true,
    data: { words: words.items, chapters: chapters.items, reviewLogs: logs.items, settings: normalizeSettings(raw.settings) },
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : null,
  };
}
