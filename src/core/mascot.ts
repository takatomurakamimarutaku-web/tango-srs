// マスコット「ヨコン」の表情・しぐさを決める純粋関数(DOMに依存しない)

/**
 * 表情としぐさ(絵は src/assets/yokon-<pose>.webp)。
 * 基本: normal / happy(笑顔)/ perfect(ジャンプ+星)/ think(「?」)/ sad(耳が下がって汗)
 * 追加: greet(手を振る)/ night(提灯と月)/ cheer(応援)/ surprise(びっくり)/ relax(お茶でひと息)/ wake(寝起き)/
 *       streak(得意げ+狐火)/ drum(太鼓)/ celebrate(桜吹雪)/ teach(巻物で教える)/ bow(おじぎ)/ alert(あわてる)
 */
export type MascotPose =
  | 'normal' | 'happy' | 'perfect' | 'think' | 'sad'
  | 'greet' | 'night' | 'cheer' | 'surprise' | 'relax' | 'wake' | 'streak' | 'drum' | 'celebrate' | 'teach' | 'bow' | 'alert';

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
