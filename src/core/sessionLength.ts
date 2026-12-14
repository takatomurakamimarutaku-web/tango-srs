// 学習の長さ(「すべて」「10語だけ」「5分だけ」)。通常の学習(今日の復習)にだけ使う。DOMに依存しない(docs/01 §5・§6 の1)
import type { SessionLength } from './types';

export const SESSION_LENGTHS: readonly SessionLength[] = ['all', 'w10', 'w20', 'm5', 'm10'];

export function isSessionLength(v: unknown): v is SessionLength {
  return typeof v === 'string' && (SESSION_LENGTHS as readonly string[]).includes(v);
}

/** 語数の指定なら語数、それ以外は null */
export function sessionWordCap(len: SessionLength): number | null {
  return len === 'w10' ? 10 : len === 'w20' ? 20 : null;
}

/** 時間の指定なら分、それ以外は null */
export function sessionMinutes(len: SessionLength): number | null {
  return len === 'm5' ? 5 : len === 'm10' ? 10 : null;
}

/** 今日の出題(並び順は決まったもの)を、語数の指定で先頭から切る。時間の指定・すべてはそのまま */
export function limitSession<T>(queue: readonly T[], len: SessionLength): T[] {
  const cap = sessionWordCap(len);
  return cap == null ? [...queue] : queue.slice(0, cap);
}

/** 時間の指定で、始めてから elapsedMs 経ったら true(カードの途中では切らず、採点を保存した後に見る) */
export function sessionTimeUp(len: SessionLength, elapsedMs: number): boolean {
  const m = sessionMinutes(len);
  return m != null && elapsedMs >= m * 60_000;
}

/** 残り時間(ミリ秒、0 未満にしない)。時間の指定でなければ null */
export function sessionRemainingMs(len: SessionLength, elapsedMs: number): number | null {
  const m = sessionMinutes(len);
  return m == null ? null : Math.max(0, m * 60_000 - elapsedMs);
}

/** 残り時間の表示「4:05」(切り上げの秒) */
export function formatRemaining(ms: number): string {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
