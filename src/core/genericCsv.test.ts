import { describe, expect, it } from 'vitest';
import { GENERIC_TEMPLATE, decodeCsvBytes, planGenericImport } from './genericCsv';
import type { Chapter, Word } from './types';

const NOW = '2026-12-14T09:00:00.000Z';
let n = 0;
const opts = (over: Partial<Parameters<typeof planGenericImport>[2]> = {}) => ({ updateExisting: false, nowIso: NOW, newId: () => `id${++n}`, deckId: 'd1', ...over });
const empty = { words: [] as Word[], chapters: [] as Chapter[] };
const old: Word = {
  id: 'w1', deckId: 'd1', word: 'apple', focus: null, reading: null, meaning: 'りんご', chapterId: 'c1', level: 4, mastered: false,
  lastReviewed: '2026-12-10', nextDue: '2026-12-14', createdAt: NOW, updatedAt: NOW,
};
const ch: Chapter = { id: 'c1', deckId: 'd1', name: 'Fruits', order: 0 };

describe('planGenericImport', () => {
  it('見出しの列名(日本語)で読み、未学習の単語として追加する。章は必要なときだけ作る', () => {
    const r = planGenericImport('表,裏,読み,章,メモ\n顔,visage,kao,体,例文\n目,yeux,,体,\n', empty, opts());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = r.plan;
    expect(p.rows).toBe(2);
    expect(p.newChapters).toEqual([{ id: expect.any(String), deckId: 'd1', name: '体', order: 0 }]);
    expect(p.added[0]).toEqual({
      id: expect.any(String), deckId: 'd1', word: '顔', focus: null, reading: 'kao', meaning: 'visage', chapterId: p.newChapters[0].id,
      level: null, mastered: false, lastReviewed: null, nextDue: null, createdAt: NOW, updatedAt: NOW, memo: '例文',
    });
    expect(p.added[1]).toMatchObject({ word: '目', reading: null, chapterId: p.newChapters[0].id });
    expect('memo' in p.added[1]).toBe(false);
  });

  it('英語・フランス語の列名、列の順番違い、BOM も読める', () => {
    const r = planGenericImport('﻿Back,Front,Notes\nchat,cat,\n', empty, opts());
    expect(r.ok && r.plan.added.map((w) => [w.word, w.meaning])).toEqual([['cat', 'chat']]);
    const f = planGenericImport('Recto,Verso\npomme,りんご\n', empty, opts());
    expect(f.ok && f.plan.added[0].word).toBe('pomme');
  });

  it('見出しが無ければ 1列目=表、2列目=裏、3列目=読み として全行を読む', () => {
    const r = planGenericImport('﻿顔,visage,kao\n目,yeux\n', empty, opts());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.rows).toBe(2);
    expect(r.plan.added.map((w) => [w.word, w.meaning, w.reading])).toEqual([['顔', 'visage', 'kao'], ['目', 'yeux', null]]);
  });

  it('空・列が1つだけ・単語の行が無いときはエラー', () => {
    expect(planGenericImport('', empty, opts())).toEqual({ ok: false, error: { code: 'empty' } });
    expect(planGenericImport('\n\n', empty, opts())).toEqual({ ok: false, error: { code: 'empty' } });
    expect(planGenericImport('apple\nbanana\n', empty, opts())).toEqual({ ok: false, error: { code: 'columns', missing: ['表', '裏'] } });
    expect(planGenericImport('表,裏\n', empty, opts())).toEqual({ ok: false, error: { code: 'noRows' } });
  });

  it('空の表・空の裏・CSV内の重複は注意を出して読み飛ばす', () => {
    const r = planGenericImport('表,裏\n,x\na,\nb,1\nb,2\n', empty, opts());
    expect(r.ok && r.plan.warnings).toEqual([
      { row: 2, code: 'noWord' },
      { row: 3, code: 'noMeaning', word: 'a' },
      { row: 5, code: 'duplicate', word: 'b' },
    ]);
    expect(r.ok && r.plan.added.map((w) => w.word)).toEqual(['b']);
  });

  it('同じ表の単語: 既定では変えない。更新を選ぶと裏・読み・メモ・章を変え、学習状況は残す', () => {
    const csv = 'front,back,reading,chapter,memo\napple,林檎,ringo,Food,赤い\n';
    const keep = planGenericImport(csv, { words: [old], chapters: [ch] }, opts());
    expect(keep.ok && [keep.plan.added.length, keep.plan.updated.length, keep.plan.unchanged]).toEqual([0, 0, 1]);
    const upd = planGenericImport(csv, { words: [old], chapters: [ch] }, opts({ updateExisting: true }));
    expect(upd.ok).toBe(true);
    if (!upd.ok) return;
    const w = upd.plan.updated[0];
    expect(w).toMatchObject({ id: 'w1', meaning: '林檎', reading: 'ringo', memo: '赤い', level: 4, nextDue: '2026-12-14', updatedAt: NOW });
    expect(w.chapterId).toBe(upd.plan.newChapters[0].id);
    expect(upd.plan.newChapters[0].name).toBe('Food');
  });

  it('更新: 変わらなければ変更なし。CSVに無い列は今の値のまま', () => {
    const r = planGenericImport('表,裏\napple,りんご\n', { words: [{ ...old, reading: 'x', memo: 'm' }], chapters: [ch] }, opts({ updateExisting: true }));
    expect(r.ok && [r.plan.updated.length, r.plan.unchanged]).toEqual([0, 1]);
  });

  it('ひな形はそのまま取り込める', () => {
    const r = planGenericImport(GENERIC_TEMPLATE, empty, opts());
    expect(r.ok && r.plan.added.map((w) => [w.word, w.meaning, w.reading, w.memo])).toEqual([['顔', 'visage', 'kao', '例: 顔を洗う']]);
  });
});

describe('decodeCsvBytes', () => {
  it('UTF-8 はそのまま、読めなければ Shift_JIS で読む', () => {
    expect(decodeCsvBytes(new TextEncoder().encode('表,裏\n顔,visage'))).toBe('表,裏\n顔,visage');
    // 「表,裏」の Shift_JIS
    const sjis = new Uint8Array([0x95, 0x5c, 0x2c, 0x97, 0xa0]);
    expect(decodeCsvBytes(sjis)).toBe('表,裏');
  });
});
