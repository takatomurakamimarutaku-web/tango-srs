import { describe, expect, it } from 'vitest';
import { moodForResult } from './mascot';

describe('moodForResult', () => {
  it('0件は normal', () => {
    expect(moodForResult(0, 0)).toBe('normal');
  });
  it('80%以上は happy(境界を含む)', () => {
    expect(moodForResult(8, 10)).toBe('happy');
    expect(moodForResult(10, 10)).toBe('happy');
  });
  it('50%以上80%未満は normal', () => {
    expect(moodForResult(5, 10)).toBe('normal');
    expect(moodForResult(7, 10)).toBe('normal');
  });
  it('50%未満は sad', () => {
    expect(moodForResult(4, 10)).toBe('sad');
    expect(moodForResult(0, 3)).toBe('sad');
  });
});
