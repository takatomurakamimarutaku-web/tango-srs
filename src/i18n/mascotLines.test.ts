import { describe, expect, it, vi } from 'vitest';
import { setLang } from './index';
import { MASCOT_LINES, mascotSay } from './mascotLines';

describe('MASCOT_LINES', () => {
  it('どの場面にもセリフがあり、日本語とフランス語で同じ差し込み({count} など)を使う', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    for (const [scene, lines] of Object.entries(MASCOT_LINES)) {
      expect(lines.length, scene).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line.fr && line.ja && line.frText && line.en, scene).toBeTruthy();
        expect(holes(line.frText), `${scene}: ${line.ja}`).toBe(holes(line.ja));
        expect(holes(line.en), `${scene}: ${line.ja}`).toBe(holes(line.ja));
      }
    }
  });
  it('mascotSay は seed で案を選び、値を差し込む', () => {
    expect(mascotSay('due', 0, { count: 12 })).toEqual(['C\'est parti !', '今日は12語。さくっといこう']);
    expect(mascotSay('due', 1, { count: 12 })[1]).toContain('12語');
    expect(mascotSay('hint', 5)[0]).toBe('Un indice ?');
  });
  it('画面の言語が英語なら英語の文、口ぐせはフランス語のまま', () => {
    vi.stubGlobal('document', { documentElement: { lang: 'ja' } });
    setLang('en');
    try {
      expect(mascotSay('due', 0, { count: 12 })).toEqual(['C\'est parti !', '12 words today. Quick and easy.']);
    } finally {
      setLang('ja');
      vi.unstubAllGlobals();
    }
  });
});
