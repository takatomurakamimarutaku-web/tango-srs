import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('BOM・CRLF・引用符・カンマ・改行入りの値を読める', () => {
    const text = '﻿a,b,c\r\n1,"x, y","say ""hi"""\r\n2,"line1\nline2",\r\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b', 'c'],
      ['1', 'x, y', 'say "hi"'],
      ['2', 'line1\nline2', ''],
    ]);
  });
  it('空行を読み飛ばし、最後に改行が無くても読める', () => {
    expect(parseCsv('a,b\n\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('LF だけ・CR だけの改行も読める', () => {
    expect(parseCsv('a\rb\nc')).toEqual([['a'], ['b'], ['c']]);
  });
  it('空の文字列は0行', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('﻿')).toEqual([]);
  });
  it('引用符の中のカンマは区切りにしない', () => {
    expect(parseCsv('"Apparence (https://x/p?a=1,2)",z')).toEqual([['Apparence (https://x/p?a=1,2)', 'z']]);
  });
});
