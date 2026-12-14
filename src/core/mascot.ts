// マスコット「ヨコン」の表情を決める純粋関数(DOMに依存しない)

export type MascotMood = 'normal' | 'happy' | 'sad';

/** 結果画面の表情。正解率 80% 以上は happy、50% 未満は sad、それ以外と 0 件は normal。 */
export function moodForResult(correct: number, total: number): MascotMood {
  if (total <= 0) return 'normal';
  const rate = correct / total;
  if (rate >= 0.8) return 'happy';
  if (rate < 0.5) return 'sad';
  return 'normal';
}
