import { describe, expect, it } from 'vitest';
import { fr } from './fr';
import { ja } from './ja';

describe('i18n', () => {
  it('ja と fr のキーが一致し、空の文言が無い(unit を除く)', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(ja).sort());
    for (const [k, v] of Object.entries(ja)) if (k !== 'unit') expect(v, k).not.toBe('');
  });
});
