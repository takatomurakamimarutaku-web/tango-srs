import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildBackup, parseBackup } from '../core/backup';
import { applyAnswer } from '../core/srs';
import { DEFAULT_LEVELS, DEFAULT_SETTINGS } from '../core/types';
import { readBackupData, resetToSeed, restoreBackup } from './backup';
import { openDb } from './idb';
import { countReviewedOn, getChapters, getSettings, getWords, putWord, saveReview, saveSettings } from './repo';
import { importSeedIfNeeded, isSeedImported, prepareSeed, type SeedFile } from './seed';

const seed = JSON.parse(readFileSync(new URL('../../data/vocab_seed.json', import.meta.url), 'utf8')) as SeedFile;
const NOW = '2026-12-14T09:00:00.000Z';
let n = 0;
const fresh = () => openDb(`backup-${n++}`, new IDBFactory());

async function studiedDb() {
  const db = await fresh();
  await importSeedIfNeeded(db, async () => seed, NOW);
  const target = (await getWords(db, 'default')).find((w) => !w.mastered)!;
  const { word, log } = applyAnswer(target, true, true, '2026-12-14', NOW, { levels: DEFAULT_LEVELS, onWrong: 'reset' });
  await saveReview(db, word, log);
  await saveSettings(db, { ...DEFAULT_SETTINGS, dailyLimit: 12 });
  return { db, studied: word };
}

describe('バックアップと復元', () => {
  it('書き出し → 別の端末(空のDB)に復元すると、同じ内容になる', async () => {
    const { db, studied } = await studiedDb();
    const file = JSON.stringify(buildBackup(await readBackupData(db), { schemaVersion: 1, appVersion: 't', exportedAt: NOW }));

    const other = await fresh();
    const parsed = parseBackup(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await restoreBackup(other, parsed.data, NOW);

    expect(await getWords(other, 'default')).toHaveLength(96);
    expect(await getChapters(other, 'default')).toHaveLength(9);
    expect((await getWords(other, 'default')).find((w) => w.id === studied.id)).toEqual(studied);
    expect(await getSettings(other)).toEqual({ ...DEFAULT_SETTINGS, dailyLimit: 12 });
    expect(await countReviewedOn(other, '2026-12-14', 'default')).toBe(1);
    // 次の起動で初期データを重ねて取り込まない
    expect(await isSeedImported(other)).toBe(true);
    expect(await importSeedIfNeeded(other, async () => seed, NOW)).toBeNull();
  });

  it('復元は全置き換え: バックアップに無い単語は消える', async () => {
    const { db } = await studiedDb();
    const backup = await readBackupData(db);
    await putWord(db, { ...backup.words[0], id: 'extra' });
    await restoreBackup(db, backup, NOW);
    expect((await getWords(db, 'default')).some((w) => w.id === 'extra')).toBe(false);
    expect(await getWords(db, 'default')).toHaveLength(96);
  });
});

describe('初期データへのリセット', () => {
  it('単語・章・学習履歴を初期データに戻し、設定は残す', async () => {
    const { db, studied } = await studiedDb();
    await putWord(db, { ...studied, id: 'extra' });
    await resetToSeed(db, prepareSeed(seed, NOW), NOW);
    const words = await getWords(db, 'default');
    expect(words).toHaveLength(96);
    expect(words.some((w) => w.id === 'extra')).toBe(false);
    const original = prepareSeed(seed, NOW).words.find((w) => w.id === studied.id);
    expect(words.find((w) => w.id === studied.id)).toEqual(original);
    expect(await countReviewedOn(db, '2026-12-14', 'default')).toBe(0);
    expect((await getSettings(db)).dailyLimit).toBe(12);
    expect(await isSeedImported(db)).toBe(true);
  });
});
