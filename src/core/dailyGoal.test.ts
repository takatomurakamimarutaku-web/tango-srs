import { describe, expect, it } from 'vitest';
import { homeMascot, streakStatus, todayGoal } from './dailyGoal';
import type { ReviewLog } from './types';

const dayOf = (iso: string) => iso.slice(0, 10);
let n = 0;
function log(day: string, wordId = 'a'): ReviewLog {
  return { id: `l${n++}`, wordId, reviewedAt: `${day}T09:00:00.000Z`, readingOk: true, meaningOk: true, levelBefore: 2, levelAfter: 4, masteredAfter: false };
}
const TODAY = '2026-12-14';

describe('todayGoal', () => {
  it('朝: 何も採点していなければ 0 / 残り', () => {
    expect(todayGoal(0, 20)).toEqual({ done: 0, total: 20, percent: 0, achieved: false });
  });
  it('途中: 採点した分だけ進む。percent は切り捨て', () => {
    expect(todayGoal(7, 14)).toEqual({ done: 7, total: 21, percent: 33, achieved: false });
  });
  it('残りが 0 になれば達成(上限で止まった場合も今日の分は達成)', () => {
    expect(todayGoal(20, 0)).toEqual({ done: 20, total: 20, percent: 100, achieved: true });
  });
  it('目標が無い日(期限の語も採点も無い)は達成扱いにしない', () => {
    expect(todayGoal(0, 0)).toEqual({ done: 0, total: 0, percent: 0, achieved: false });
  });
  it('負の数や小数は丸める', () => {
    expect(todayGoal(-1, 2.7)).toEqual({ done: 0, total: 2, percent: 0, achieved: false });
  });
});

describe('streakStatus', () => {
  it('記録が無ければ 0 日、切れてもいない', () => {
    expect(streakStatus([], TODAY, dayOf)).toEqual({ days: 0, studiedToday: false, pending: false, brokenSince: null });
  });
  it('今日学習済み: 今日を含めて数える', () => {
    expect(streakStatus([log('2026-12-14'), log('2026-12-13'), log('2026-12-12')], TODAY, dayOf)).toEqual({ days: 3, studiedToday: true, pending: false, brokenSince: null });
  });
  it('昨日まで続いていて今日まだ: 連続は切れていない(pending)', () => {
    expect(streakStatus([log('2026-12-13'), log('2026-12-12')], TODAY, dayOf)).toEqual({ days: 2, studiedToday: false, pending: true, brokenSince: null });
  });
  it('一昨日以前で止まっている: 0 日、最後に学習した日から何日か', () => {
    expect(streakStatus([log('2026-12-11'), log('2026-12-01')], TODAY, dayOf)).toEqual({ days: 0, studiedToday: false, pending: false, brokenSince: 3 });
  });
  it('未来の日付の記録は連続にも「最後に学習した日」にも数えない', () => {
    expect(streakStatus([log('2026-12-20')], TODAY, dayOf)).toEqual({ days: 0, studiedToday: false, pending: false, brokenSince: null });
  });
  it('月・年をまたいでも続く', () => {
    expect(streakStatus([log('2027-01-01'), log('2026-12-31'), log('2026-12-30')], '2027-01-01', dayOf).days).toBe(3);
  });
});

describe('homeMascot', () => {
  const none = { days: 0, studiedToday: false, pending: false, brokenSince: null };
  it('今日の目標を達成: perfect。2日以上続いていれば得意げ(streak)と日数のセリフ', () => {
    expect(homeMascot(todayGoal(10, 0), 0, 0, { ...none, days: 5, studiedToday: true })).toEqual({ pose: 'streak', fr: 'mascotParfaitFr', key: 'mascotHomeGoalStreak' });
    expect(homeMascot(todayGoal(10, 0), 0, 0, { ...none, days: 1, studiedToday: true }).key).toBe('mascotHomeDone');
  });
  it('上限で止まっても今日の分を終えていれば達成', () => {
    expect(homeMascot(todayGoal(20, 0), 0, 5, { ...none, days: 1, studiedToday: true }).pose).toBe('perfect');
  });
  it('連続が今日で途切れそう: 続けようと促す', () => {
    expect(homeMascot(todayGoal(0, 8), 8, 8, { ...none, days: 4, pending: true })).toEqual({ pose: 'cheer', fr: 'mascotCourageFr', key: 'mascotHomeStreakKeep' });
  });
  it('連続が切れていた: おかえり', () => {
    expect(homeMascot(todayGoal(0, 8), 8, 8, { ...none, brokenSince: 5 }).key).toBe('mascotHomeComeback');
  });
  it('はじめての学習や今日の続き: 今日の語数', () => {
    expect(homeMascot(todayGoal(0, 8), 8, 8, none).key).toBe('mascotHomeDue');
    expect(homeMascot(todayGoal(3, 5), 5, 5, { ...none, days: 2, studiedToday: true }).key).toBe('mascotHomeDue');
  });
  it('採点せずに上限 0 で止まっている: relax', () => {
    expect(homeMascot(todayGoal(0, 0), 0, 5, none)).toEqual({ pose: 'relax', fr: 'mascotOkFr', key: 'mascotHomeLimit' });
  });
  it('期限の語が無い: relax', () => {
    expect(homeMascot(todayGoal(0, 0), 0, 0, none)).toEqual({ pose: 'relax', fr: 'mascotBravoFr', key: 'mascotHomeDone' });
  });
});
