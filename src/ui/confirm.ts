// アプリの中で出す確認(画面の下から出るシート)。window.confirm の代わりに使う。
// データを消す・書き換える操作の前に必ず出し、「キャンセル」か実行のボタンを押すまで先へ進まない(CLAUDE.md)。
// 背景のタップと Esc はキャンセル。ヨコンや和柄は出さない(docs/01 §10)。
import { t } from '../i18n';
import { h } from './dom';

export type ConfirmOptions = {
  /** 確認の文(改行はそのまま表示する) */
  message: string;
  /** 実行するボタンの名前(「削除する」など、何が起きるか分かる言葉) */
  ok: string;
  /** データを消す・上書きする操作は true(実行のボタンを赤にする) */
  danger?: boolean;
};

let open: (() => void) | null = null;

export function confirmSheet(opts: ConfirmOptions): Promise<boolean> {
  // 二重には出さない(前の確認はキャンセル扱いで閉じる)
  open?.();
  return new Promise((resolve) => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const cancel = h('button', { type: 'button', class: 'btn', 'data-testid': 'confirm-cancel' }, t('confirmCancel'));
    const ok = h('button', { type: 'button', class: `btn ${opts.danger ? 'btn--danger-fill' : 'btn--primary'}`, 'data-testid': 'confirm-ok' }, opts.ok);
    const sheet = h(
      'div',
      { class: 'sheet', role: 'alertdialog', 'aria-modal': 'true', 'aria-describedby': 'confirm-message', 'data-testid': 'confirm-sheet' },
      h('p', { class: 'sheet__message', id: 'confirm-message' }, opts.message),
      h('div', { class: 'sheet__actions' }, ok, cancel),
    );
    const overlay = h('div', { class: 'sheet-overlay' }, sheet);
    const close = (result: boolean) => {
      if (open !== cancelIt) return;
      open = null;
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      before?.focus?.();
      resolve(result);
    };
    const cancelIt = () => close(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        cancelIt();
      } else if (ev.key === 'Tab') {
        // シートの中の2つのボタンだけを行き来する
        ev.preventDefault();
        (document.activeElement === cancel ? ok : cancel).focus();
      }
    };
    overlay.addEventListener('click', (ev) => {
      if (ev.target === overlay) cancelIt();
    });
    cancel.addEventListener('click', cancelIt);
    ok.addEventListener('click', () => close(true));
    document.addEventListener('keydown', onKey, true);
    open = cancelIt;
    document.body.appendChild(overlay);
    // 最初はキャンセルに合わせる(うっかり Enter で実行しない)
    cancel.focus();
  });
}
