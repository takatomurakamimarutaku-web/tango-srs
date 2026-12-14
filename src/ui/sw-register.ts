// Service Worker の登録と更新通知。
// 新しい版を検知したら「更新があります」を表示し、タップで新しい版に切り替えて再読み込みする。
import { t } from '../i18n';
import { reportError } from './debug';
import { h } from './dom';

function showUpdateBanner(worker: ServiceWorker): void {
  const host = document.getElementById('update-banner');
  if (!host) return;
  const btn = h(
    'button',
    {
      class: 'update-banner',
      type: 'button',
      onclick: () => {
        btn.disabled = true;
        let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (reloaded) return;
          reloaded = true;
          location.reload();
        });
        worker.postMessage({ type: 'SKIP_WAITING' });
        // 万一 controllerchange が来なくても数秒後に再読み込みする
        setTimeout(() => {
          if (!reloaded) location.reload();
        }, 3000);
      },
    },
    t('updateAvailable'),
  );
  host.replaceChildren(btn);
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
    .then((reg) => {
      const hadController = () => navigator.serviceWorker.controller != null;
      if (reg.waiting && hadController()) showUpdateBanner(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          // 初回インストール(controller なし)では通知しない
          if (nw.state === 'installed' && hadController()) showUpdateBanner(nw);
        });
      });
      // アプリに戻ったとき・定期的に更新を確認する
      const check = () => reg.update().catch(() => undefined);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      setInterval(check, 60 * 60 * 1000);
    })
    .catch((err) => reportError(err, 'serviceWorker'));
}
