// 設定画面の「データ」: バックアップの書き出し・復元、初期データへのリセット。
import { backupFileName, buildBackup, parseBackup, type BackupError } from '../core/backup';
import { backupNudge, snoozeUntil } from '../core/backupReminder';
import { isYmd } from '../core/date';
import { setLang, t } from '../i18n';
import { readBackupData, resetToSeed, restoreBackup } from '../db/backup';
import { getLastBackup, getLatestReviewAt, saveLastBackup } from '../db/backupMeta';
import { SCHEMA_VERSION } from '../db/idb';
import { getChapters, getSettings, getWords } from '../db/repo';
import { buildStandardCsv, exportFileName } from '../core/genericCsv';
import { shareOrDownload } from '../core/share';
import { fetchSeed, prepareSeed } from '../db/seed';
import type { AppContext } from './app';
import { reportError } from './debug';
import { h } from './dom';
import { reloadActiveDeck } from './decks';
import { isStandalone, persistState, type PersistState } from './storage';
import { applyTheme } from './theme';
import { applyTextSize } from './textSize';
import { APP_VERSION, formatBuildTime } from './version';
import { confirmSheet } from './confirm';

function errorMessage(e: BackupError): string {
  switch (e.code) {
    case 'json':
      return t('backupErrJson');
    case 'format':
      return t('backupErrFormat');
    case 'version':
      return t('backupErrVersion');
    case 'invalid':
      return t('backupErrInvalid', { where: e.where });
    case 'duplicate':
      return t('backupErrDuplicate', { where: e.where });
    case 'deck':
      return t('backupErrDeck', { where: e.where });
  }
}

/** ブラウザにファイルとして保存させる(iPhone Safari では「ダウンロード」→「ファイル」アプリに入る)。 */
export function downloadText(fileName: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: fileName });
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari はクリック直後に URL を破棄すると保存に失敗することがあるので少し待つ
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** バックアップを書き出し、書き出した記録を残す。ファイル名を返す。 */
export async function exportBackupNow(ctx: AppContext): Promise<string> {
  const data = await readBackupData(ctx.db);
  const exportedAt = new Date().toISOString();
  const file = buildBackup(data, { schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt });
  const name = backupFileName(ctx.today());
  downloadText(name, JSON.stringify(file, null, 1));
  // 保存の画面でキャンセルされたかはアプリから分からないため、書き出した時点で記録する
  await saveLastBackup(ctx.db, { exportedAt, words: data.words.length, reviewLogs: data.reviewLogs.length });
  return name;
}

const SNOOZE_KEY = 'oboe.backupSnooze';

function readSnooze(): string | null {
  try {
    const v = localStorage.getItem(SNOOZE_KEY);
    return isYmd(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * ホームに出す「バックアップしましょう」の案内。出さないときは null。
 * @param onDone 書き出した・あとでを押したときに呼ぶ(ホームを作り直す)
 */
export async function backupNudgeCard(ctx: AppContext, onDone: (message: string | null) => void): Promise<HTMLElement | null> {
  const today = ctx.today();
  const [last, latestReviewAt] = await Promise.all([getLastBackup(ctx.db), getLatestReviewAt(ctx.db)]);
  const nudge = backupNudge({ lastBackupAt: last?.exportedAt ?? null, latestReviewAt, today, snoozedUntil: readSnooze() });
  if (!nudge.show) return null;
  let busy = false;
  const doExport = async () => {
    if (busy) return;
    busy = true;
    try {
      onDone(t('backupExported', { file: await exportBackupNow(ctx) }));
    } finally {
      busy = false;
    }
  };
  const later = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, snoozeUntil(today));
    } catch {
      // 保存できなければ次の表示でまた出る
    }
    onDone(null);
  };
  // 1行の帯(ヨコンは出さない。ホームのヨコンは1回だけ)。くわしい説明は設定の「データ」にある
  return h(
    'section',
    { class: 'backup-band', 'data-testid': 'backup-nudge' },
    h('p', { class: 'backup-band__text' }, nudge.days == null ? t('backupNudgeNever') : t('backupNudgeDays', { days: nudge.days })),
    h(
      'div',
      { class: 'backup-band__actions' },
      h('button', { class: 'btn btn--primary', type: 'button', onclick: doExport, 'data-testid': 'backup-nudge-export', 'aria-label': t('backupExport') }, t('backupNudgeExport')),
      h('button', { class: 'link-btn', type: 'button', onclick: later, 'data-testid': 'backup-nudge-later' }, t('backupNudgeLater')),
    ),
  );
}

function lastBackupText(exportedAt: string | null, today: string): string {
  if (!exportedAt) return t('backupLastNever');
  const days = backupNudge({ lastBackupAt: exportedAt, latestReviewAt: null, today, snoozedUntil: null }).days ?? 0;
  const when = formatBuildTime(exportedAt);
  return days === 0 ? t('backupLastToday', { when }) : t('backupLastDays', { when, days });
}

function persistText(state: PersistState): string {
  return state === 'persisted' ? t('storagePersisted') : state === 'notPersisted' ? t('storageNotPersisted') : t('storageUnsupported');
}

/**
 * @param done 復元・リセットが終わったときに呼ぶ(メッセージを出して画面を作り直す)
 * @param show 画面上部にメッセージを出す(エラーは isError=true)
 */
/** @param seedDeckName 初期データの単語帳(「初期データに戻す」の対象)の今の名前 */
export function dataSection(ctx: AppContext, done: (message: string) => void, show: (message: string, isError?: boolean) => void, seedDeckName: string) {
  let busy = false;
  const guard = (fn: () => Promise<void>) => async () => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } finally {
      busy = false;
    }
  };

  // 前回の書き出しと、消されにくい保存の状態(読み込めたら書き換える)
  const lastValue = h('span', { class: 'kv__v', 'data-testid': 'backup-last' }, '…');
  const persistValue = h('span', { class: 'kv__v', 'data-testid': 'storage-persist' }, '…');
  const refreshStatus = async () => {
    const [last, state] = await Promise.all([getLastBackup(ctx.db), persistState()]);
    lastValue.textContent = lastBackupText(last?.exportedAt ?? null, ctx.today());
    persistValue.textContent = persistText(state);
  };
  void refreshStatus().catch((err) => reportError(err, 'backup status'));

  const exportBackup = guard(async () => {
    const name = await exportBackupNow(ctx);
    show(t('backupExported', { file: name }));
    await refreshStatus();
  });

  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'data-testid': 'backup-file' });
  fileInput.addEventListener(
    'change',
    guard(async () => {
      const f = fileInput.files?.[0];
      fileInput.value = ''; // 同じファイルをもう一度選べるようにする
      if (!f) return;
      let text: string;
      try {
        text = await f.text();
      } catch (err) {
        reportError(err, 'backup read');
        show(t('backupErrRead'), true);
        return;
      }
      const r = parseBackup(text);
      if (!r.ok) {
        show(errorMessage(r.error), true);
        return;
      }
      const date = r.exportedAt ? formatBuildTime(r.exportedAt) : t('backupDateUnknown');
      const ok = await confirmSheet({
        message: t('backupConfirmRestore', { date, words: r.data.words.length, chapters: r.data.chapters.length, logs: r.data.reviewLogs.length }),
        ok: t('confirmRestore'),
        danger: true,
      });
      if (!ok) return;
      await restoreBackup(ctx.db, r.data, new Date().toISOString());
      ctx.settings = await getSettings(ctx.db);
      await reloadActiveDeck(ctx);
      setLang(ctx.settings.uiLang);
      applyTheme(ctx.settings.theme);
      applyTextSize(ctx.settings.textSize);
      done(t('backupRestored', { words: r.data.words.length }));
    }),
  );

  // CSV で送る: 学習状況の列を含めるか(既定はオフ=人に渡す用)
  const csvProgress = h('input', { type: 'checkbox', id: 'csv-export-progress', 'data-testid': 'csv-export-progress' });
  // Safari は、タップから時間がたったり await をはさんだりすると共有メニューを開かせないことがあるので、
  // 単語は画面を開いたときに読んでおき、タップしたら待たずに共有を呼ぶ
  const loadCsvData = () => Promise.all([getWords(ctx.db, ctx.deckId), getChapters(ctx.db, ctx.deckId)]);
  let csvData: Awaited<ReturnType<typeof loadCsvData>> | null = null;
  void loadCsvData()
    .then((d) => (csvData = d))
    .catch((err) => reportError(err, 'csv preload'));
  const exportCsv = guard(async () => {
    const [words, chapters] = csvData ?? (await loadCsvData());
    const name = exportFileName(ctx.deck.name, ctx.today());
    const text = `\uFEFF${buildStandardCsv(words, chapters, { progress: csvProgress.checked })}`;
    const file = new File([text], name, { type: 'text/csv' });
    const r = await shareOrDownload(file, navigator, () => downloadText(name, text, 'text/csv'), ctx.deck.name);
    if (r === 'cancelled') return;
    show(t(r === 'shared' ? 'csvShared' : 'csvExported', { file: name, count: words.length }));
  });

  const reset = guard(async () => {
    if (!(await confirmSheet({ message: t('resetConfirm', { name: seedDeckName }), ok: t('confirmReset'), danger: true }))) return;
    let prepared;
    try {
      prepared = prepareSeed(await fetchSeed(import.meta.env.BASE_URL), new Date().toISOString());
    } catch (err) {
      reportError(err, 'reset seed');
      show(t('resetErrSeed'), true);
      return;
    }
    await resetToSeed(ctx.db, prepared, new Date().toISOString());
    await reloadActiveDeck(ctx);
    done(t('resetDone', { words: prepared.words.length }));
  });

  return h(
    'section',
    { class: 'card data-actions' },
    h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, t('backupLast')), lastValue),
    h('div', { class: 'kv' }, h('span', { class: 'kv__k' }, t('storagePersist')), persistValue),
    isStandalone() ? null : h('p', { class: 'field__note', 'data-testid': 'storage-tab-note' }, t('storageTabNote')),
    h('p', { class: 'field__help muted' }, t('backupHelp')),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: exportBackup, 'data-testid': 'backup-export' }, t('backupExport')),
    h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click(), 'data-testid': 'backup-import' }, t('backupImport')),
    h('p', { class: 'field__help muted' }, t('backupImportHelp')),
    fileInput,
    h('label', { class: 'check', for: 'csv-export-progress' }, csvProgress, h('span', null, t('csvExportProgress'))),
    h('p', { class: 'field__help muted' }, t('csvExportProgressHelp')),
    h('button', { class: 'btn', type: 'button', onclick: exportCsv, 'data-testid': 'csv-export' }, t('csvExport')),
    h('p', { class: 'field__help muted' }, t('csvExportHelp')),
    h('button', { class: 'btn', type: 'button', onclick: () => ctx.navigate('#/import'), 'data-testid': 'csv-open' }, t('csvOpen')),
    h('p', { class: 'field__help muted' }, t('csvOpenHelp')),
    h('button', { class: 'btn btn--danger', type: 'button', onclick: reset, 'data-testid': 'reset-seed' }, t('resetSeed')),
    h('p', { class: 'field__help muted' }, t('resetSeedHelp', { name: seedDeckName })),
  );
}
