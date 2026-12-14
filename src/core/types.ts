import type { YMD } from './date';

export type Chapter = { id: string; name: string; order?: number };

export type Word = {
  id: string;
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
  reviewedAt: string; // ISO日時
  readingOk: boolean | null; // 読みが無い単語は null
  meaningOk: boolean;
  levelBefore: number | null;
  levelAfter: number | null;
  masteredAfter: boolean;
  /** 出題方向。v0.12.0 より前の履歴には無い(= 'jaFr') */
  direction?: CardDirection;
};

export type OnWrong = 'reset' | 'down';

/** 画面の色。system は端末のダークモード設定に従う。 */
export type ThemePref = 'system' | 'light' | 'dark';
/** 1枚のカードの出題方向。jaFr = 日本語を見てフランス語を答える、frJa = フランス語を見て日本語(と読み)を答える */
export type CardDirection = 'jaFr' | 'frJa';
/** 設定の出題方向。mixed はカードごとにランダム */
export type StudyDirection = CardDirection | 'mixed';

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
  studyDirection: StudyDirection;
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
  studyDirection: 'jaFr',
};
