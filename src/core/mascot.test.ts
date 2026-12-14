import { describe, expect, it } from 'vitest';
import { poseForTier, resultTier } from './mascot';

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
