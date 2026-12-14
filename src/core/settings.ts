// 設定値の検証と正規化。DOMに依存しない。
import { isThemePref } from './theme';
import { parseReminderTime } from './reminder';
import { isSessionLength } from './sessionLength';
import { DEFAULT_LEVELS, DEFAULT_SETTINGS, type FuriganaMode, type OnWrong, type Settings, type StudyDirection, TEXT_SIZES, type TextSize, UI_LANGS, type UiLang } from './types';

export const DAILY_LIMIT_MIN = 1;
export const DAILY_LIMIT_MAX = 200;
/** 新しい単語の1日の上限。0 = 新しい単語を出さない */
export const NEW_PER_DAY_MIN = 0;
export const NEW_PER_DAY_MAX = 200;

/** 全角数字を半角にする。 */
function toHalfWidthDigits(s: string): string {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/** 1日の上限の入力値を検証する。整数で DAILY_LIMIT_MIN〜DAILY_LIMIT_MAX のときだけ ok。 */
export function parseDailyLimit(raw: string): { ok: true; value: number } | { ok: false } {
  return parseIntInRange(raw, DAILY_LIMIT_MIN, DAILY_LIMIT_MAX);
}

/** 新しい単語の1日の上限の入力値を検証する。空欄は null(上限なし)、それ以外は NEW_PER_DAY_MIN〜NEW_PER_DAY_MAX の整数のときだけ ok。 */
export function parseNewPerDay(raw: string): { ok: true; value: number | null } | { ok: false } {
  if (raw.trim() === '') return { ok: true, value: null };
  return parseIntInRange(raw, NEW_PER_DAY_MIN, NEW_PER_DAY_MAX);
}

function parseIntInRange(raw: string, min: number, max: number): { ok: true; value: number } | { ok: false } {
  const s = toHalfWidthDigits(raw.trim());
  if (!/^\d+$/.test(s)) return { ok: false };
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < min || n > max) return { ok: false };
  return { ok: true, value: n };
}

function isIntIn(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
}

function isOnWrong(v: unknown): v is OnWrong {
  return v === 'reset' || v === 'down';
}

export function isFuriganaMode(v: unknown): v is FuriganaMode {
  return v === 'answer' || v === 'always' || v === 'off';
}

export function isStudyDirection(v: unknown): v is StudyDirection {
  return v === 'jaFr' || v === 'frJa' || v === 'mixed';
}

export function isTextSize(v: unknown): v is TextSize {
  return typeof v === 'string' && (TEXT_SIZES as readonly string[]).includes(v);
}

function isLevels(v: unknown): v is number[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every((n, i) => Number.isSafeInteger(n) && n > 0 && (i === 0 || n > (v[i - 1] as number)))
  );
}

/**
 * 保存されている値(古い版や壊れた値を含む)を正しい Settings にする。
 * 不正な項目だけ既定値に置き換え、他の項目は残す。
 */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const limit = r.dailyLimit;
  return {
    levels: isLevels(r.levels) ? [...r.levels] : [...DEFAULT_LEVELS],
    onWrong: isOnWrong(r.onWrong) ? r.onWrong : DEFAULT_SETTINGS.onWrong,
    dailyLimit:
      typeof limit === 'number' && Number.isSafeInteger(limit) && limit >= DAILY_LIMIT_MIN && limit <= DAILY_LIMIT_MAX
        ? limit
        : DEFAULT_SETTINGS.dailyLimit,
    // 古い版の設定には無い。無い・不正なら既定値(null = 上限なし)
    newPerDay: isIntIn(r.newPerDay, NEW_PER_DAY_MIN, NEW_PER_DAY_MAX) ? r.newPerDay : DEFAULT_SETTINGS.newPerDay,
    uiLang: isUiLang(r.uiLang) ? r.uiLang : DEFAULT_SETTINGS.uiLang,
    furigana: isFuriganaMode(r.furigana) ? r.furigana : DEFAULT_SETTINGS.furigana,
    autoSpeak: typeof r.autoSpeak === 'boolean' ? r.autoSpeak : DEFAULT_SETTINGS.autoSpeak,
    theme: isThemePref(r.theme) ? r.theme : DEFAULT_SETTINGS.theme,
    reminderTime: typeof r.reminderTime === 'string' && parseReminderTime(r.reminderTime) ? r.reminderTime : DEFAULT_SETTINGS.reminderTime,
    badge: typeof r.badge === 'boolean' ? r.badge : DEFAULT_SETTINGS.badge,
    answerMode: r.answerMode === 'self' || r.answerMode === 'typed' ? r.answerMode : DEFAULT_SETTINGS.answerMode,
    typedMask: typeof r.typedMask === 'boolean' ? r.typedMask : DEFAULT_SETTINGS.typedMask,
    studyDirection: isStudyDirection(r.studyDirection) ? r.studyDirection : DEFAULT_SETTINGS.studyDirection,
    sessionLength: isSessionLength(r.sessionLength) ? r.sessionLength : DEFAULT_SETTINGS.sessionLength,
    // v0.39.0 で追加。無い古い設定・不正な値は 'normal'(schemaVersion は上げない)
    textSize: isTextSize(r.textSize) ? r.textSize : DEFAULT_SETTINGS.textSize,
  };
}

/** 画面の言語として使える値か */
export function isUiLang(v: unknown): v is UiLang {
  return typeof v === 'string' && (UI_LANGS as readonly string[]).includes(v);
}
