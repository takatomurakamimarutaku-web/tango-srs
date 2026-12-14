// マスコット「ヨコン」の表情・しぐさを決める純粋関数(DOMに依存しない)

/** 表情としぐさ。perfect=ジャンプ+星、happy=しっぽを振る、think=首をかしげる、sad=耳が下がって汗 */
export type MascotPose = 'normal' | 'happy' | 'perfect' | 'think' | 'sad';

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
