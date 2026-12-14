// Notion の CSV から作った取り込み計画を IndexedDB に書く。
import type { ImportPlan } from '../core/notionCsv';
import { txDone } from './idb';

/**
 * 新しい章・追加する単語・更新する単語を1つのトランザクションで書く。
 * 途中で失敗したら何も変わらない。既存の単語・学習履歴は消さない。
 */
export async function applyNotionImport(db: IDBDatabase, plan: ImportPlan, nowIso: string, source: string): Promise<void> {
  const tx = db.transaction(['words', 'chapters', 'meta'], 'readwrite');
  const chapters = tx.objectStore('chapters');
  const words = tx.objectStore('words');
  for (const c of plan.newChapters) chapters.put(c);
  for (const w of plan.added) words.put(w);
  for (const w of plan.updated) words.put(w);
  tx.objectStore('meta').put({
    key: 'lastCsvImport',
    value: { importedAt: nowIso, source, added: plan.added.length, updated: plan.updated.length, chapters: plan.newChapters.length },
  });
  await txDone(tx);
}
