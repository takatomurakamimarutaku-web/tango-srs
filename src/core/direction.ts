// 出題方向(日本語→フランス語 / フランス語→日本語 / ミックス)。DOMに依存しない。
import type { CardDirection, StudyDirection } from './types';

/** 設定の出題方向から、1枚のカードの方向を決める。mixed のときは random() < 0.5 で frJa。 */
export function pickDirection(setting: StudyDirection, random: () => number = Math.random): CardDirection {
  if (setting === 'mixed') return random() < 0.5 ? 'frJa' : 'jaFr';
  return setting;
}

/** 出題する n 枚それぞれの方向を最初にまとめて決める(画面を描き直しても変わらないように)。 */
export function directionsFor(setting: StudyDirection, n: number, random: () => number = Math.random): CardDirection[] {
  return Array.from({ length: n }, () => pickDirection(setting, random));
}

/** 履歴の方向。古い履歴(direction なし)は日本語→フランス語とみなす。 */
export function logDirection(log: { direction?: CardDirection }): CardDirection {
  return log.direction ?? 'jaFr';
}
