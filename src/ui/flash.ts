// 画面を移った直後に1回だけ出すお知らせ(「保存しました」など)。
// fr を付けると、表示側でヨコンの吹き出しにする(先頭のフランス語の口ぐせ)。
type Flash = { message: string; fr?: string };
let pending: Flash | null = null;

export function setFlash(message: string, fr?: string): void {
  pending = { message, fr };
}

export function takeFlashEntry(): Flash | null {
  const f = pending;
  pending = null;
  return f;
}

export function takeFlash(): string | null {
  return takeFlashEntry()?.message ?? null;
}
