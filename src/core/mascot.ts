// マスコット「ヨコン」の表情・しぐさを決める純粋関数(DOMに依存しない)

/**
 * 表情としぐさ(絵は src/assets/yokon-<pose>.webp)。
 * 基本: normal / happy(笑顔)/ perfect(ジャンプ+星)/ think(「?」)/ sad(耳が下がって汗)
 * 追加: greet(手を振る)/ night(提灯と月)/ cheer(応援)/ surprise(びっくり)/ relax(お茶でひと息)/ wake(寝起き)/
 *       streak(得意げ+狐火)/ drum(太鼓)/ celebrate(桜吹雪)/ teach(巻物で教える)/ bow(おじぎ)/ alert(あわてる)
 */
export type MascotPose =
  | 'normal' | 'happy' | 'perfect' | 'think' | 'sad'
  | 'greet' | 'night' | 'cheer' | 'surprise' | 'relax' | 'wake' | 'streak' | 'drum' | 'celebrate' | 'teach' | 'bow' | 'alert'
  // 2体目のキャラクター「タカピー」(鷹の先輩。節目など特別なときだけ出る脇役。絵は src/assets/takapi-*.webp)
  | 'takaNormal' | 'takaPraise' | 'takaWatch' | 'takaRecord'
  | 'takaCheer' | 'takaProud' | 'takaLaugh' | 'takaShy' | 'takaSweets' | 'takaSleepy' | 'takaSurprise' | 'takaThink'
  // ふたり一緒の絵(1枚にヨコンとタカピーが入っている。絵は src/assets/takapi-duo-*.webp)
  | 'duoTogether' | 'duoPat' | 'duoStudy' | 'duoCelebrate';

export type ResultTier = 'perfect' | 'good' | 'ok' | 'low';

/** 結果の段階。全問正解は perfect、80% 以上は good、50% 未満は low、それ以外と 0 件は ok。 */
export function resultTier(correct: number, total: number): ResultTier {
  if (total <= 0) return 'ok';
  if (correct >= total) return 'perfect';
  const rate = correct / total;
  if (rate >= 0.8) return 'good';
  if (rate < 0.5) return 'low';
  return 'ok';
}

const POSE: Record<ResultTier, MascotPose> = { perfect: 'perfect', good: 'happy', ok: 'think', low: 'sad' };

export function poseForTier(tier: ResultTier): MascotPose {
  return POSE[tier];
}

/** 結果発表のしぐさ。よくできた回(good)で新しく習得した単語があれば、桜吹雪で祝う。 */
export function resultPose(tier: ResultTier, newlyMastered: number): MascotPose {
  return tier === 'good' && newlyMastered > 0 ? 'celebrate' : POSE[tier];
}

/** 夜(18時〜翌5時前)かどうか。夜のあいさつは Bonsoir と提灯のヨコンにする。 */
export function isNightHour(hour: number): boolean {
  return hour >= 18 || hour < 5;
}

/** セリフの場面(文は src/i18n/mascotLines.ts)。 */
export type MascotScene =
  | 'greetMorning' | 'greetDay' | 'greetNight' | 'due' | 'dueMany' | 'done' | 'limit' | 'comeback' | 'streak'
  | 'drum' | 'resultPerfect' | 'resultGood' | 'resultOk' | 'resultLow' | 'mastered' | 'milestone'
  | 'hint' | 'wordAdded' | 'backupDone' | 'backupRemind'
  | 'statsEmpty' | 'statsHigh' | 'statsLow' | 'statsSteady' | 'listTop' | 'listFix' | 'listEmpty' | 'listNoHit'
  // タカピーの場面
  | 'takaStreak' | 'takaWatch' | 'takaMilestone' | 'takaRecord'
  | 'takaCheer' | 'takaSweets' | 'takaNight' | 'takaPerfect' | 'takaThink' | 'takaShy';

/** n 個の案から seed で1つ選ぶ(0〜n-1)。seed が同じなら同じ案。 */
export function pickIndex(n: number, seed: number): number {
  if (n <= 1) return 0;
  const s = Math.abs(Math.trunc(seed));
  return s % n;
}

/** 日付(YYYY-MM-DD)から日替わりの seed を作る。 */
export function daySeed(date: string): number {
  let hash = 0;
  for (const ch of date) hash = (hash * 31 + ch.charCodeAt(0)) % 1000003;
  return hash;
}

/** 期限切れが「たまっている」とみなす数。 */
export const DUE_MANY = 50;

export type HomeLine = { scene: MascotScene; pose: MascotPose } | null;

/**
 * ホームのセリフの場面。homeMascot の結果(key)を、セリフ集の場面としぐさに読み替える。
 * - 今日の復習がある: 期限切れ(期限を過ぎた語。新しい単語は数えない)が DUE_MANY 以上なら dueMany(びっくり)。それ以外は日替わりで、時刻のあいさつ(朝5〜11時 / 昼 / 夜18〜5時)か、今日の語数のセリフ。
 * - null のとき(連続が切れそう、など)は、homeMascot の文言をそのまま使う。
 */
/** タカピーがホームでほめる、連続日数の節目。 */
export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 100, 200, 365] as const;
/** タカピーが見守り・記録の案内に出はじめる連続日数。 */
export const TAKA_STREAK_DAYS = 7;
/** タカピーが結果発表でほめる、習得数の節目の下限(それより小さい節目はヨコンが祝う)。 */
export const TAKA_MILESTONE = 50;

export function isStreakMilestone(days: number): boolean {
  return (STREAK_MILESTONES as readonly number[]).includes(days);
}

/** 結果発表でタカピーが全問正解におどろく、最小の問題数。 */
export const TAKA_PERFECT_MIN = 20;
/** ふたり一緒の絵で祝う節目(連続日数・習得数とも)。 */
export const DUO_MILESTONE = 100;

/** 連続日数の節目の日のしぐさ。3日=翼を上げる、7日=笑う、14・21日=ヨコンをなでる、30・50日=得意げ、100日〜=ふたりでハイタッチ。 */
export function streakMilestonePose(days: number): MascotPose {
  if (days >= DUO_MILESTONE) return 'duoCelebrate';
  if (days >= 30) return 'takaProud';
  if (days >= 14) return 'duoPat';
  if (days >= 7) return 'takaLaugh';
  return 'takaPraise';
}

/** タカピーがねむそうにする時刻(22時〜翌5時前)。 */
export function isLateHour(hour: number): boolean {
  return hour >= 22 || hour < 5;
}

export function homeLine(key: string, pose: MascotPose, overdue: number, hour: number, seed: number, streakDays = 0): HomeLine {
  switch (key) {
    case 'mascotHomeDue': {
      if (overdue >= DUE_MANY) return { scene: 'dueMany', pose: 'surprise' };
      // 長く続いている人には、ときどき(5日に1回くらい)タカピーが翼を広げて送り出す
      if (streakDays >= TAKA_STREAK_DAYS && seed % 5 === 0) return { scene: 'takaCheer', pose: 'takaCheer' };
      if (Math.trunc(seed / 3) % 2 === 1) return { scene: 'due', pose: 'cheer' };
      if (isNightHour(hour)) return { scene: 'greetNight', pose: 'night' };
      return { scene: hour < 11 ? 'greetMorning' : 'greetDay', pose: 'greet' };
    }
    case 'mascotHomeComeback':
      return { scene: 'comeback', pose };
    case 'mascotHomeGoalStreak':
      // 連続日数の節目の日だけ、タカピーが出てほめる
      if (isStreakMilestone(streakDays)) return { scene: 'takaStreak', pose: streakMilestonePose(streakDays) };
      // 節目でない日も、長く続いていれば、ときどき(4日に1回くらい)タカピーが甘いものの話をする
      if (streakDays >= TAKA_STREAK_DAYS && seed % 4 === 0) return { scene: 'takaSweets', pose: 'takaSweets' };
      return { scene: 'streak', pose };
    case 'mascotHomeStreakKeep':
      // 長く続いている記録が今日で切れそうなときは、タカピーが止まり木から見守る(短いうちはヨコンの従来の文)。夜おそくはねむそうにしている
      if (streakDays < TAKA_STREAK_DAYS) return null;
      return isLateHour(hour) ? { scene: 'takaNight', pose: 'takaSleepy' } : { scene: 'takaWatch', pose: 'takaWatch' };
    case 'mascotHomeDone':
      // 「お茶にしよう」などのセリフなので、目標達成のときもお茶のしぐさにそろえる
      return { scene: 'done', pose: 'relax' };
    case 'mascotHomeLimit':
      return { scene: 'limit', pose };
    default:
      return null;
  }
}

/** 習得した単語の合計の節目。 */
export const MILESTONES = [10, 25, 50, 100, 150, 200, 300, 500, 1000] as const;

/** before → after で越えた節目のうち一番大きいもの。越えていなければ null。 */
export function milestoneReached(before: number, after: number): number | null {
  let hit: number | null = null;
  for (const m of MILESTONES) if (before < m && m <= after) hit = m;
  return hit;
}

const TIER_SCENE: Record<ResultTier, MascotScene> = { perfect: 'resultPerfect', good: 'resultGood', ok: 'resultOk', low: 'resultLow' };

/**
 * 結果発表の場面としぐさ。節目を越えた → milestone(桜吹雪)、よくできた回で新しく習得 → mastered(桜吹雪)、それ以外は段階どおり。
 * 全問正解は節目がなければ perfect のまま。
 */
export function resultLineFor(tier: ResultTier, newlyMastered: number, milestone: number | null, total = 0, seed = 1): { scene: MascotScene; pose: MascotPose } {
  if (milestone != null) {
    if (milestone < TAKA_MILESTONE) return { scene: 'milestone', pose: 'celebrate' };
    return { scene: 'takaMilestone', pose: milestone >= DUO_MILESTONE ? 'duoCelebrate' : 'takaPraise' };
  }
  if (tier === 'good' && newlyMastered > 0) return { scene: 'mastered', pose: 'celebrate' };
  // 問題数の多い回の全問正解は、ときどき(3回に1回くらい)タカピーがおどろく。それ以外はヨコンのジャンプ
  if (tier === 'perfect' && total >= TAKA_PERFECT_MIN && seed % 3 === 0) return { scene: 'takaPerfect', pose: 'takaSurprise' };
  return { scene: TIER_SCENE[tier], pose: POSE[tier] };
}

/** 記録画面で正答率に触れるのに必要な、直近7日の採点数(少ないと数字がぶれるので言わない)。 */
export const STATS_MIN_REVIEWS = 10;
/** 記録画面で連続学習に触れる日数。 */
export const STATS_STREAK_DAYS = 3;

/**
 * 記録画面のひとこと(1画面に1回)。数字の読み上げは画面にまかせ、感想だけを言う。
 * まだ採点なし → statsEmpty / 3日以上連続 → streak(ホームと同じ場面)/ 直近7日が80%以上 → statsHigh /
 * 50%未満 → statsLow(責めない)/ それ以外 → statsSteady。
 */
export function statsLine(s: { reviews: number; streak: number; weekReviews: number; weekRate: number | null }, seed = 0): { scene: MascotScene; pose: MascotPose } {
  if (s.reviews === 0) return { scene: 'statsEmpty', pose: 'think' };
  // 長く続いているときは、記録係のタカピーが出る。日替わりで、帳面を見せる・数字を考える・照れる
  if (s.streak >= TAKA_STREAK_DAYS) {
    const k = pickIndex(3, seed);
    return k === 1 ? { scene: 'takaThink', pose: 'takaThink' } : k === 2 ? { scene: 'takaShy', pose: 'takaShy' } : { scene: 'takaRecord', pose: 'takaRecord' };
  }
  if (s.streak >= STATS_STREAK_DAYS) return { scene: 'streak', pose: 'streak' };
  if (s.weekReviews >= STATS_MIN_REVIEWS && s.weekRate != null) {
    if (s.weekRate >= 80) return { scene: 'statsHigh', pose: 'happy' };
    if (s.weekRate < 50) return { scene: 'statsLow', pose: 'relax' };
  }
  return { scene: 'statsSteady', pose: 'normal' };
}

/**
 * 単語一覧のひとこと。
 * 単語が1語もない → listEmpty(大きく)/ 絞り込みで0語 → listNoHit(大きく)/
 * 絞り込み中・選択中は出さない(結果を上に詰める)/ 要修正がある → listFix / それ以外 → listTop。
 */
export function listLine(s: { total: number; shown: number; needsFix: number; filtered: boolean; selecting: boolean }): { scene: MascotScene; pose: MascotPose; big: boolean } | null {
  if (s.total === 0) return { scene: 'listEmpty', pose: 'teach', big: true };
  if (s.shown === 0) return { scene: 'listNoHit', pose: 'think', big: true };
  if (s.filtered || s.selecting) return null;
  if (s.needsFix > 0) return { scene: 'listFix', pose: 'teach', big: false };
  return { scene: 'listTop', pose: 'normal', big: false };
}
