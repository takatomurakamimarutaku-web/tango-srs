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
  /** 目標日(試験日など、YYYY-MM-DD)。ペース表示(§6 の10)に使う。v0.42.0 で追加した任意項目(schemaVersion・バックアップ形式の版は変えない) */
  targetDate?: YMD;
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
  /** 次の復習までの日数(1〜15)。自動では LEVELS の値だけを使い、手動で 1〜15 を指定できる。mastered のときは null */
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
  /** 出題方向。v0.15.0 より前の履歴には無い(= 'jaFr') */
  direction?: CardDirection;
  /**
   * 'mastered' = 習得済みの見直しでの採点、'weak' = 苦手な単語の練習での採点、
   * 'again' = 今日の単語をもう一度(繰り返し練習、v0.50.0)での採点(どれも1日の上限に数えない)。
   * 通常の復習は項目なし
   */
  mode?: 'mastered' | 'weak' | 'again';
  /** true = 学習画面で「次のレベル」を指定して、自動のレベル変化を上書きした採点(levelAfter は指定した値) */
  manualLevel?: true;
};

export type OnWrong = 'reset' | 'down';

/** ふりがな: 'answer' = 学習カードでは答えを見た後だけ / 'always' = 常に / 'off' = 出さない */
export type FuriganaMode = 'answer' | 'always' | 'off';
/** 画面の色。system は端末のダークモード設定に従う。 */
export type ThemePref = 'system' | 'light' | 'dark';
/** 1枚のカードの出題方向。jaFr = 日本語を見てフランス語を答える、frJa = フランス語を見て日本語(と読み)を答える */
export type CardDirection = 'jaFr' | 'frJa';
/** 設定の出題方向。mixed はカードごとにランダム */
export type StudyDirection = CardDirection | 'mixed';

/** 回答の方法: self = 答えを見て自己採点、typed = 入力して自動判定(判定は手で直せる) */
export type AnswerMode = 'self' | 'typed';

/** 学習カードの見出し語と答えの文字の大きさ(v0.39.0 で追加) */
export type TextSize = 'normal' | 'large' | 'xlarge';
export const TEXT_SIZES: readonly TextSize[] = ['normal', 'large', 'xlarge'];

/** 画面の言語。保存するのは言語コードだけ(スキーマの変更は不要) */
export type UiLang = 'ja' | 'fr' | 'en';
export const UI_LANGS: readonly UiLang[] = ['ja', 'fr', 'en'];

/** 学習の長さ: すべて / 10語 / 20語 / 5分 / 10分 */
export type SessionLength = 'all' | 'w10' | 'w20' | 'm5' | 'm10';

export type Settings = {
  levels: number[];
  onWrong: OnWrong;
  dailyLimit: number;
  /** 1日に新しく出題する単語(一度も採点していない単語)の上限。dailyLimit の内数。null = 上限なし(今まで通り) */
  newPerDay: number | null;
  uiLang: UiLang;
  furigana: FuriganaMode;
  /** 答えを表示したときにフランス語(意味)を自動で読み上げる */
  autoSpeak: boolean;
  theme: ThemePref;
  /** リマインドの時刻(HH:MM、端末のローカル時刻)。カレンダー登録用ファイルに使う */
  reminderTime: string;
  /** ホーム画面のアイコンに今日の復習件数を表示する(Badging API) */
  badge: boolean;
  answerMode: AnswerMode;
  /** 入力式の回答で、入力中に答えの文字数と位置ごとの○×を表示する(v0.35.0 で追加。既定 true) */
  typedMask: boolean;
  studyDirection: StudyDirection;
  /** 学習の長さ(今日の復習だけに使う)。'all' = 今日の対象を最後まで(今まで通り) */
  sessionLength: SessionLength;
  /** 学習カードの見出し語と答えの文字の大きさ(v0.39.0 で追加。既定 'normal') */
  textSize: TextSize;
};

export const DEFAULT_LEVELS: readonly number[] = [2, 4, 7, 10, 15];

/** 手動で指定できるレベルの範囲(日数)。自動の段階は DEFAULT_LEVELS */
export const LEVEL_MIN = 1;
export const LEVEL_MAX = 15;

export const DEFAULT_SETTINGS: Settings = {
  levels: [...DEFAULT_LEVELS],
  onWrong: 'reset',
  dailyLimit: 30,
  newPerDay: null,
  uiLang: 'ja',
  furigana: 'answer',
  autoSpeak: false,
  theme: 'system',
  reminderTime: '20:00',
  badge: false,
  answerMode: 'self',
  typedMask: true,
  studyDirection: 'jaFr',
  sessionLength: 'all',
  textSize: 'normal',
};
