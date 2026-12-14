import { describe, expect, it } from 'vitest';
import { isNightHour, poseForTier, resultPose, resultTier } from './mascot';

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
