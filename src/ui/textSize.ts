// 学習カードの文字の大きさを <html data-text-size> に反映する。大きさの倍率は style.css の --study-scale。
import type { TextSize } from '../core/types';

export function applyTextSize(size: TextSize): void {
  document.documentElement.dataset.textSize = size;
}
