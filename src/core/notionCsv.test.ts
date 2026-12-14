import { describe, expect, it } from 'vitest';
import { chapterNameFromCell, hasChanges, parseNotionDate, planNotionImport, type ImportOptions } from './notionCsv';
import type { Chapter, Word } from './types';

const NOW = '2026-12-14T09:00:00.000Z';
const opts = (over: Partial<ImportOptions> = {}): ImportOptions => {
  let n = 0;
  return { updateExisting: false, nowIso: NOW, newId: () => `id${++n}`, deckId: 'd1', ...over };
};

// Notion の「Markdown & CSV」書き出し(_all.csv)と同じ列・値の形
const HEADER = 'Vocabulaire,10min,1min,First,ID(1),Last,Lecture,MàJ,Mot Focus,Next,Niveau,Sens,ok,vocab chapter';
const csv = (...rows: string[]) => '﻿' + [HEADER, ...rows].join('\r\n') + '\r\n';
const R = {
  hada: '若々しい肌,3,1,"April 10, 2026 1:52 PM",5,22/07/2026,wakawakashii hada,No,若々しい,"August 5, 2026",16,peau jeune,No,Apparence (https://app.notion.com/p/33ed5c36b70c807eada0e43c72183055)',
  fix: '小声でつぶらく,,,"April 12, 2026 9:05 AM",,20/07/2026,,Yes,,"July 27, 2026",7,chuchoter,No,Bouche (https://app.notion.com/p/39fd5c36b70c80378209e89ae0b03514)',
  mastered: '服のセンスがいい,,,"April 10, 2026 1:52 PM",,10/04/2026,,No,,,x,avoir le sens de la mode,Yes,Apparence (https://app.notion.com/p/33ed5c36b70c807eada0e43c72183055)',
  fresh: '新しい単語,,,,,,atarashii,No,,,,nouveau mot,No,',
};

const chapters: Chapter[] = [{ id: 'c-app', name: 'Apparence', order: 0 }];
const existing: Word = {
  id: 'w1', word: '若々しい肌', focus: '若々しい', reading: 'wakawakashii hada', meaning: 'peau jeune',
  chapterId: 'c-app', level: 7, mastered: false, lastReviewed: '2026-12-10', nextDue: '2026-12-17',
  createdAt: '2026-04-10T04:52:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
};

describe('parseNotionDate', () => {
  it('Notion の書き出しの形式を読める', () => {
    expect(parseNotionDate('22/07/2026')).toEqual({ ymd: '2026-07-22', time: null });
    expect(parseNotionDate('August 6, 2026')).toEqual({ ymd: '2026-08-06', time: null });
    expect(parseNotionDate('April 10, 2026 1:52 PM')).toEqual({ ymd: '2026-04-10', time: { h: 13, min: 52 } });
    expect(parseNotionDate('April 10, 2026 12:05 AM')?.time).toEqual({ h: 0, min: 5 });
    expect(parseNotionDate('2026-07-22')).toEqual({ ymd: '2026-07-22', time: null });
    expect(parseNotionDate('2026/7/2 13:45')).toEqual({ ymd: '2026-07-02', time: { h: 13, min: 45 } });
    expect(parseNotionDate('2026年7月22日')).toEqual({ ymd: '2026-07-22', time: null });
    expect(parseNotionDate('Sep 3, 2026')?.ymd).toBe('2026-09-03');
    expect(parseNotionDate('July 1, 2026 → July 5, 2026')?.ymd).toBe('2026-07-01');
  });
  it('2つ目の数字が13以上なら 月/日/年 と読む', () => {
    expect(parseNotionDate('07/22/2026')?.ymd).toBe('2026-07-22');
  });
  it('読めない日付・存在しない日付は null', () => {
    expect(parseNotionDate('')).toBeNull();
    expect(parseNotionDate('demain')).toBeNull();
    expect(parseNotionDate('31/02/2026')).toBeNull();
    expect(parseNotionDate('Foo 3, 2026')).toBeNull();
  });
});

describe('chapterNameFromCell', () => {
  it('リンクを取り除いて章の名前にする', () => {
    expect(chapterNameFromCell('Apparence (https://app.notion.com/p/33ed)')).toBe('Apparence');
    expect(chapterNameFromCell('Un mix d’émotions (../vocab%20chapter/Un%20mix.md)')).toBe('Un mix d’émotions');
    expect(chapterNameFromCell('A (https://x/a), B (https://x/b)')).toBe('A');
    expect(chapterNameFromCell('Autres')).toBe('Autres');
    expect(chapterNameFromCell('Bouche (lèvres)')).toBe('Bouche (lèvres)');
    expect(chapterNameFromCell('  ')).toBeNull();
  });
});

describe('planNotionImport', () => {
  it('新しい単語を Notion の学習状況つきで追加する', () => {
    const r = planNotionImport(csv(R.hada, R.fix, R.mastered, R.fresh), { words: [], chapters }, opts());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { plan } = r;
    expect(plan.rows).toBe(4);
    expect(plan.added.map((w) => w.word)).toEqual(['若々しい肌', '小声でつぶらく', '服のセンスがいい', '新しい単語']);
    const [hada, fix, mastered, fresh] = plan.added;
    expect(hada).toMatchObject({
      focus: '若々しい', reading: 'wakawakashii hada', meaning: 'peau jeune', chapterId: 'c-app',
      level: null, mastered: false, lastReviewed: null, nextDue: null, updatedAt: NOW,
    });
    // Niveau=16 は 1〜15 の外なので未学習として取り込み、警告を出す
    expect(plan.warnings).toContainEqual({ row: 2, code: 'level', word: '若々しい肌', value: '16' });
    expect(fix).toMatchObject({ level: 7, lastReviewed: '2026-07-20', nextDue: '2026-07-27', needsFix: true, reading: null, focus: null });
    expect(fix.notion).toMatchObject({ 'MàJ': 'Yes', Niveau: '7', Last: '20/07/2026', Next: 'July 27, 2026', ok: 'No' });
    expect(fix.createdAt).toBe(new Date(2026, 3, 12, 9, 5).toISOString());
    expect(mastered).toMatchObject({ mastered: true, level: null, nextDue: null, lastReviewed: '2026-04-10', chapterId: 'c-app' });
    expect(fresh).toMatchObject({ level: null, mastered: false, chapterId: null, createdAt: NOW });
    expect('needsFix' in fresh).toBe(false);
    // 既存に無い章「Bouche」を1つだけ作り、末尾に並べる
    expect(plan.newChapters).toEqual([{ id: fix.chapterId, deckId: 'd1', name: 'Bouche', order: 1 }]);
    expect(plan.added.every((w) => w.deckId === 'd1')).toBe(true);
    expect(hasChanges(plan)).toBe(true);
  });

  it('Next が無ければ Last + レベル日数を次回にする', () => {
    const row = '顔,,,,,01/12/2026,kao,No,,,4,visage,No,';
    const r = planNotionImport(csv(row), { words: [], chapters: [] }, opts());
    expect(r.ok && r.plan.added[0]).toMatchObject({ level: 4, lastReviewed: '2026-12-01', nextDue: '2026-12-05' });
  });

  it('Niveau は 1〜15 のどの値も受け付ける(自動の段階 2・4・7・10・15 以外も)', () => {
    const rows = ['一,,,,,01/12/2026,ichi,No,,,1,un,No,', '五,,,,,01/12/2026,go,No,,,5,cinq,No,', '十四,,,,,01/12/2026,,No,,,14,quatorze,No,', '零,,,,,01/12/2026,,No,,,0,zéro,No,'];
    const r = planNotionImport(csv(...rows), { words: [], chapters: [] }, opts());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.added.map((w) => [w.level, w.nextDue])).toEqual([[1, '2026-12-02'], [5, '2026-12-06'], [14, '2026-12-15'], [null, null]]);
    expect(r.plan.warnings).toEqual([{ row: 5, code: 'level', word: '零', value: '0' }]);
  });

  it('既存の単語と同じ見出し語は、既定では変更しない', () => {
    const r = planNotionImport(csv(R.hada.replace('peau jeune', 'peau fraîche')), { words: [existing], chapters }, opts());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.added).toEqual([]);
    expect(r.plan.updated).toEqual([]);
    expect(r.plan.unchanged).toBe(1);
    expect(r.plan.newChapters).toEqual([]);
    expect(hasChanges(r.plan)).toBe(false);
  });

  it('updateExisting なら内容だけ更新し、学習状況は変えない', () => {
    const row = R.hada.replace('peau jeune', 'peau fraîche').replace(',No,若々しい', ',Yes,若々しい');
    const r = planNotionImport(csv(row), { words: [{ ...existing, word: ' 若々しい肌 ' }], chapters }, opts({ updateExisting: true }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.updated).toHaveLength(1);
    expect(r.plan.updated[0]).toMatchObject({
      id: 'w1', meaning: 'peau fraîche', needsFix: true, level: 7, nextDue: '2026-12-17', lastReviewed: '2026-12-10', updatedAt: NOW,
    });
  });

  it('updateExisting でも、内容が同じなら更新しない。アプリで付けた要修正は消さない', () => {
    const r = planNotionImport(csv(R.hada), { words: [{ ...existing, needsFix: true }], chapters }, opts({ updateExisting: true }));
    expect(r.ok && r.plan.updated).toEqual([]);
    expect(r.ok && r.plan.unchanged).toBe(1);
  });

  it('updateExisting で章が新しければ章を作って付け替える', () => {
    const row = R.hada.replace('Apparence (https', 'Visage (https');
    const r = planNotionImport(csv(row), { words: [existing], chapters }, opts({ updateExisting: true }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.newChapters.map((c) => c.name)).toEqual(['Visage']);
    expect(r.plan.updated[0].chapterId).toBe(r.plan.newChapters[0].id);
  });

  it('見出し語・意味が空の行、CSV 内の重複、読めない日付は警告する', () => {
    const r = planNotionImport(
      csv(',,,,,,,No,,,,sens,No,', '空の意味,,,,,,,No,,,,,No,', R.fresh, R.fresh, '日付,,,,,yesterday,,No,,,2,mot,No,'),
      { words: [], chapters: [] },
      opts(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.added.map((w) => w.word)).toEqual(['新しい単語', '日付']);
    expect(r.plan.warnings).toEqual([
      { row: 2, code: 'noWord' },
      { row: 3, code: 'noMeaning', word: '空の意味' },
      { row: 5, code: 'duplicate', word: '新しい単語' },
      { row: 6, code: 'date', word: '日付', column: 'Last', value: 'yesterday' },
    ]);
    // Last が読めず Next も無いので、レベル2のまま次回は未定(当日の出題対象)
    expect(r.plan.added[1]).toMatchObject({ level: 2, lastReviewed: null, nextDue: null });
  });

  it('列名は大文字・小文字と空白を無視し、最低限 Vocabulaire と Sens があればよい', () => {
    const r = planNotionImport(' vocabulaire , SENS \n顔,visage\n', { words: [], chapters: [] }, opts());
    expect(r.ok && r.plan.added[0]).toMatchObject({ word: '顔', meaning: 'visage', level: null, chapterId: null });
    expect(r.ok && 'notion' in r.plan.added[0]).toBe(false);
  });

  it('必須の列が無い・空のファイル・データ行が無いときはエラー', () => {
    expect(planNotionImport('Name,Tags\na,b', { words: [], chapters: [] }, opts())).toEqual({
      ok: false, error: { code: 'columns', missing: ['Vocabulaire', 'Sens'] },
    });
    expect(planNotionImport('', { words: [], chapters: [] }, opts())).toEqual({ ok: false, error: { code: 'empty' } });
    expect(planNotionImport(HEADER + '\n', { words: [], chapters: [] }, opts())).toEqual({ ok: false, error: { code: 'noRows' } });
  });
});
