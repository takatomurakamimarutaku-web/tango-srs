// ファイルを共有メニュー(Web Share API)で送る。使えなければダウンロードで保存する。
// navigator とダウンロードの処理は引数で受け取るので、DOM なしでテストできる。

/** 共有に使う navigator の一部(テストでは偽物を渡す) */
export type ShareNavigator = {
  share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
  canShare?: (data: { files?: File[] }) => boolean;
};

/**
 * shared: 共有メニューで送った(「ファイルに保存」も含む)
 * cancelled: 共有メニューを閉じた(何もしない)
 * downloaded: 共有が使えない・失敗したので、ダウンロードで保存した
 */
export type ShareResult = 'shared' | 'cancelled' | 'downloaded';

/** ファイルの共有に対応しているか。canShare が無い・ファイルを受け付けないなら false。 */
export function canShareFile(nav: ShareNavigator | undefined, file: File): boolean {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * file を共有メニューで送る。対応していなければ download() で保存する。
 * 利用者が閉じた(AbortError)ときは保存しない。それ以外の失敗(NotAllowedError など)は
 * download() に切り替える。
 */
export async function shareOrDownload(
  file: File,
  nav: ShareNavigator | undefined,
  download: () => void,
  title?: string,
): Promise<ShareResult> {
  if (!canShareFile(nav, file)) {
    download();
    return 'downloaded';
  }
  try {
    await nav!.share!(title ? { files: [file], title } : { files: [file] });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    download();
    return 'downloaded';
  }
}
