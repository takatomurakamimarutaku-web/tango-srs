import { describe, expect, it } from 'vitest';
import { en } from './en';
import { fr } from './fr';
import { ja } from './ja';

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

describe('i18n', () => {
  // 文言を足すときは ja・fr・en の3つともに足す(足りないと型エラーとこのテストで止まる)
  it.each([['fr', fr], ['en', en]] as const)('ja と %s のキーが一致し、空の文言が無い(unit を除く)', (_name, cat) => {
    expect(Object.keys(cat).sort()).toEqual(Object.keys(ja).sort());
    for (const [k, v] of Object.entries(cat)) if (k !== 'unit') expect(v, k).not.toBe('');
  });
  it.each([['fr', fr], ['en', en]] as const)('%s は ja と同じ差し込み({count} など)を使う', (_name, cat) => {
    for (const [k, v] of Object.entries(ja)) expect(holes(cat[k as keyof typeof ja]), k).toBe(holes(v));
  });
});
