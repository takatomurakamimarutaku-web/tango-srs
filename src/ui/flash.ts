// 画面を移った直後に1回だけ出すお知らせ(「保存しました」など)。
let pending: string | null = null;

export function setFlash(message: string): void {
  pending = message;
}

export function takeFlash(): string | null {
  const m = pending;
  pending = null;
  return m;
}
