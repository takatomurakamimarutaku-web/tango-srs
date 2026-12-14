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
  /** 'mastered' = 習得済みの見直しでの採点(1日の上限に数えない)。通常の復習は項目なし */
  mode?: 'mastered';
};

export type OnWrong = 'reset' | 'down';

/** ふりがな: 'answer' = 学習カードでは答えを見た後だけ / 'always' = 常に / 'off' = 出さない */
export type FuriganaMode = 'answer' | 'always' | 'off';
/** 画面の色。system は端末のダークモード設定に従う。 */
export type ThemePref = 'system' | 'light' | 'dark';

/** 回答の方法: self = 答えを見て自己採点、typed = 入力して自動判定(判定は手で直せる) */
export type AnswerMode = 'self' | 'typed';

export type Settings = {
  levels: number[];
  onWrong: OnWrong;
  dailyLimit: number;
  uiLang: 'ja' | 'fr';
  furigana: FuriganaMode;
  /** 答えを表示したときにフランス語(意味)を自動で読み上げる */
  autoSpeak: boolean;
  theme: ThemePref;
  /** リマインドの時刻(HH:MM、端末のローカル時刻)。カレンダー登録用ファイルに使う */
  reminderTime: string;
  /** ホーム画面のアイコンに今日の復習件数を表示する(Badging API) */
  badge: boolean;
  answerMode: AnswerMode;
};

export const DEFAULT_LEVELS: readonly number[] = [2, 4, 7, 10, 15];

export const DEFAULT_SETTINGS: Settings = {
  levels: [...DEFAULT_LEVELS],
  onWrong: 'reset',
  dailyLimit: 30,
  uiLang: 'ja',
  furigana: 'answer',
  autoSpeak: false,
  theme: 'system',
  reminderTime: '20:00',
  badge: false,
  answerMode: 'self',
};
