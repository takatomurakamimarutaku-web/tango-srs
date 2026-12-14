import { describe, expect, it } from 'vitest';
import { DUE_MANY, daySeed, homeLine, isNightHour, milestoneReached, pickIndex, poseForTier, resultLineFor, resultPose, resultTier, listLine, statsLine, isStreakMilestone, TAKA_MILESTONE, TAKA_STREAK_DAYS } from './mascot';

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
    expect(resultLineFor('ok', 1, 25)).toEqual({ scene: 'milestone', pose: 'celebrate' });
    expect(resultLineFor('good', 2, null)).toEqual({ scene: 'mastered', pose: 'celebrate' });
    expect(resultLineFor('perfect', 2, null)).toEqual({ scene: 'resultPerfect', pose: 'perfect' });
    expect(resultLineFor('low', 0, null)).toEqual({ scene: 'resultLow', pose: 'sad' });
  });
});

describe('statsLine', () => {
  const base = { reviews: 40, streak: 1, weekReviews: 20, weekRate: 60 };
  it('採点がまだ無ければ statsEmpty', () => {
    expect(statsLine({ reviews: 0, streak: 0, weekReviews: 0, weekRate: null })).toEqual({ scene: 'statsEmpty', pose: 'think' });
  });
  it('3日以上続いていれば連続学習のひとこと(正答率より先)', () => {
    expect(statsLine({ ...base, streak: 3, weekRate: 20 })).toEqual({ scene: 'streak', pose: 'streak' });
    expect(statsLine({ ...base, streak: 2 }).scene).toBe('statsSteady');
  });
  it('直近7日の正答率が80%以上なら statsHigh、50%未満なら statsLow', () => {
    expect(statsLine({ ...base, weekRate: 80 })).toEqual({ scene: 'statsHigh', pose: 'happy' });
    expect(statsLine({ ...base, weekRate: 49 })).toEqual({ scene: 'statsLow', pose: 'relax' });
    expect(statsLine({ ...base, weekRate: 50 }).scene).toBe('statsSteady');
  });
  it('直近7日の採点が10件未満なら正答率には触れない', () => {
    expect(statsLine({ ...base, weekReviews: 9, weekRate: 100 }).scene).toBe('statsSteady');
    expect(statsLine({ ...base, weekReviews: 0, weekRate: null }).scene).toBe('statsSteady');
  });
});

describe('listLine', () => {
  const base = { total: 96, shown: 96, needsFix: 0, filtered: false, selecting: false };
  it('単語が無い・絞り込みで0語のときは大きく出す', () => {
    expect(listLine({ ...base, total: 0, shown: 0 })).toEqual({ scene: 'listEmpty', pose: 'teach', big: true });
    expect(listLine({ ...base, shown: 0, filtered: true })).toEqual({ scene: 'listNoHit', pose: 'think', big: true });
  });
  it('絞り込み中・選択中は出さない', () => {
    expect(listLine({ ...base, shown: 5, filtered: true })).toBeNull();
    expect(listLine({ ...base, selecting: true })).toBeNull();
  });
  it('要修正があればその案内、無ければふつうのひとこと', () => {
    expect(listLine({ ...base, needsFix: 2 })).toEqual({ scene: 'listFix', pose: 'teach', big: false });
    expect(listLine(base)).toEqual({ scene: 'listTop', pose: 'normal', big: false });
  });
});

describe('タカピーの出番(脇役: 節目など特別なときだけ)', () => {
  it('連続日数の節目の日だけ、ホームでタカピーがほめる', () => {
    expect(isStreakMilestone(7)).toBe(true);
    expect(isStreakMilestone(8)).toBe(false);
    expect(homeLine('mascotHomeGoalStreak', 'streak', 0, 9, 0, 7)).toEqual({ scene: 'takaStreak', pose: 'takaPraise' });
    expect(homeLine('mascotHomeGoalStreak', 'streak', 0, 9, 0, 8)).toEqual({ scene: 'streak', pose: 'streak' });
  });
  it('長い連続が切れそうな日は見守る。短いうちはヨコンの従来の文(null)', () => {
    expect(homeLine('mascotHomeStreakKeep', 'cheer', 8, 9, 0, TAKA_STREAK_DAYS)).toEqual({ scene: 'takaWatch', pose: 'takaWatch' });
    expect(homeLine('mascotHomeStreakKeep', 'cheer', 8, 9, 0, TAKA_STREAK_DAYS - 1)).toBeNull();
  });
  it('習得数の大きい節目はタカピー、小さい節目はヨコン', () => {
    expect(resultLineFor('ok', 1, TAKA_MILESTONE)).toEqual({ scene: 'takaMilestone', pose: 'takaPraise' });
    expect(resultLineFor('ok', 1, 25)).toEqual({ scene: 'milestone', pose: 'celebrate' });
  });
  it('記録の画面: 長く続いていればタカピーが帳面を見せる', () => {
    expect(statsLine({ reviews: 100, streak: TAKA_STREAK_DAYS, weekReviews: 50, weekRate: 90 })).toEqual({ scene: 'takaRecord', pose: 'takaRecord' });
    expect(statsLine({ reviews: 100, streak: 3, weekReviews: 50, weekRate: 90 })).toEqual({ scene: 'streak', pose: 'streak' });
  });
});
