import { describe, expect, it } from 'vitest';
import { clampStep, GUIDE_STEPS, shouldAutoOpenGuide } from './guide';
import { ja } from '../i18n/ja';

describe('使い方ガイド', () => {
  it('初めての起動だけ自動で開く', () => {
    expect(shouldAutoOpenGuide({ guide: false, welcome: false })).toBe(true);
    expect(shouldAutoOpenGuide({ guide: true, welcome: false })).toBe(false);
    // ガイド追加前から使っている人(あいさつは見た)には出さない
    expect(shouldAutoOpenGuide({ guide: false, welcome: true })).toBe(false);
    expect(shouldAutoOpenGuide({ guide: true, welcome: true })).toBe(false);
  });

  it('ページ番号を範囲に収める', () => {
    const last = GUIDE_STEPS.length - 1;
    expect(clampStep(0)).toBe(0);
    expect(clampStep(-1)).toBe(0);
    expect(clampStep(99)).toBe(last);
    expect(clampStep(2.7)).toBe(2);
    expect(clampStep(Number.NaN)).toBe(0);
  });

  it('ページの id は重複せず、各ページの文言がある', () => {
    const ids = GUIDE_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(ja[`guide${id}Title` as keyof typeof ja], id).toBeTruthy();
      expect(ja[`guide${id}Body` as keyof typeof ja], id).toBeTruthy();
      expect(ja[`guide${id}Fr` as keyof typeof ja], id).toBeTruthy();
    }
  });
});
