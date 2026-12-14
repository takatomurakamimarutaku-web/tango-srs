import type { YMD } from './date';

/** 単語帳。表(問題)と裏(答え)の言語を持つ。言語は BCP 47 の言語部分(例: 'ja', 'fr')。 */
export type Deck = {
  id: string;
  name: string;
  front: string;
  back: string;
  order: number;
  /** 初期データ(vocab_seed.json)の単語帳。「初期データに戻す」の対象 */
  seed?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Chapter = { id: string; deckId: string; name: string; order?: number };

export type Word = {
  id: string;
  deckId: string;
  word: string;
  focus: string | null;
  reading: string | null;
  meaning: string;
  chapterId: string | null;
  /** LEVELS のいずれか。mastered のときは null */
  level: number | null;
  mastered: boolean;
  lastReviewed: YMD | null;
  /** mastered のときは null。未学習の新規語も null(当日の出題対象として扱う) */
  nextDue: YMD | null;
  createdAt: string;
  updatedAt: string;
  needsFix?: boolean;
  memo?: string;
  /** Notion から移行したときの元の値(検証用) */
  notion?: Record<string, string>;
};

export type ReviewLog = {
  id: string;
  wordId: string;
  /** 採点したときの単語帳。単語を消しても単語帳ごとの統計を出せるよう、履歴にも持たせる */
  deckId: string;
  reviewedAt: string; // ISO日時
  readingOk: boolean | null; // 読みが無い単語は null
  meaningOk: boolean;
  levelBefore: number | null;
  levelAfter: number | null;
  masteredAfter: boolean;
};

export type OnWrong = 'reset' | 'down';

/** 画面の色。system は端末のダークモード設定に従う。 */
export type ThemePref = 'system' | 'light' | 'dark';

export type Settings = {
  levels: number[];
  onWrong: OnWrong;
  dailyLimit: number;
  uiLang: 'ja' | 'fr';
  /** 答えを表示したときにフランス語(意味)を自動で読み上げる */
  autoSpeak: boolean;
  theme: ThemePref;
  /** リマインドの時刻(HH:MM、端末のローカル時刻)。カレンダー登録用ファイルに使う */
  reminderTime: string;
  /** ホーム画面のアイコンに今日の復習件数を表示する(Badging API) */
  badge: boolean;
};

export const DEFAULT_LEVELS: readonly number[] = [2, 4, 7, 10, 15];

export const DEFAULT_SETTINGS: Settings = {
  levels: [...DEFAULT_LEVELS],
  onWrong: 'reset',
  dailyLimit: 30,
  uiLang: 'ja',
  autoSpeak: false,
  theme: 'system',
  reminderTime: '20:00',
  badge: false,
};
