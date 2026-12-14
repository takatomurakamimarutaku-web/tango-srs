import { fr } from './fr';
import { ja, type MessageKey, type Messages } from './ja';

const catalogs: Record<'ja' | 'fr', Messages> = { ja, fr };
let current: Messages = ja;

export function setLang(lang: 'ja' | 'fr'): void {
  current = catalogs[lang] ?? ja;
  document.documentElement.lang = lang;
}

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let s = current[key] ?? ja[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
