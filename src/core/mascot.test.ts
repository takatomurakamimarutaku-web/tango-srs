import { describe, expect, it } from 'vitest';
import { DUE_MANY, daySeed, homeLine, isNightHour, milestoneReached, pickIndex, poseForTier, resultLineFor, resultPose, resultTier } from './mascot';

describe('resultTier', () => {
  it('0件は ok', () => {
    expect(resultTier(0, 0)).toBe('ok');
  });
  it('全問正解は perfect', () => {
    expect(resultTier(10, 10)).toBe('perfect');
    expect(resultTier(1, 1)).toBe('perfect');
  });
  it('80%以上(全問正解以外)は good', () => {
    expect(resultTier(8, 10)).toBe('good');
    expect(resultTier(9, 10)).toBe('good');
  });
  it('50%以上80%未満は ok', () => {
    expect(resultTier(5, 10)).toBe('ok');
    expect(resultTier(7, 10)).toBe('ok');
  });
  it('50%未満は low', () => {
    expect(resultTier(4, 10)).toBe('low');
    expect(resultTier(0, 3)).toBe('low');
  });
});

describe('poseForTier', () => {
  it('段階ごとのしぐさ', () => {
    expect(poseForTier('perfect')).toBe('perfect');
    expect(poseForTier('good')).toBe('happy');
    expect(poseForTier('ok')).toBe('think');
    expect(poseForTier('low')).toBe('sad');
  });
});

describe('resultPose', () => {
  it('good で新しく習得した単語があれば celebrate', () => {
    expect(resultPose('good', 2)).toBe('celebrate');
    expect(resultPose('good', 0)).toBe('happy');
  });
  it('ほかの段階は段階どおり', () => {
    expect(resultPose('perfect', 3)).toBe('perfect');
    expect(resultPose('ok', 1)).toBe('think');
    expect(resultPose('low', 1)).toBe('sad');
  });
});

describe('isNightHour', () => {
  it('18時〜翌4時台は夜', () => {
    expect([18, 23, 0, 4].map(isNightHour)).toEqual([true, true, true, true]);
    expect([5, 11, 17].map(isNightHour)).toEqual([false, false, false]);
  });
});

describe('pickIndex / daySeed', () => {
  it('seed が同じなら同じ案、範囲は 0〜n-1', () => {
    expect(pickIndex(3, 7)).toBe(1);
    expect(pickIndex(3, 7)).toBe(pickIndex(3, 7));
    expect(pickIndex(1, 99)).toBe(0);
    expect(pickIndex(3, -4)).toBe(1);
  });
  it('日付が変わると seed が変わる', () => {
    expect(daySeed('2026-12-14')).toBe(daySeed('2026-12-14'));
    expect(daySeed('2026-12-14')).not.toBe(daySeed('2026-12-15'));
  });
});

describe('homeLine', () => {
  it('期限切れがたまっていれば dueMany(びっくり)', () => {
    expect(homeLine('mascotHomeDue', 'greet', DUE_MANY, 9, 0)).toEqual({ scene: 'dueMany', pose: 'surprise' });
  });
  it('今日の復習がある: 日替わりで、時刻のあいさつか語数のセリフ', () => {
    expect(homeLine('mascotHomeDue', 'greet', 8, 9, 0)).toEqual({ scene: 'greetMorning', pose: 'greet' });
    expect(homeLine('mascotHomeDue', 'greet', 8, 14, 1)).toEqual({ scene: 'greetDay', pose: 'greet' });
    expect(homeLine('mascotHomeDue', 'greet', 8, 22, 2)).toEqual({ scene: 'greetNight', pose: 'night' });
    expect(homeLine('mascotHomeDue', 'greet', 8, 9, 3)).toEqual({ scene: 'due', pose: 'cheer' });
  });
  it('ほかの場面はしぐさをそのまま使う。対応しない key は null', () => {
    expect(homeLine('mascotHomeComeback', 'wake', 8, 9, 0)).toEqual({ scene: 'comeback', pose: 'wake' });
    expect(homeLine('mascotHomeGoalStreak', 'streak', 0, 9, 0)).toEqual({ scene: 'streak', pose: 'streak' });
    expect(homeLine('mascotHomeDone', 'relax', 0, 9, 0)).toEqual({ scene: 'done', pose: 'relax' });
    expect(homeLine('mascotHomeLimit', 'relax', 5, 9, 0)).toEqual({ scene: 'limit', pose: 'relax' });
    expect(homeLine('mascotHomeStreakKeep', 'cheer', 8, 9, 0)).toBeNull();
  });
});

describe('milestoneReached / resultLineFor', () => {
  it('越えた節目のうち一番大きいもの', () => {
    expect(milestoneReached(8, 10)).toBe(10);
    expect(milestoneReached(9, 26)).toBe(25);
    expect(milestoneReached(10, 12)).toBeNull();
    expect(milestoneReached(10, 10)).toBeNull();
  });
  it('節目 > 習得 > 段階の順', () => {
    expect(resultLineFor('ok', 1, 50)).toEqual({ scene: 'milestone', pose: 'celebrate' });
    expect(resultLineFor('good', 2, null)).toEqual({ scene: 'mastered', pose: 'celebrate' });
    expect(resultLineFor('perfect', 2, null)).toEqual({ scene: 'resultPerfect', pose: 'perfect' });
    expect(resultLineFor('low', 0, null)).toEqual({ scene: 'resultLow', pose: 'sad' });
  });
});
