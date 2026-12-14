// 「前回のバックアップから○日」の判定。DOMに依存しない。
import { addDays, compareYmd, diffDays, isoToLocalYmd, type YMD } from './date';

/** 前回の書き出しからこの日数がたち、その後に学習していたらホームで案内する。 */
export const BACKUP_REMIND_DAYS = 7;
/** ホームの案内で「あとで」を押したとき、案内を出さない日数。 */
export const BACKUP_SNOOZE_DAYS = 3;

/** meta ストアの 'lastBackup' に保存する、最後に書き出した記録。 */
export type LastBackup = { exportedAt: string; words: number; reviewLogs: number };

export type BackupNudge = {
  /** ホームに案内を出すか */
  show: boolean;
  /** 前回の書き出しから何日たったか(端末のローカル日付で数える)。書き出したことが無ければ null */
  days: number | null;
};

/**
 * @param lastBackupAt 最後に書き出した日時(ISO)。無ければ null
 * @param latestReviewAt 最後に採点した日時(ISO)。採点が1件も無ければ null
 * @param snoozedUntil 「あとで」を押して案内を止めている最終日の翌日(この日から再び出す)。無ければ null
 */
export function backupNudge(args: {
  lastBackupAt: string | null;
  latestReviewAt: string | null;
  today: YMD;
  snoozedUntil: YMD | null;
  remindDays?: number;
}): BackupNudge {
  const { lastBackupAt, latestReviewAt, today, snoozedUntil } = args;
  const remindDays = args.remindDays ?? BACKUP_REMIND_DAYS;
  const days = lastBackupAt ? Math.max(0, diffDays(isoToLocalYmd(lastBackupAt), today)) : null;
  // 書き出した後に学習していなければ、バックアップに入っていない記録は無い
  // (ISO 日時は同じ形式の文字列なので、文字列の比較で前後が分かる)
  const changed = latestReviewAt != null && (lastBackupAt == null || latestReviewAt > lastBackupAt);
  const old = days == null || days >= remindDays;
  const snoozed = snoozedUntil != null && compareYmd(today, snoozedUntil) < 0;
  return { show: changed && old && !snoozed, days };
}

/** 「あとで」を押した日から、次に案内を出す日。 */
export function snoozeUntil(today: YMD, snoozeDays = BACKUP_SNOOZE_DAYS): YMD {
  return addDays(today, snoozeDays);
}
