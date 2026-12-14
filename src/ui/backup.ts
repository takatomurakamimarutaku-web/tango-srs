// 設定画面の「データ」: バックアップの書き出し・復元、初期データへのリセット。
import { backupFileName, buildBackup, parseBackup, type BackupError } from '../core/backup';
import { setLang, t } from '../i18n';
import { readBackupData, resetToSeed, restoreBackup } from '../db/backup';
import { SCHEMA_VERSION } from '../db/idb';
import { getSettings } from '../db/repo';
import { fetchSeed, prepareSeed } from '../db/seed';
import type { AppContext } from './app';
import { reportError } from './debug';
import { h } from './dom';
import { applyTheme } from './theme';
import { APP_VERSION, formatBuildTime } from './version';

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

/**
 * @param done 復元・リセットが終わったときに呼ぶ(メッセージを出して画面を作り直す)
 * @param show 画面上部にメッセージを出す(エラーは isError=true)
 */
export function dataSection(ctx: AppContext, done: (message: string) => void, show: (message: string, isError?: boolean) => void) {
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

  const exportBackup = guard(async () => {
    const data = await readBackupData(ctx.db);
    const file = buildBackup(data, { schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString() });
    const name = backupFileName(ctx.today());
    downloadText(name, JSON.stringify(file, null, 1));
    show(t('backupExported', { file: name }));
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
      const ok = window.confirm(
        t('backupConfirmRestore', { date, words: r.data.words.length, chapters: r.data.chapters.length, logs: r.data.reviewLogs.length }),
      );
      if (!ok) return;
      await restoreBackup(ctx.db, r.data, new Date().toISOString());
      ctx.settings = await getSettings(ctx.db);
      setLang(ctx.settings.uiLang);
      applyTheme(ctx.settings.theme);
      done(t('backupRestored', { words: r.data.words.length }));
    }),
  );

  const reset = guard(async () => {
    if (!window.confirm(t('resetConfirm'))) return;
    let prepared;
    try {
      prepared = prepareSeed(await fetchSeed(import.meta.env.BASE_URL), new Date().toISOString());
    } catch (err) {
      reportError(err, 'reset seed');
      show(t('resetErrSeed'), true);
      return;
    }
    await resetToSeed(ctx.db, prepared, new Date().toISOString());
    done(t('resetDone', { words: prepared.words.length }));
  });

  return h(
    'section',
    { class: 'card data-actions' },
    h('p', { class: 'field__help muted' }, t('backupHelp')),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: exportBackup, 'data-testid': 'backup-export' }, t('backupExport')),
    h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click(), 'data-testid': 'backup-import' }, t('backupImport')),
    h('p', { class: 'field__help muted' }, t('backupImportHelp')),
    fileInput,
    h('button', { class: 'btn', type: 'button', onclick: () => ctx.navigate('#/import'), 'data-testid': 'csv-open' }, t('csvOpen')),
    h('p', { class: 'field__help muted' }, t('csvOpenHelp')),
    h('button', { class: 'btn btn--danger', type: 'button', onclick: reset, 'data-testid': 'reset-seed' }, t('resetSeed')),
    h('p', { class: 'field__help muted' }, t('resetSeedHelp')),
  );
}
