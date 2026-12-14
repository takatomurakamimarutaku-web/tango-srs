import { describe, expect, it } from 'vitest';
import { directionsFor, logDirection, pickDirection } from './direction';

describe('pickDirection', () => {
  it('固定の方向はそのまま返す', () => {
    expect(pickDirection('jaFr', () => 0)).toBe('jaFr');
    expect(pickDirection('frJa', () => 0.9)).toBe('frJa');
  });
  it('mixed は乱数で決まる', () => {
    expect(pickDirection('mixed', () => 0.1)).toBe('frJa');
    expect(pickDirection('mixed', () => 0.5)).toBe('jaFr');
    expect(pickDirection('mixed', () => 0.99)).toBe('jaFr');
  });
});

describe('directionsFor', () => {
  it('件数分の方向を返す', () => {
    const seq = [0.1, 0.7, 0.3];
    let i = 0;
    expect(directionsFor('mixed', 3, () => seq[i++])).toEqual(['frJa', 'jaFr', 'frJa']);
    expect(directionsFor('frJa', 2)).toEqual(['frJa', 'frJa']);
    expect(directionsFor('jaFr', 0)).toEqual([]);
  });
});

describe('logDirection', () => {
  it('direction の無い古い履歴は jaFr', () => {
    expect(logDirection({})).toBe('jaFr');
    expect(logDirection({ direction: 'frJa' })).toBe('frJa');
  });
});
