import { describe, expect, it } from 'vitest';
import { formatRemaining, isSessionLength, limitSession, sessionMinutes, sessionRemainingMs, sessionTimeUp, sessionWordCap } from './sessionLength';
import { normalizeSettings } from './settings';

describe('sessionLength', () => {
  it('値の判定', () => {
    for (const v of ['all', 'w10', 'w20', 'm5', 'm10']) expect(isSessionLength(v)).toBe(true);
    for (const v of ['w5', '', null, 10, undefined]) expect(isSessionLength(v)).toBe(false);
  });
  it('語数と分', () => {
    expect(sessionWordCap('w10')).toBe(10);
    expect(sessionWordCap('w20')).toBe(20);
    expect(sessionWordCap('m5')).toBeNull();
    expect(sessionWordCap('all')).toBeNull();
    expect(sessionMinutes('m5')).toBe(5);
    expect(sessionMinutes('m10')).toBe(10);
    expect(sessionMinutes('w10')).toBeNull();
  });
  it('語数の指定は先頭から切る。足りなければそのまま', () => {
    const q = Array.from({ length: 25 }, (_, i) => i);
    expect(limitSession(q, 'w10')).toEqual(q.slice(0, 10));
    expect(limitSession(q, 'w20')).toHaveLength(20);
    expect(limitSession(q.slice(0, 3), 'w10')).toEqual([0, 1, 2]);
    expect(limitSession(q, 'all')).toHaveLength(25);
    expect(limitSession(q, 'm5')).toHaveLength(25);
  });
  it('時間切れは指定の分ちょうどから', () => {
    expect(sessionTimeUp('m5', 5 * 60_000 - 1)).toBe(false);
    expect(sessionTimeUp('m5', 5 * 60_000)).toBe(true);
    expect(sessionTimeUp('w10', 99 * 60_000)).toBe(false);
    expect(sessionTimeUp('all', 99 * 60_000)).toBe(false);
  });
  it('残り時間', () => {
    expect(sessionRemainingMs('m10', 60_000)).toBe(9 * 60_000);
    expect(sessionRemainingMs('m5', 6 * 60_000)).toBe(0);
    expect(sessionRemainingMs('w10', 0)).toBeNull();
    expect(formatRemaining(5 * 60_000)).toBe('5:00');
    expect(formatRemaining(245_001)).toBe('4:06');
    expect(formatRemaining(-5)).toBe('0:00');
  });
  it('設定に無い・不正なら all(今まで通り)', () => {
    expect(normalizeSettings({}).sessionLength).toBe('all');
    expect(normalizeSettings({ sessionLength: 'x' }).sessionLength).toBe('all');
    expect(normalizeSettings({ sessionLength: 'm5' }).sessionLength).toBe('m5');
  });
});
