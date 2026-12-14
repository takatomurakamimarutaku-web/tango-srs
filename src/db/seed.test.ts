import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyAnswer } from '../core/srs';
import { DEFAULT_LEVELS } from '../core/types';
import { openDb, SCHEMA_VERSION } from './idb';
import { countReviewedOn, getChapters, getSettings, getWords, saveReview, saveSettings } from './repo';
import { importSeedIfNeeded, prepareSeed, type SeedFile } from './seed';

const seedText = readFileSync(new URL('../../data/vocab_seed.json', import.meta.url), 'utf8');
const loadSeed = async () => JSON.parse(seedText) as SeedFile;
const NOW = '2026-12-14T09:00:00.000Z';

async function freshDb() {
  return openDb('test', new IDBFactory());
}

describe('初期データ', () => {
  it('public/vocab_seed.json は data/vocab_seed.json と同じ内容', () => {
    const pub = readFileSync(new URL('../../public/vocab_seed.json', import.meta.url), 'utf8');
    expect(pub).toBe(seedText);
  });

  it('prepareSeed: 96語・9章、習得済み16語、要修正3語', () => {
    const { words, chapters } = prepareSeed(JSON.parse(seedText), NOW);
    expect(words).toHaveLength(96);
    expect(chapters).toHaveLength(9);
    expect(words.filter((w) => w.mastered)).toHaveLength(16);
    expect(words.filter((w) => w.needsFix)).toHaveLength(3);
    for (const w of words) {
      expect(w.updatedAt).toBe(NOW);
      if (w.mastered) {
        expect(w.level).toBeNull();
        expect(w.nextDue).toBeNull();
      } else {
        expect(DEFAULT_LEVELS).toContain(w.level);
        expect(w.nextDue).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('prepareSeed: 形式が不正ならエラー', () => {
    expect(() => prepareSeed({} as SeedFile, NOW)).toThrow();
  });
});

describe('importSeedIfNeeded', () => {
  it('初回は取り込み、2回目以降は取り込まない(学習結果を上書きしない)', async () => {
    const db = await freshDb();
    expect(db.version).toBe(SCHEMA_VERSION);

    expect(await importSeedIfNeeded(db, loadSeed, NOW)).toBe(96);
    expect(await getWords(db, 'default')).toHaveLength(96);
    expect(await getChapters(db, 'default')).toHaveLength(9);

    // 1語を学習して更新する
    const target = (await getWords(db, 'default')).find((w) => !w.mastered)!;
    const { word, log } = applyAnswer(target, true, true, '2026-12-14', NOW, {
      levels: DEFAULT_LEVELS,
      onWrong: 'reset',
    });
    await saveReview(db, word, log);

    let loaded = 0;
    const r = await importSeedIfNeeded(db, async () => {
      loaded++;
      return loadSeed();
    });
    expect(r).toBeNull();
    expect(loaded).toBe(0);
    const after = (await getWords(db, 'default')).find((w) => w.id === target.id)!;
    expect(after.lastReviewed).toBe('2026-12-14');
    expect(after.level).toBe(word.level);
  });

  it('全単語を消した後でも再取り込みしない', async () => {
    const db = await freshDb();
    await importSeedIfNeeded(db, loadSeed, NOW);
    const tx = db.transaction('words', 'readwrite');
    tx.objectStore('words').clear();
    await new Promise((r) => (tx.oncomplete = r));
    expect(await importSeedIfNeeded(db, loadSeed, NOW)).toBeNull();
    expect(await getWords(db, 'default')).toHaveLength(0);
  });

  it('読み込みに失敗したら何も書き込まず、次回に再試行できる', async () => {
    const db = await freshDb();
    await expect(importSeedIfNeeded(db, async () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    expect(await getWords(db, 'default')).toHaveLength(0);
    expect(await importSeedIfNeeded(db, loadSeed, NOW)).toBe(96);
  });
});

describe('repo', () => {
  it('設定の既定値と保存', async () => {
    const db = await freshDb();
    expect(await getSettings(db)).toEqual({ levels: [2, 4, 7, 10, 15], onWrong: 'reset', dailyLimit: 30, newPerDay: null, uiLang: 'ja', theme: 'system', autoSpeak: false, reminderTime: '20:00', badge: false, furigana: 'answer', answerMode: 'self', typedMask: true, studyDirection: 'jaFr', sessionLength: 'all', textSize: 'normal' });
    await saveSettings(db, { levels: [2, 4, 7, 10, 15], onWrong: 'down', dailyLimit: 20, newPerDay: 5, uiLang: 'fr', theme: 'dark', autoSpeak: true, reminderTime: '07:30', badge: true, furigana: 'off', answerMode: 'typed', typedMask: false, studyDirection: 'frJa', sessionLength: 'w10', textSize: 'large' });
    const s = await getSettings(db);
    expect(s.textSize).toBe('large');
    expect(s.dailyLimit).toBe(20);
    expect(s.theme).toBe('dark');
    expect(s.autoSpeak).toBe(true);
    expect(s.reminderTime).toBe('07:30');
    expect(s.badge).toBe(true);
    expect(s.furigana).toBe('off');
    expect(s.answerMode).toBe('typed');
    expect(s.studyDirection).toBe('frJa');
  });

  it('countReviewedOn は同じ単語を1回と数える', async () => {
    const db = await freshDb();
    await importSeedIfNeeded(db, loadSeed, NOW);
    const [a, b] = (await getWords(db, 'default')).filter((w) => !w.mastered);
    const opts = { levels: DEFAULT_LEVELS, onWrong: 'reset' as const };
    const now = new Date(2026, 11, 14, 10, 0).toISOString();
    for (const w of [a, a, b]) {
      const r = applyAnswer(w, true, true, '2026-12-14', now, opts);
      await saveReview(db, r.word, r.log);
    }
    expect(await countReviewedOn(db, '2026-12-14', 'default')).toBe(2);
    expect(await countReviewedOn(db, '2026-12-13', 'default')).toBe(0);
  });
});
