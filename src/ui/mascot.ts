// マスコット「ヨコン」(白狐)。絵は表情ごとの透過PNG(src/assets/yokon-*.png、ChatGPTで作成した設定画から切り出し)。
// しぐさの動きは style.css の .pose-* で付け、「視差効果を減らす」設定では止める。
import type { MascotPose } from '../core/mascot';
import { t } from '../i18n';
import { h } from './dom';
import happy from '../assets/yokon-happy.png';
import normal from '../assets/yokon-normal.png';
import perfect from '../assets/yokon-perfect.png';
import sad from '../assets/yokon-sad.png';
import think from '../assets/yokon-think.png';

const IMAGES: Record<MascotPose, string> = { normal, happy, perfect, think, sad };

function mascotImg(pose: MascotPose): HTMLImageElement {
  return h('img', { class: `mascot__img pose-${pose}`, src: IMAGES[pose], alt: t('mascotName'), width: '320', height: '320', decoding: 'async' });
}

/** ヨコンと吹き出し。fr はフランス語の口ぐせ(空なら出さない)、text はその後の文。 */
export function mascotLine(pose: MascotPose, fr: string, text: string, big = false): HTMLElement {
  const el = h(
    'div',
    { class: `mascot${big ? ' mascot--big' : ''}`, 'data-testid': 'mascot', 'data-pose': pose },
    h('p', { class: 'mascot__bubble', 'aria-live': 'polite' }, fr ? h('span', { class: 'mascot__fr', lang: 'fr' }, fr) : null, text),
  );
  el.prepend(mascotImg(pose));
  return el;
}

/** 表示中のヨコンのしぐさとセリフを入れ替える(結果発表で使う)。 */
export function updateMascot(el: HTMLElement, pose: MascotPose, fr: string, text: string): void {
  const next = mascotLine(pose, fr, text, el.classList.contains('mascot--big'));
  el.replaceChildren(...Array.from(next.childNodes));
  el.dataset.pose = pose;
}

/** 初回だけ出す案内。端末に「見た」印を保存し、2回目からは false。保存できない環境では毎回 true。 */
export function firstTime(key: string): boolean {
  const k = `oboe.tip.${key}`;
  try {
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, '1');
  } catch {
    // 保存できなくても表示は続ける
  }
  return true;
}

/** 初回の案内をもう見たか(印は付けない)。保存できない環境では「見た」扱いにして毎回出さない。 */
export function tipSeen(key: string): boolean {
  try {
    return localStorage.getItem(`oboe.tip.${key}`) != null;
  } catch {
    return true;
  }
}

/** 初回の案内を「見た」にする。 */
export function markTipSeen(key: string): void {
  try {
    localStorage.setItem(`oboe.tip.${key}`, '1');
  } catch {
    // 保存できなくても続ける
  }
}
