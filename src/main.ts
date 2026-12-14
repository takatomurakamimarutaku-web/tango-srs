import './style.css';
import { installErrorHandlers, reportError } from './ui/debug';
import { startApp } from './ui/app';
import { registerServiceWorker } from './ui/sw-register';

// エラー表示は最初に有効にする
installErrorHandlers();
registerServiceWorker();

const root = document.getElementById('app');
if (root) startApp(root).catch((err) => reportError(err, 'startup'));
