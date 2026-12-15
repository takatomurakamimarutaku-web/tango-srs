// アプリの状態と画面の切り替え(ハッシュによるルーティング)。
import { todayLocal } from '../core/date';
import type { Deck, Settings } from '../core/types';
import { setLang, t } from '../i18n';
import { openDb } from '../db/idb';
import { getActiveDeckId, getDeck, getSettings } from '../db/repo';
import { fetchSeed, importSeedIfNeeded } from '../db/seed';
import { reportError } from './debug';
import { h, mount } from './dom';
import { renderHome } from './home';
import { renderChapters } from './chapters';
import { renderDecks } from './decks';
import { renderEdit } from './edit';
import { renderImportCsv } from './importCsv';
import { renderList } from './list';
import { GUIDE_TIP_KEY, renderGuide } from './guide';
import { renderLegal } from './legal';
import { tipSeen } from './mascot';
import { shouldAutoOpenGuide } from '../core/guide';
import { applyTheme } from './theme';
import { applyTextSize } from './textSize';
import { renderSettings } from './settings';
import { renderStats } from './stats';
import { againVariantOf, renderStudy } from './study';
import { renderPace } from './pace';
import { installBadgeUpdater, updateBadge } from './reminder';
import { requestPersistentStorage } from './storage';

export type AppContext = {
  db: IDBDatabase;
  settings: Settings;
  /** 開いている単語帳の id。新しい単語・章・学習履歴はこの単語帳に入れる */
  deckId: string;
  /** 開いている単語帳(名前・言語)。切り替えは openDeck で行い、deckId と同時に変える */
  deck: Deck;
  root: HTMLElement;
  today: () => string;
  navigate: (route: string) => void;
  /** seed を取り込んだ直後の起動なら取り込んだ件数 */
  importedCount: number | null;
};

/** #/word/new → null(新規)、#/word/<id> → id */
function wordIdFromRoute(route: string): string | null {
  const raw = decodeURIComponent(route.slice('#/word/'.length));
  return raw === 'new' || raw === '' ? null : raw;
}

export async function startApp(root: HTMLElement): Promise<void> {
  mount(root, h('p', { class: 'center muted' }, t('loading')));
  const db = await openDb();
  mount(root, h('p', { class: 'center muted' }, t('importing')));
  const importedCount = await importSeedIfNeeded(db, () => fetchSeed(import.meta.env.BASE_URL));
  // データを自動で消されにくくするよう頼む(待たずに続ける)
  void requestPersistentStorage();
  const settings = await getSettings(db);
  const deckId = await getActiveDeckId(db);
  const deck = (await getDeck(db, deckId))!;
  setLang(settings.uiLang);
  applyTheme(settings.theme);
  applyTextSize(settings.textSize);

  const ctx: AppContext = {
    db,
    settings,
    deckId,
    deck,
    root,
    today: () => todayLocal(),
    navigate: (route) => {
      if (location.hash === route) render();
      else location.hash = route;
    },
    importedCount,
  };

  let enterTimer = 0;
  const render = () => {
    const route = location.hash || '#/';
    // 本当に初めての起動では、ホームの前に使い方ガイドを開く
    if ((route === '#/' || route === '#') && shouldAutoOpenGuide({ guide: tipSeen(GUIDE_TIP_KEY), welcome: tipSeen('welcome') })) {
      location.replace('#/guide');
      return;
    }
    const view = route.startsWith('#/guide')
      ? renderGuide(ctx)
      : route.startsWith('#/legal/')
        ? renderLegal(ctx, route)
      : route.startsWith('#/study/mastered')
        ? renderStudy(ctx, 'mastered')
      : route.startsWith('#/study/weak')
        ? renderStudy(ctx, 'weak')
      : route.startsWith('#/study/again')
        ? renderStudy(ctx, 'again', againVariantOf(route))
      : route.startsWith('#/study')
      ? renderStudy(ctx)
      : route.startsWith('#/stats')
        ? renderStats(ctx)
      : route.startsWith('#/import')
        ? renderImportCsv(ctx)
      : route.startsWith('#/pace')
        ? renderPace(ctx)
      : route.startsWith('#/decks')
        ? renderDecks(ctx)
      : route.startsWith('#/chapters')
        ? renderChapters(ctx)
        : route.startsWith('#/word/')
        ? renderEdit(ctx, wordIdFromRoute(route))
        : route.startsWith('#/list')
        ? renderList(ctx)
        : route.startsWith('#/settings')
        ? renderSettings(ctx)
        : renderHome(ctx);
    view.catch((err) => reportError(err, `render ${route}`)).then(() => updateBadge(ctx));
    window.scrollTo(0, 0);
    // 画面を切り替えたときだけフェードさせる(style.css の .view-enter)。同じ画面の描き直しでは付けない
    root.classList.add('view-enter');
    window.clearTimeout(enterTimer);
    enterTimer = window.setTimeout(() => root.classList.remove('view-enter'), 400);
  };
  window.addEventListener('hashchange', render);
  render();
  installBadgeUpdater(ctx);
}
