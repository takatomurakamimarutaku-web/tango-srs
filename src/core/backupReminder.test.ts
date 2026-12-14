import { describe, expect, it } from 'vitest';
import { backupNudge, snoozeUntil } from './backupReminder';

// 端末のローカル時刻の正午を ISO にする(タイムゾーンに依らず日付がずれない)
const at = (y: number, m: number, d: number, hh = 12) => new Date(y, m - 1, d, hh).toISOString();
const base = { today: '2026-12-14', snoozedUntil: null };

describe('backupNudge', () => {
  it('学習の記録が無ければ案内しない(書き出したことが無くても)', () => {
    expect(backupNudge({ ...base, lastBackupAt: null, latestReviewAt: null })).toEqual({ show: false, days: null });
  });

  it('学習していて一度も書き出していなければ案内する', () => {
    expect(backupNudge({ ...base, lastBackupAt: null, latestReviewAt: at(2026, 12, 14) })).toEqual({ show: true, days: null });
  });

  it('前回の書き出しから6日なら案内しない、7日なら案内する', () => {
    const latestReviewAt = at(2026, 12, 14, 9);
    expect(backupNudge({ ...base, lastBackupAt: at(2026, 12, 8), latestReviewAt })).toEqual({ show: false, days: 6 });
    expect(backupNudge({ ...base, lastBackupAt: at(2026, 12, 7), latestReviewAt })).toEqual({ show: true, days: 7 });
  });

  it('書き出した後に学習していなければ、日数がたっても案内しない', () => {
    expect(backupNudge({ ...base, lastBackupAt: at(2026, 11, 1, 20), latestReviewAt: at(2026, 11, 1, 19) })).toEqual({ show: false, days: 43 });
  });

  it('日数は時刻ではなくローカルの日付で数える(前日の深夜でも1日)', () => {
    expect(backupNudge({ ...base, lastBackupAt: at(2026, 12, 13, 23), latestReviewAt: null }).days).toBe(1);
  });

  it('「あとで」の期間中は出さず、その日から再び出す', () => {
    const args = { lastBackupAt: null, latestReviewAt: at(2026, 12, 10) };
    expect(backupNudge({ ...args, today: '2026-12-16', snoozedUntil: '2026-12-17' }).show).toBe(false);
    expect(backupNudge({ ...args, today: '2026-12-17', snoozedUntil: '2026-12-17' }).show).toBe(true);
  });

  it('端末の日付が書き出し日より前に戻っていても負の日数にしない', () => {
    expect(backupNudge({ ...base, today: '2026-12-01', lastBackupAt: at(2026, 12, 14), latestReviewAt: null }).days).toBe(0);
  });
});

describe('snoozeUntil', () => {
  it('3日後(月末をまたぐ)', () => {
    expect(snoozeUntil('2026-12-30')).toBe('2027-01-02');
  });
});
