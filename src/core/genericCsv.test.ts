import { describe, expect, it } from 'vitest';
import { GENERIC_TEMPLATE, SHARE_COLUMNS, STANDARD_COLUMNS, buildStandardCsv, decodeCsvBytes, exportFileName, planGenericImport } from './genericCsv';
import { parseCsv } from './csv';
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

  it('ひな形はそのまま取り込める(未学習・レベル4・習得済み)', () => {
    const r = planGenericImport(GENERIC_TEMPLATE, empty, opts({ today: '2026-12-14' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.warnings).toEqual([]);
    expect(r.plan.added.map((w) => [w.word, w.meaning, w.reading, w.memo, w.level, w.mastered, w.nextDue])).toEqual([
      ['顔', 'visage', 'kao', '例: 顔を洗う', null, false, null],
      ['目', 'yeux', 'me', undefined, 4, false, '2026-12-18'],
      ['ありがとう', 'merci', 'arigatō', undefined, null, true, null],
    ]);
  });

  it('列の空のセル: 新しい単語は初期値(未学習・習得済みでない・要修正なし)', () => {
    const r = planGenericImport('表,裏,レベル,習得済み,次回,最終学習日,要修正\na,1,,,,,\n', empty, opts());
    expect(r.ok && r.plan.added[0]).toMatchObject({ level: null, mastered: false, nextDue: null, lastReviewed: null });
    expect(r.ok && 'needsFix' in r.plan.added[0]).toBe(false);
  });

  it('学習状況の列: レベル・次回・最終学習日・要修正を読む。日付は 2026/12/14 も読む。全角数字も読む', () => {
    const r = planGenericImport(
      '表,裏,レベル,習得済み,次回,最終学習日,要修正\na,1,7,,2026/12/20,2026/12/13,○\nb,2,１０,,,2026-12-01,\nc,3,4,,,,\nd,4,2,TRUE,2026-12-20,2026-12-10,\n',
      empty,
      opts({ today: '2026-12-14' }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.warnings).toEqual([]);
    const [a, b, c, d] = r.plan.added;
    expect(a).toMatchObject({ level: 7, mastered: false, nextDue: '2026-12-20', lastReviewed: '2026-12-13', needsFix: true });
    // 次回が空なら 最終学習日 + レベル、最終学習日も空なら 今日 + レベル
    expect(b).toMatchObject({ level: 10, nextDue: '2026-12-11', lastReviewed: '2026-12-01' });
    expect(c).toMatchObject({ level: 4, nextDue: '2026-12-18', lastReviewed: null });
    // 習得済みならレベル・次回は持たない
    expect(d).toMatchObject({ level: null, mastered: true, nextDue: null, lastReviewed: '2026-12-10' });
  });

  it('読めない値は注意を出して初期値にする', () => {
    const r = planGenericImport('表,裏,レベル,習得済み,次回,要修正\na,1,16,たぶん,明日,?\n', empty, opts({ today: '2026-12-14' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.added[0]).toMatchObject({ level: null, mastered: false, nextDue: null });
    expect(r.plan.warnings.map((w) => w.code)).toEqual(['value', 'value', 'value']);
    expect(r.plan.warnings[0]).toMatchObject({ column: '要修正', value: '?' });
  });

  it('既存の単語の学習状況は updateProgress のときだけ変える。空のレベルは未学習に戻す', () => {
    const csv = '表,裏,レベル,習得済み,次回\napple,りんご,10,,2026-12-30\n';
    const keep = planGenericImport(csv, { words: [old], chapters: [ch] }, opts({ updateExisting: true }));
    expect(keep.ok && [keep.plan.updated.length, keep.plan.unchanged]).toEqual([0, 1]);
    const upd = planGenericImport(csv, { words: [old], chapters: [ch] }, opts({ updateProgress: true }));
    // 最終学習日の列が無いので今の値のまま
    expect(upd.ok && upd.plan.updated[0]).toMatchObject({ id: 'w1', meaning: 'りんご', level: 10, nextDue: '2026-12-30', lastReviewed: '2026-12-10' });
    const reset = planGenericImport('表,裏,レベル\napple,違う意味,\n', { words: [old], chapters: [ch] }, opts({ updateProgress: true }));
    expect(reset.ok && reset.plan.updated[0]).toMatchObject({ meaning: 'りんご', level: null, mastered: false, nextDue: null });
    // 習得済みの列が無ければ、習得済みの単語はレベルが空でも習得済みのまま。レベルがあれば学習中に戻す
    const m = { ...old, level: null, mastered: true, nextDue: null };
    const stay = planGenericImport('表,裏,レベル\napple,りんご,\n', { words: [m], chapters: [ch] }, opts({ updateProgress: true }));
    expect(stay.ok && stay.plan.unchanged).toBe(1);
    const back = planGenericImport('表,裏,レベル\napple,りんご,2\n', { words: [m], chapters: [ch] }, opts({ updateProgress: true, today: '2026-12-14' }));
    expect(back.ok && back.plan.updated[0]).toMatchObject({ level: 2, mastered: false, nextDue: '2026-12-12' });
    // 学習状況の列が無ければ updateProgress でも変えない
    const none = planGenericImport('表,裏\napple,りんご\n', { words: [old], chapters: [ch] }, opts({ updateProgress: true }));
    expect(none.ok && none.plan.unchanged).toBe(1);
  });

  it('更新: CSVにある列の空のセルは初期値(メモ・章・要修正を外す)', () => {
    const cur = { ...old, memo: 'm', needsFix: true };
    const r = planGenericImport('表,裏,章,メモ,要修正\napple,りんご,,,\n', { words: [cur], chapters: [ch] }, opts({ updateExisting: true }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const w = r.plan.updated[0];
    expect(w.chapterId).toBeNull();
    expect('memo' in w).toBe(false);
    expect('needsFix' in w).toBe(false);
    expect(w.level).toBe(4);
  });
});

describe('buildStandardCsv', () => {
  const chapters: Chapter[] = [
    { id: 'c2', deckId: 'd1', name: '2章', order: 1 },
    { id: 'c1', deckId: 'd1', name: '1章, "体"', order: 0 },
  ];
  const words: Word[] = [
    { ...old, id: 'w0', word: 'none', meaning: 'x', chapterId: null, level: null, nextDue: null, lastReviewed: null },
    { ...old, id: 'w2', word: 'b', meaning: 'B', chapterId: 'c2', level: null, mastered: true, nextDue: null, lastReviewed: '2026-12-01' },
    { ...old, id: 'w1', word: 'a', meaning: 'A\n改行', chapterId: 'c1', reading: 'ア', focus: 'f', memo: 'メモ', needsFix: true },
  ];

  it('章の順に並べ、標準の列で書き出す。引用符・カンマ・改行は囲む', () => {
    const csv = buildStandardCsv(words, chapters);
    expect(csv.endsWith('\r\n')).toBe(true);
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual([...STANDARD_COLUMNS]);
    expect(rows.slice(1)).toEqual([
      ['a', 'A\n改行', 'ア', 'f', '1章, "体"', 'メモ', '4', '', '2026-12-14', '2026-12-10', '○'],
      ['b', 'B', '', '', '2章', '', '', '○', '', '2026-12-01', ''],
      ['none', 'x', '', '', '', '', '', '', '', '', ''],
    ]);
  });

  it('書き出したCSVを空の単語帳に取り込むと、内容と学習状況が同じになる(往復)', () => {
    const r = planGenericImport(buildStandardCsv(words, chapters), empty, opts({ today: '2026-12-14' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.warnings).toEqual([]);
    const pick = (w: Word) => [w.word, w.meaning, w.reading, w.focus, w.memo, w.level, w.mastered, w.nextDue, w.lastReviewed, !!w.needsFix];
    const byWord = new Map(r.plan.added.map((w) => [w.word, w]));
    for (const w of words) expect(pick(byWord.get(w.word)!)).toEqual(pick(w));
    expect(r.plan.newChapters.map((c) => c.name)).toEqual(['1章, "体"', '2章']);
  });

  it('書き出したCSVを同じ単語帳に戻しても(更新オン)変更なし', () => {
    const r = planGenericImport(buildStandardCsv(words, chapters), { words, chapters }, opts({ updateExisting: true, updateProgress: true }));
    expect(r.ok && [r.plan.added.length, r.plan.updated.length, r.plan.unchanged]).toEqual([0, 0, 3]);
  });

  it('学習状況を含めないときは、表〜メモの6列だけ(要修正も出さない)', () => {
    const rows = parseCsv(buildStandardCsv(words, chapters, { progress: false }));
    expect(rows[0]).toEqual(['表', '裏', '読み', 'フォーカス', '章', 'メモ']);
    expect(rows[0]).toEqual([...SHARE_COLUMNS]);
    expect(rows.slice(1)).toEqual([
      ['a', 'A\n改行', 'ア', 'f', '1章, "体"', 'メモ'],
      ['b', 'B', '', '', '2章', ''],
      ['none', 'x', '', '', '', ''],
    ]);
  });

  it('学習状況なしのCSVを空の単語帳に取り込むと、内容は同じで全部が未学習になる', () => {
    const r = planGenericImport(buildStandardCsv(words, chapters, { progress: false }), empty, opts({ today: '2026-12-14' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.warnings).toEqual([]);
    const byWord = new Map(r.plan.added.map((w) => [w.word, w]));
    for (const w of words) {
      const a = byWord.get(w.word)!;
      expect([a.meaning, a.reading, a.focus, a.memo]).toEqual([w.meaning, w.reading, w.focus, w.memo]);
      expect([a.level, a.mastered, a.nextDue, a.lastReviewed, !!a.needsFix]).toEqual([null, false, null, null, false]);
    }
  });

  it('学習状況なしのCSVを同じ単語帳に戻しても(更新・学習状況の上書きオン)学習状況は変わらない', () => {
    const r = planGenericImport(buildStandardCsv(words, chapters, { progress: false }), { words, chapters }, opts({ updateExisting: true, updateProgress: true }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([r.plan.added.length, r.plan.updated.length, r.plan.unchanged]).toEqual([0, 0, 3]);
    for (const u of r.plan.updated) {
      const before = words.find((w) => w.id === u.id)!;
      expect([u.level, u.mastered, u.nextDue, u.lastReviewed]).toEqual([before.level, before.mastered, before.nextDue, before.lastReviewed]);
    }
  });

  it('ファイル名', () => {
    expect(exportFileName('日本語→フランス語', '2026-12-14')).toBe('oboe-deck-20261214.csv');
    expect(exportFileName('French 1 (仏)', '2026-12-14')).toBe('oboe-French_1-20261214.csv');
    expect(exportFileName('a/b: c', '2026-01-02')).toBe('oboe-a_b_c-20260102.csv');
    expect(exportFileName('  ', '2026-01-02')).toBe('oboe-deck-20260102.csv');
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
