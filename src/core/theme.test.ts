import { describe, expect, it } from 'vitest';
import { isThemePref, resolveTheme } from './theme';

describe('resolveTheme', () => {
  it('system は端末の設定に従う', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });
  it('light / dark は端末の設定に関係なく固定', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('isThemePref', () => {
  it('3つの値だけ受け付ける', () => {
    expect(['system', 'light', 'dark'].every(isThemePref)).toBe(true);
    expect(isThemePref('auto')).toBe(false);
    expect(isThemePref(undefined)).toBe(false);
  });
});
