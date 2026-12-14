// マスコット「ヨコン」(白狐)。絵は表情ごとの透過WebP(src/assets/yokon-*.webp、320px。ChatGPTで作成した設定画から切り出し)。
// しぐさの動きは style.css の .pose-* で付け、「視差効果を減らす」設定では止める。
import type { MascotPose } from '../core/mascot';
import { t } from '../i18n';
import { h } from './dom';
import alert from '../assets/yokon-alert.webp';
import bow from '../assets/yokon-bow.webp';
import celebrate from '../assets/yokon-celebrate.webp';
import cheer from '../assets/yokon-cheer.webp';
import drum from '../assets/yokon-drum.webp';
import greet from '../assets/yokon-greet.webp';
import happy from '../assets/yokon-happy.webp';
import night from '../assets/yokon-night.webp';
import normal from '../assets/yokon-normal.webp';
import perfect from '../assets/yokon-perfect.webp';
import relax from '../assets/yokon-relax.webp';
import sad from '../assets/yokon-sad.webp';
import streak from '../assets/yokon-streak.webp';
import surprise from '../assets/yokon-surprise.webp';
import teach from '../assets/yokon-teach.webp';
import think from '../assets/yokon-think.webp';
import wake from '../assets/yokon-wake.webp';
import takaNormal from '../assets/takapi-normal.webp';
import takaPraise from '../assets/takapi-praise.webp';
import takaRecord from '../assets/takapi-record.webp';
import takaWatch from '../assets/takapi-watch.webp';

const IMAGES: Record<MascotPose, string> = { normal, happy, perfect, think, sad, greet, night, cheer, surprise, relax, wake, streak, drum, celebrate, teach, bow, alert, takaNormal, takaPraise, takaWatch, takaRecord };

function mascotImg(pose: MascotPose): HTMLImageElement {
  return h('img', { class: `mascot__img pose-${pose}`, src: IMAGES[pose], alt: t(pose.startsWith('taka') ? 'takapiName' : 'mascotName'), width: '320', height: '320', decoding: 'async' });
}

/** ヨコン(またはタカピー)と吹き出し。fr はフランス語の口ぐせ(空なら出さない)、text はその後の文。 */
export function mascotLine(pose: MascotPose, fr: string, text: string, big = false, buddy?: MascotPose): HTMLElement {
  const el = h(
    'div',
    { class: `mascot${big ? ' mascot--big' : ''}`, 'data-testid': 'mascot', 'data-pose': pose },
    h('p', { class: 'mascot__bubble', 'aria-live': 'polite' }, fr ? h('span', { class: 'mascot__fr', lang: 'fr' }, fr) : null, text),
  );
  // buddy があれば、となりにもう1体(タカピー)を並べる
  el.prepend(buddy ? h('div', { class: 'mascot__duo' }, mascotImg(pose), mascotImg(buddy)) : mascotImg(pose));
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
