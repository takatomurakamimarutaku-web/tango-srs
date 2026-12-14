// 初回の使い方ガイド(#/guide)のページ構成と、最初に自動で開くかの判定。DOMに依存しない。
import type { MascotPose } from './mascot';

/** ガイドの1ページ。文言は i18n の guide<Id>Title / guide<Id>Body、fr はヨコンのフランス語の口ぐせ。 */
/** buddy を付けたページは、ヨコンのとなりにタカピーを並べる(ふたりは仲良し)。 */
export type GuideStep = { id: GuideStepId; pose: MascotPose; buddy?: MascotPose };
export type GuideStepId = 'Welcome' | 'Friends' | 'Study' | 'Levels' | 'Words' | 'Data' | 'Ready';

export const GUIDE_STEPS: readonly GuideStep[] = [
  { id: 'Welcome', pose: 'greet' },
  { id: 'Friends', pose: 'happy', buddy: 'takaNormal' },
  { id: 'Study', pose: 'normal' },
  { id: 'Levels', pose: 'teach', buddy: 'takaRecord' },
  { id: 'Words', pose: 'normal' },
  { id: 'Data', pose: 'alert' },
  { id: 'Ready', pose: 'perfect', buddy: 'takaPraise' },
];

/** ページ番号を 0〜最後 に収める(不正な値は 0)。 */
export function clampStep(index: number, total = GUIDE_STEPS.length): number {
  if (!Number.isFinite(index) || total <= 0) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), total - 1);
}

/**
 * ホームを開いたときにガイドを自動で出すか。
 * ガイドを見ていない、かつホームのあいさつ(初回の案内)もまだ見ていない=本当に初めての起動のときだけ。
 * ガイドの追加より前から使っている人には自動で出さない(設定からいつでも開ける)。
 */
export function shouldAutoOpenGuide(seen: { guide: boolean; welcome: boolean }): boolean {
  return !seen.guide && !seen.welcome;
}
