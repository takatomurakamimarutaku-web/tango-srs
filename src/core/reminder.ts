// 学習のリマインド: カレンダー登録用ファイル(iCalendar)とアイコンのバッジ件数。DOMに依存しない。
import { addDays, type YMD } from './date';

/** "HH:MM"(00:00〜23:59、2桁ずつ)を時・分にする。不正なら null。 */
export function parseReminderTime(s: string): { hour: number; minute: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null;
}

/** iCalendar の TEXT 値のエスケープ(\ ; , 改行)。 */
export function escapeIcsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** 1行を UTF-8 で75バイト以内に折り返す(RFC 5545 3.1)。マルチバイト文字の途中では切らない。 */
export function foldIcsLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const max = out.length === 0 ? 75 : 74; // 続きの行は先頭の空白1バイトを含めて75
    if (bytes + b > max) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Date(UTC)を iCalendar の UTC 日時(20261214T061900Z)にする。 */
function icsUtc(d: Date): string {
  return (
    `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
  );
}

export const REMINDER_UID = 'oboe-daily-reminder@tango-srs';

export type ReminderIcsInput = {
  /** "HH:MM" 端末のローカル時刻 */
  time: string;
  /** 最初の日(YYYY-MM-DD)。時刻を過ぎていれば呼び出し側で翌日にする */
  startDate: YMD;
  title: string;
  description: string;
  /** アプリのURL(予定に添える) */
  url: string;
  /** 作成日時(DTSTAMP) */
  now: Date;
};

/**
 * 毎日くり返す予定(時刻ちょうどに通知)の .ics を作る。
 * 時刻はタイムゾーンを付けない「フローティング時刻」にし、端末のローカル時刻として扱わせる。
 * UID は固定にして、登録し直したときに同じ予定として扱われやすくする。
 */
export function buildReminderIcs(input: ReminderIcsInput): string {
  const t = parseReminderTime(input.time);
  if (!t) throw new Error(`invalid reminder time: ${input.time}`);
  const date = input.startDate.replace(/-/g, '');
  const start = `${date}T${pad2(t.hour)}${pad2(t.minute)}00`;
  // 予定の長さは15分
  const endMin = t.hour * 60 + t.minute + 15;
  const endDate = endMin >= 24 * 60 ? addDays(input.startDate, 1).replace(/-/g, '') : date;
  const end = `${endDate}T${pad2(Math.floor(endMin / 60) % 24)}${pad2(endMin % 60)}00`;
  const title = escapeIcsText(input.title);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Oboe//tango-srs//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${REMINDER_UID}`,
    `DTSTAMP:${icsUtc(input.now)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${title}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    `URL:${input.url}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

/** 最初の予定日: 今の時刻がリマインドの時刻を過ぎていれば明日、まだなら今日。 */
export function reminderStartDate(today: YMD, nowMinutes: number, time: string): YMD {
  const t = parseReminderTime(time);
  if (!t) return today;
  return nowMinutes < t.hour * 60 + t.minute ? today : addDays(today, 1);
}

/** アイコンのバッジに出す数(ホームの「今日の復習」と同じ)。0 ならバッジを消す。 */
export function badgeCount(due: number, remaining: number): number {
  return Math.max(0, Math.min(due, remaining));
}

export function reminderFileName(): string {
  return 'oboe-reminder.ics';
}
