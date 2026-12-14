// 日付は端末のローカル日付を YYYY-MM-DD 文字列で扱う。
// Date オブジェクト同士の直接比較は避け、ここの関数を使う。

export type YMD = string;

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number, len = 2): string {
  return String(n).padStart(len, '0');
}

/** 端末のローカル日付を YYYY-MM-DD で返す。 */
export function toLocalYmd(d: Date): YMD {
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayLocal(now: Date = new Date()): YMD {
  return toLocalYmd(now);
}

export function isYmd(s: unknown): s is YMD {
  if (typeof s !== 'string') return false;
  const m = YMD_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

// 日数計算は UTC の暦日で行う(夏時間の影響を受けない)。
function toDayNumber(ymd: YMD): number {
  const m = YMD_RE.exec(ymd);
  if (!m) throw new Error(`Invalid date: ${ymd}`);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

function fromDayNumber(n: number): YMD {
  const d = new Date(n * 86_400_000);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(ymd: YMD, days: number): YMD {
  return fromDayNumber(toDayNumber(ymd) + days);
}

/** b - a の日数。a が b より前なら正。 */
export function diffDays(a: YMD, b: YMD): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** a < b なら負、等しければ 0、a > b なら正。 */
export function compareYmd(a: YMD, b: YMD): number {
  return toDayNumber(a) - toDayNumber(b);
}

/** ISO 日時文字列を端末のローカル日付に変換する。 */
export function isoToLocalYmd(iso: string): YMD {
  return toLocalYmd(new Date(iso));
}
