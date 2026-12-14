import { describe, expect, it } from 'vitest';
import { addDays, compareYmd, diffDays, isYmd, toLocalYmd } from './date';

describe('date', () => {
  it('toLocalYmd はローカル日付を返す', () => {
    expect(toLocalYmd(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(toLocalYmd(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });

  it('addDays は月・年・うるう年をまたぐ', () => {
    expect(addDays('2026-07-22', 15)).toBe('2026-08-06');
    expect(addDays('2026-12-30', 2)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('diffDays / compareYmd', () => {
    expect(diffDays('2026-07-23', '2026-12-14')).toBe(144);
    expect(diffDays('2026-12-14', '2026-12-14')).toBe(0);
    expect(compareYmd('2026-08-01', '2026-07-31')).toBeGreaterThan(0);
    expect(compareYmd('2026-07-31', '2026-08-01')).toBeLessThan(0);
    expect(compareYmd('2026-08-01', '2026-08-01')).toBe(0);
  });

  it('isYmd', () => {
    expect(isYmd('2026-02-28')).toBe(true);
    expect(isYmd('2026-02-30')).toBe(false);
    expect(isYmd('2026-2-3')).toBe(false);
    expect(isYmd(null)).toBe(false);
  });
});
