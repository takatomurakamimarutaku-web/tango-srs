// バックアップ(JSON)の作成と検証。DOMに依存しない。
import { isYmd } from './date';
import { DEFAULT_DECK_ID, defaultDeck } from './deck';
import { normalizeSettings } from './settings';
import type { Chapter, Deck, ReviewLog, Settings, Word } from './types';

export const BACKUP_FORMAT = 'tango-srs-backup';
/**
 * バックアップファイルの形式の版。形式を変えたら上げ、古い版の読み込みを parseBackup に足す。
 * 1: 単語帳が1冊だけの形式。 2: decks を持ち、単語・章・学習履歴に deckId がある。
 */
export const BACKUP_VERSION = 2;

export type BackupData = {
  decks: Deck[];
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
    decks: data.decks,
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
  | { code: 'duplicate'; where: string }
  /** 単語・章・学習履歴が、ファイルに無い単語帳を指している */
  | { code: 'deck'; where: string };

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

function validDeck(d: unknown): d is Deck {
  return (
    isRec(d) &&
    isNonEmptyStr(d.id) &&
    isNonEmptyStr(d.name) &&
    isNonEmptyStr(d.front) &&
    isNonEmptyStr(d.back) &&
    typeof d.order === 'number' &&
    Number.isFinite(d.order) &&
    optional(d.seed, (x) => typeof x === 'boolean') &&
    optional(d.targetDate, isYmd) &&
    isStr(d.createdAt) &&
    isStr(d.updatedAt)
  );
}

/** 版1では deckId が無いので、検証の前に既定の単語帳を入れる。版2では必須。 */
const hasDeckId = (x: Rec) => isNonEmptyStr(x.deckId);

function validWord(w: unknown): w is Word {
  return (
    isRec(w) &&
    hasDeckId(w) &&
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
  return isRec(c) && hasDeckId(c) && isNonEmptyStr(c.id) && isStr(c.name) && optional(c.order, (x) => typeof x === 'number' && Number.isFinite(x));
}

function validLog(l: unknown): l is ReviewLog {
  return (
    isRec(l) &&
    hasDeckId(l) &&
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
    optional(l.mode, (x) => x === 'mastered' || x === 'weak' || x === 'again')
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
  const exportedAt = isStr(raw.exportedAt) ? raw.exportedAt : null;
  const src = version === 1 ? upgradeV1(raw, exportedAt ?? new Date(0).toISOString()) : raw;
  const decks = checkList('decks', src.decks, validDeck);
  if (!decks.ok) return decks;
  if (decks.items.length === 0) return { ok: false, error: { code: 'invalid', where: 'decks' } };
  const words = checkList('words', src.words, validWord);
  if (!words.ok) return words;
  const chapters = checkList('chapters', src.chapters, validChapter);
  if (!chapters.ok) return chapters;
  const logs = checkList('reviewLogs', src.reviewLogs ?? [], validLog);
  if (!logs.ok) return logs;
  const deckIds = new Set(decks.items.map((d) => d.id));
  for (const [name, list] of [['words', words.items], ['chapters', chapters.items], ['reviewLogs', logs.items]] as const) {
    const i = list.findIndex((x) => !deckIds.has(x.deckId));
    if (i >= 0) return { ok: false, error: { code: 'deck', where: `${name}[${i}]` } };
  }
  return {
    ok: true,
    data: { decks: decks.items, words: words.items, chapters: chapters.items, reviewLogs: logs.items, settings: normalizeSettings(raw.settings) },
    exportedAt,
  };
}

/** 版1(単語帳1冊)のファイルを版2の形にする。すべて既定の単語帳に入れる。 */
function upgradeV1(raw: Rec, nowIso: string): Rec {
  const withDeck = (list: unknown) => (Array.isArray(list) ? list.map((x) => (isRec(x) ? { ...x, deckId: DEFAULT_DECK_ID } : x)) : list);
  return {
    ...raw,
    decks: [defaultDeck(nowIso)],
    words: withDeck(raw.words),
    chapters: withDeck(raw.chapters),
    reviewLogs: withDeck(raw.reviewLogs ?? []),
  };
}
