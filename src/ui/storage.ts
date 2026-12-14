// ブラウザに「このサイトのデータを消さないで」と頼む(Storage API の persist)。
// iPhone Safari 17 以降で使える。許可されると、空き容量が少ないときでもデータが自動で消されにくくなる。
import { reportError } from './debug';

export type PersistState = 'persisted' | 'notPersisted' | 'unsupported';

function storageManager(): StorageManager | null {
  return typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function' ? navigator.storage : null;
}

/** 起動時に呼ぶ。すでに許可済みなら何もしない。失敗しても学習は続けられるので、エラーは記録だけ。 */
export async function requestPersistentStorage(): Promise<PersistState> {
  const sm = storageManager();
  if (!sm) return 'unsupported';
  try {
    if (await sm.persisted()) return 'persisted';
    return (await sm.persist()) ? 'persisted' : 'notPersisted';
  } catch (err) {
    reportError(err, 'storage.persist');
    return 'notPersisted';
  }
}

export async function persistState(): Promise<PersistState> {
  const sm = storageManager();
  if (!sm) return 'unsupported';
  try {
    return (await sm.persisted()) ? 'persisted' : 'notPersisted';
  } catch {
    return 'notPersisted';
  }
}

/** ホーム画面に追加したアプリとして開いているか(Safari のタブではないか)。 */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || matchMedia('(display-mode: standalone)').matches;
}
