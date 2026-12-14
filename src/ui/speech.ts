// 読み上げ(Web Speech API)。端末の音声合成を使い、外部サービスには送らない。
import { pickVoice, type SpeechLang } from '../core/speech';
import { t } from '../i18n';
import { h } from './dom';

const synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

let voices: SpeechSynthesisVoice[] = [];
function loadVoices(): void {
  try {
    voices = synth?.getVoices() ?? [];
  } catch {
    voices = [];
  }
}
if (synth) {
  loadVoices();
  // iPhone Safari では声の一覧が後から届くことがある
  synth.addEventListener?.('voiceschanged', loadVoices);
}

/** この端末で読み上げが使えるか。 */
export function canSpeak(): boolean {
  return synth != null && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** 読み上げを止める。 */
export function stopSpeaking(): void {
  synth?.cancel();
}

/** text を lang で読み上げる。前の読み上げは止める。タップの処理の中から呼ぶ(iPhone の制約)。 */
export function speak(text: string, lang: SpeechLang): void {
  if (!synth || !canSpeak() || !text) return;
  if (voices.length === 0) loadVoices();
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  const voice = pickVoice(voices, lang);
  if (voice) u.voice = voice;
  // 学習用に少しゆっくり
  u.rate = lang.startsWith('ja') ? 1 : 0.9;
  synth.speak(u);
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function speakerIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.setAttribute('aria-hidden', 'true');
  const body = document.createElementNS(SVG_NS, 'path');
  body.setAttribute('d', 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z');
  body.setAttribute('fill', 'currentColor');
  const wave = document.createElementNS(SVG_NS, 'path');
  wave.setAttribute('d', 'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11');
  wave.setAttribute('fill', 'none');
  wave.setAttribute('stroke', 'currentColor');
  wave.setAttribute('stroke-width', '1.8');
  wave.setAttribute('stroke-linecap', 'round');
  svg.append(body, wave);
  return svg;
}

/** 読み上げボタン。読み上げが使えない端末、または読むものが無いときは null。 */
export function speakButton(text: string | null, lang: SpeechLang, langLabel: string, testId: string): HTMLButtonElement | null {
  if (!text || !canSpeak()) return null;
  const label = t('speakLang', { lang: langLabel });
  const btn = h('button', {
    type: 'button',
    class: 'btn btn--speak',
    'aria-label': label,
    title: label,
    'data-testid': testId,
    onclick: (ev: MouseEvent) => {
      ev.stopPropagation();
      speak(text, lang);
    },
  });
  btn.append(speakerIcon());
  return btn;
}
