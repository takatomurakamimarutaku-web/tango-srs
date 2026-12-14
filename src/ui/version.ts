export const APP_VERSION = __APP_VERSION__;
export const BUILD_TIME = __BUILD_TIME__;
export const COMMIT = __COMMIT__;

/** 例: 2026-12-14 08:30(端末のローカル時刻) */
export function formatBuildTime(iso: string = BUILD_TIME): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function versionLabel(): string {
  return `v${APP_VERSION} (${COMMIT}, ${formatBuildTime()})`;
}
