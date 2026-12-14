import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, backupFileName, buildBackup, parseBackup, type BackupData } from './backup';
import { DEFAULT_SETTINGS, type Word } from './types';

const word: Word = {
  id: 'w1', word: '顔', focus: null, reading: 'kao', meaning: 'visage', chapterId: 'c1',
  level: 4, mastered: false, lastReviewed: '2026-12-10', nextDue: '2026-12-14',
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z', needsFix: true, memo: 'm',
};
const data: BackupData = {
  words: [word, { ...word, id: 'w2', level: null, mastered: true, nextDue: null, needsFix: undefined, memo: undefined }],
  chapters: [{ id: 'c1', name: 'Apparence', order: 0 }],
  reviewLogs: [{ id: 'l1', wordId: 'w1', reviewedAt: '2026-12-10T08:00:00.000Z', readingOk: true, meaningOk: false, levelBefore: 7, levelAfter: 2, masteredAfter: false },
    { id: 'l2', wordId: 'w1', reviewedAt: '2026-12-11T08:00:00.000Z', readingOk: null, meaningOk: true, levelBefore: 2, levelAfter: 4, masteredAfter: false, direction: 'frJa' }],
  settings: { ...DEFAULT_SETTINGS, dailyLimit: 40, uiLang: 'fr', studyDirection: 'mixed' },
};
const info = { schemaVersion: 1, appVersion: '0.6.0', exportedAt: '2026-12-14T09:00:00.000Z' };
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
    expect(f.version).toBe(1);
    expect(f.appVersion).toBe('0.6.0');
  });
  it('JSONでない・形式が違う・新しすぎる版は受け付けない', () => {
    expect(parseBackup('{oops')).toEqual({ ok: false, error: { code: 'json' } });
    expect(parseBackup(text({ words: [] }))).toEqual({ ok: false, error: { code: 'format' } });
    expect(parseBackup(text([]))).toEqual({ ok: false, error: { code: 'format' } });
    expect(parseBackup(text({ ...file(), version: 2 }))).toEqual({ ok: false, error: { code: 'version', version: 2 } });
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
  });
  it('学習履歴の mode(習得済みの見直し)を往復で保ち、不正な値は受け付けない', () => {
    const f = file();
    const logs = [{ ...data.reviewLogs[0], mode: 'mastered' }];
    const r = parseBackup(text({ ...f, reviewLogs: logs }));
    expect(r.ok && r.data.reviewLogs[0].mode).toBe('mastered');
    expect(parseBackup(text({ ...f, reviewLogs: [{ ...data.reviewLogs[0], mode: 'x' }] }))).toEqual({ ok: false, error: { code: 'invalid', where: 'reviewLogs[0]' } });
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
  it('ファイル名に日付が入る', () => {
    expect(backupFileName('2026-12-14')).toBe('oboe-backup-2026-12-14.json');
  });
});
