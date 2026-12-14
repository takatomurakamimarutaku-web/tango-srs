// 初回起動時に vocab_seed.json を IndexedDB に取り込む。2回目以降は取り込まない。
import { isYmd } from '../core/date';
import { DEFAULT_DECK_ID } from '../core/deck';
import type { Chapter, Word } from '../core/types';
import { reqToPromise, txDone } from './idb';

export type SeedFile = {
  schemaVersion: number;
  source?: string;
  levels?: number[];
  chapters: Array<Omit<Chapter, 'deckId'>>;
  words: Array<Omit<Word, 'updatedAt' | 'deckId'> & { updatedAt?: string }>;
};

export const SEED_FLAG_KEY = 'seedImported';

/** 初期データを検証し、アプリの Word 形式に整える。初期データは既定の単語帳に入れる。 */
export function prepareSeed(seed: SeedFile, nowIso: string): { chapters: Chapter[]; words: Word[] } {
  if (!seed || !Array.isArray(seed.words) || !Array.isArray(seed.chapters)) {
    throw new Error('初期データの形式が正しくありません');
  }
  const chapters: Chapter[] = seed.chapters.map((c, i) => ({ id: c.id, deckId: DEFAULT_DECK_ID, name: c.name, order: c.order ?? i }));
  const words: Word[] = seed.words.map((w) => {
    if (!w.id || !w.word || typeof w.meaning !== 'string') {
      throw new Error(`初期データの単語が不正です: ${JSON.stringify(w).slice(0, 80)}`);
    }
    const nextDue = w.mastered ? null : isYmd(w.nextDue) ? w.nextDue : null;
    return {
      ...w,
      deckId: DEFAULT_DECK_ID,
      level: w.mastered ? null : w.level,
      lastReviewed: isYmd(w.lastReviewed) ? w.lastReviewed : null,
      nextDue,
      updatedAt: w.updatedAt ?? nowIso,
      needsFix: w.needsFix ?? (w.notion?.['MàJ'] === 'Yes' ? true : undefined),
    };
  });
  return { chapters, words };
}

export async function isSeedImported(db: IDBDatabase): Promise<boolean> {
  const tx = db.transaction('meta', 'readonly');
  return (await reqToPromise(tx.objectStore('meta').get(SEED_FLAG_KEY))) != null;
}

/**
 * 未取り込みなら初期データを取り込む。取り込み済みの印は単語と同じトランザクションで書くので、
 * 途中で失敗しても「単語だけ入って印が無い」状態にはならない。
 * @returns 取り込んだ単語数(取り込まなかったときは null)
 */
export async function importSeedIfNeeded(
  db: IDBDatabase,
  loadSeed: () => Promise<SeedFile>,
  nowIso: string = new Date().toISOString(),
): Promise<number | null> {
  if (await isSeedImported(db)) return null;
  const { chapters, words } = prepareSeed(await loadSeed(), nowIso);
  const tx = db.transaction(['words', 'chapters', 'meta'], 'readwrite');
  const meta = tx.objectStore('meta');
  // 別タブが同時に取り込んだ場合に備え、同じトランザクション内でもう一度確認する
  const already = await reqToPromise(meta.get(SEED_FLAG_KEY));
  if (already != null) {
    tx.abort();
    return null;
  }
  for (const c of chapters) tx.objectStore('chapters').put(c);
  for (const w of words) tx.objectStore('words').put(w);
  meta.put({ key: SEED_FLAG_KEY, value: { importedAt: nowIso, count: words.length } });
  await txDone(tx);
  return words.length;
}

export async function fetchSeed(baseUrl: string): Promise<SeedFile> {
  const res = await fetch(`${baseUrl}vocab_seed.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`初期データの読み込みに失敗しました (HTTP ${res.status})`);
  return (await res.json()) as SeedFile;
}
