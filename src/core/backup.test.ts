import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, backupFileName, buildBackup, parseBackup, type BackupData } from './backup';
import { DEFAULT_DECK_ID, defaultDeck } from './deck';
import { DEFAULT_SETTINGS, type Deck, type Word } from './types';

const word: Word = {
  id: 'w1', deckId: 'd1', word: '顔', focus: null, reading: 'kao', meaning: 'visage', chapterId: 'c1',
  level: 4, mastered: false, lastReviewed: '2026-12-10', nextDue: '2026-12-14',
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z', needsFix: true, memo: 'm',
};
const deck: Deck = { id: 'd1', name: '日本語 → フランス語', front: 'ja', back: 'fr', order: 0, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
const data: BackupData = {
  decks: [deck, { ...deck, id: 'd2', name: 'English', front: 'en', back: 'ja', order: 1, seed: true }],
  words: [word, { ...word, id: 'w2', level: null, mastered: true, nextDue: null, needsFix: undefined, memo: undefined }],
  chapters: [{ id: 'c1', deckId: 'd1', name: 'Apparence', order: 0 }],
  reviewLogs: [{ id: 'l1', wordId: 'w1', deckId: 'd1', reviewedAt: '2026-12-10T08:00:00.000Z', readingOk: true, meaningOk: false, levelBefore: 7, levelAfter: 2, masteredAfter: false },
    { id: 'l2', wordId: 'w1', deckId: 'd1', reviewedAt: '2026-12-11T08:00:00.000Z', readingOk: null, meaningOk: true, levelBefore: 2, levelAfter: 4, masteredAfter: false, direction: 'frJa' }],
  settings: { ...DEFAULT_SETTINGS, dailyLimit: 40, uiLang: 'fr', studyDirection: 'mixed' },
};
const info = { schemaVersion: 2, appVersion: '0.6.0', exportedAt: '2026-12-14T09:00:00.000Z' };
const text = (o: unknown) => JSON.stringify(o);
const file = () => JSON.parse(text(buildBackup(data, info))) as Record<string, unknown>;

describe('buildBackup / parseBackup', () => {
  it('書き出した内容をそのまま読み戻せる(往復)', () => {
    const r = parseBackup(JSON.stringify(buildBackup(data, info)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toEqual(JSON.parse(text(data)));
    expect(r.exportedAt).toBe(info.exportedAt);
  });
  it('形式の名前と版を持つ', () => {
    const f = file();
    expect(f.format).toBe(BACKUP_FORMAT);
    expect(f.version).toBe(2);
    expect(f.appVersion).toBe('0.6.0');
  });
  it('JSONでない・形式が違う・新しすぎる版は受け付けない', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, error: { code: 'json' } });
    expect(parseBackup(text({ words: [] }))).toEqual({ ok: false, error: { code: 'format' } });
    expect(parseBackup(text([]))).toEqual({ ok: false, error: { code: 'format' } });
    expect(parseBackup(text({ ...file(), version: 3 }))).toEqual({ ok: false, error: { code: 'version', version: 3 } });
  });
  it('不正な単語・章・履歴があれば、場所を示して全体を受け付けない', () => {
    const f = file();
    const badWord = { ...f, words: [word, { ...word, id: 'w3', nextDue: '2026/12/14' }] };
    expect(parseBackup(text(badWord))).toEqual({ ok: false, error: { code: 'invalid', where: 'words[1]' } });
    expect(parseBackup(text({ ...f, words: [{ ...word, word: '' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'words[0]' } });
    expect(parseBackup(text({ ...f, chapters: [{ id: 'c1' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'chapters[0]' } });
    expect(parseBackup(text({ ...f, reviewLogs: [{ ...data.reviewLogs[0], reviewedAt: 'x' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'reviewLogs[0]' } });
    expect(parseBackup(text({ ...f, reviewLogs: [{ ...data.reviewLogs[0], direction: 'fr' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'reviewLogs[0]' } });
    expect(parseBackup(text({ ...f, words: 'x' }))).toEqual({ ok: false, error: { code: 'invalid', where: 'words' } });
    expect(parseBackup(text({ ...f, decks: [{ ...deck, name: '' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'decks[0]' } });
    expect(parseBackup(text({ ...f, decks: [] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'decks' } });
    // 版2では deckId が必須
    const { deckId: _omit, ...noDeck } = word;
    expect(parseBackup(text({ ...f, words: [noDeck] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'words[0]' } });
  });
  it('ファイルに無い単語帳を指す単語・章・履歴があれば受け付けない', () => {
    const f = file();
    expect(parseBackup(text({ ...f, words: [{ ...word, deckId: 'zz' }] }))).toEqual({ ok: false, error: { code: 'deck', where: 'words[0]' } });
    expect(parseBackup(text({ ...f, chapters: [{ id: 'c1', deckId: 'zz', name: 'x' }] }))).toEqual({ ok: false, error: { code: 'deck', where: 'chapters[0]' } });
  });
  it('学習履歴の mode(習得済みの見直し)を往復で保ち、不正な値は受け付けない', () => {
    const f = file();
    const logs = [{ ...data.reviewLogs[0], mode: 'mastered' }];
    const r = parseBackup(text({ ...f, reviewLogs: logs }));
    expect(r.ok && r.data.reviewLogs[0].mode).toBe('mastered');
    const w = parseBackup(text({ ...f, reviewLogs: [{ ...data.reviewLogs[0], mode: 'weak' }] }));
    expect(w.ok && w.data.reviewLogs[0].mode).toBe('weak');
    const a = parseBackup(text({ ...f, reviewLogs: [{ ...data.reviewLogs[0], mode: 'again' }] }));
    expect(a.ok && a.data.reviewLogs[0].mode).toBe('again');
    expect(parseBackup(text({ ...f, reviewLogs: [{ ...data.reviewLogs[0], mode: 'x' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'reviewLogs[0]' } });
  });
  it('単語帳の目標日(任意項目)を往復で保ち、日付でない値は受け付けない', () => {
    const withTarget = { ...data, decks: [{ ...deck, targetDate: '2027-02-12' }, data.decks[1]] };
    const r = parseBackup(text(buildBackup(withTarget, info)));
    expect(r.ok && r.data.decks[0].targetDate).toBe('2027-02-12');
    const f = file();
    expect(parseBackup(text({ ...f, decks: [{ ...deck, targetDate: '2027/02/12' }, data.decks[1]] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'decks[0]' } });
  });
  it('同じ id が重複していれば受け付けない', () => {
    expect(parseBackup(text({ ...file(), words: [word, word] }))).toEqual({ ok: false, error: { code: 'duplicate', where: 'words[1]' } });
  });
  it('reviewLogs が無くても読める。設定の不正な項目は既定値になる', () => {
    const f = file();
    delete f.reviewLogs;
    const r = parseBackup(text({ ...f, settings: { dailyLimit: 999, onWrong: 'down' } }));
    expect(r.ok && r.data.reviewLogs).toEqual([]);
    expect(r.ok && r.data.settings).toEqual({ ...DEFAULT_SETTINGS, onWrong: 'down' });
  });
  it('版1(単語帳1冊)のファイルは、すべて既定の単語帳に入れて読む', () => {
    const strip = <T extends { deckId: string }>(x: T) => {
      const { deckId: _d, ...rest } = x;
      return rest;
    };
    const v1 = {
      format: BACKUP_FORMAT, version: 1, schemaVersion: 1, appVersion: '0.6.0', exportedAt: info.exportedAt,
      settings: data.settings,
      chapters: data.chapters.map(strip),
      words: data.words.map(strip),
      reviewLogs: data.reviewLogs.map(strip),
    };
    const r = parseBackup(text(v1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.decks).toEqual([defaultDeck(info.exportedAt)]);
    expect(r.data.words.map((w) => w.deckId)).toEqual([DEFAULT_DECK_ID, DEFAULT_DECK_ID]);
    expect(r.data.words[0]).toEqual({ ...word, deckId: DEFAULT_DECK_ID });
    expect(r.data.chapters).toEqual([{ id: 'c1', deckId: DEFAULT_DECK_ID, name: 'Apparence', order: 0 }]);
    expect(r.data.reviewLogs[0].deckId).toBe(DEFAULT_DECK_ID);
    expect(r.data.settings).toEqual(data.settings);
  });
  it('ファイル名に日付が入る', () => {
    expect(backupFileName('2026-12-14')).toBe('oboe-backup-2026-12-14.json');
  });
});
