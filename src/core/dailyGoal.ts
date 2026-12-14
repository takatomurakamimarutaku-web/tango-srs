// ホームの「今日の目標」と「連続学習日数」。学習履歴(reviewLogs)から計算し、データは増やさない。DOMに依存しない。
import { diffDays, isoToLocalYmd, type YMD } from './date';
import type { MascotPose } from './mascot';
import { studyStreak, type DayOf } from './stats';
import type { ReviewLog } from './types';

/**
 * 今日の目標。done = 今日採点した語数(同じ語は1回)、left = 今日これから出題できる語数(期限の語を上限で切った数)。
 * 目標 total = done + left。朝の時点では「今日の復習件数」と同じで、採点するたびに done が増え left が減る。
 */
export type TodayGoal = {
  done: number;
  total: number;
  /** 0〜100 の整数 */
  percent: number;
  /** 目標があり、全部終えた */
  achieved: boolean;
};

export function todayGoal(done: number, left: number): TodayGoal {
  const d = Math.max(0, Math.floor(done));
  const total = d + Math.max(0, Math.floor(left));
  return { done: d, total, percent: total > 0 ? Math.floor((d / total) * 100) : 0, achieved: total > 0 && d >= total };
}

/** 連続学習日数の状態。days は今日まだ学習していなければ昨日までの連続(記録画面と同じ studyStreak)。 */
export type StreakStatus = {
  days: number;
  studiedToday: boolean;
  /** 昨日まで続いていて、今日はまだ学習していない(今日学習すれば days + 1 になる) */
  pending: boolean;
  /** 今日学習していなくて連続が切れている(過去に学習したことはある)。最後に学習した日から今日までの日数 */
  brokenSince: number | null;
};

export function streakStatus(logs: readonly ReviewLog[], today: YMD, dayOf: DayOf = isoToLocalYmd): StreakStatus {
  const days = studyStreak(logs, today, dayOf);
  const studied = new Set(logs.map((l) => dayOf(l.reviewedAt)));
  const studiedToday = studied.has(today);
  let brokenSince: number | null = null;
  if (!studiedToday && days === 0 && studied.size > 0) {
    // 最後に学習した日(未来の日付の記録は無視する)
    const past = [...studied].map((d) => diffDays(d, today)).filter((n) => n > 0);
    if (past.length) brokenSince = Math.min(...past);
  }
  return { days, studiedToday, pending: !studiedToday && days > 0, brokenSince };
}

/** ホームのヨコンのひとこと。key は i18n の文言キー(mascotHome*)、fr はフランス語の口ぐせのキー。 */
export type HomeMascot = {
  pose: MascotPose;
  fr: 'mascotHelloFr' | 'mascotBravoFr' | 'mascotOkFr' | 'mascotParfaitFr' | 'mascotCourageFr';
  key: 'mascotHomeDue' | 'mascotHomeStreakKeep' | 'mascotHomeComeback' | 'mascotHomeLimit' | 'mascotHomeDone' | 'mascotHomeGoalStreak';
};

/**
 * 優先順:
 * 1. 今日の目標を達成した → perfect(連続が2日以上なら日数を言う)
 * 2. まだ出題できる語がある: 連続が今日で途切れそう → normal「今日もやれば n+1 日」、連続が切れていた → sad「おかえり」、それ以外 → normal
 * 3. 期限の語はあるが上限に達した → think
 * 4. 何もない → happy
 * 初回のあいさつ(welcome)は UI 側で先に判定する。
 */
export function homeMascot(goal: TodayGoal, left: number, dueAll: number, streak: StreakStatus): HomeMascot {
  if (goal.achieved && goal.done > 0) {
    return streak.days >= 2
      ? { pose: 'streak', fr: 'mascotParfaitFr', key: 'mascotHomeGoalStreak' }
      : { pose: 'perfect', fr: 'mascotParfaitFr', key: 'mascotHomeDone' };
  }
  if (left > 0) {
    if (streak.pending) return { pose: 'cheer', fr: 'mascotCourageFr', key: 'mascotHomeStreakKeep' };
    if (streak.brokenSince != null) return { pose: 'wake', fr: 'mascotHelloFr', key: 'mascotHomeComeback' };
    return { pose: 'greet', fr: 'mascotHelloFr', key: 'mascotHomeDue' };
  }
  if (dueAll > 0) return { pose: 'relax', fr: 'mascotOkFr', key: 'mascotHomeLimit' };
  return { pose: 'relax', fr: 'mascotBravoFr', key: 'mascotHomeDone' };
}
