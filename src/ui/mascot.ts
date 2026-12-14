// マスコット「ヨコン」(きつね)。SVG を DOM で組み立てる(innerHTML は使わない)。
// しぐさの動きは style.css の .pose-* で付け、「視差効果を減らす」設定では止める。
import type { MascotPose } from '../core/mascot';
import { t } from '../i18n';
import { h } from './dom';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2b2326';
// 白狐: 白い毛に朱の模様(耳の先・しっぽの先・狐面)。白地でも形がわかるよう薄い輪郭線を付ける
const FUR = '#fffaf5';
const CREAM = '#ffffff';
const TIP = '#c0392b';
const OUTLINE = { stroke: '#e6d2c6', 'stroke-width': 2.5, 'stroke-linejoin': 'round' };
const MARK = '#c0392b';
const GOLD = '#b8873d';

type Shape = [tag: string, attrs: Record<string, string | number>, children?: Shape[]];

type Face = 'n' | 'h' | 's';
const faceOf = (pose: MascotPose): Face => (pose === 'happy' || pose === 'perfect' ? 'h' : pose === 'sad' ? 's' : 'n');

function eyes(face: Face): Shape[] {
  const xs = [78, 122];
  const y = 106;
  if (face === 'h') {
    return xs.map((x): Shape => ['path', { d: `M${x - 8} ${y + 3}Q${x} ${y - 8} ${x + 8} ${y + 3}`, fill: 'none', stroke: INK, 'stroke-width': 4.5, 'stroke-linecap': 'round' }]);
  }
  const r = face === 's' ? 5.5 : 7;
  const out: Shape[] = xs.flatMap((x): Shape[] => [
    ['circle', { cx: x, cy: y, r, fill: INK }],
    ['circle', { cx: x + 2.2, cy: y - 2.4, r: 2.2, fill: '#fff' }],
  ]);
  if (face === 's') out.push(['path', { d: 'M69 92L84 96M131 92L116 96', stroke: INK, 'stroke-width': 3.5, 'stroke-linecap': 'round' }]);
  return out;
}

function mouth(face: Face): Shape {
  if (face === 'h') return ['path', { d: 'M91 150Q100 164 109 150Z', fill: '#c0505f', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }];
  if (face === 's') return ['path', { d: 'M92 155Q96 150 100 154Q104 150 108 155', fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }];
  return ['path', { d: 'M92 150Q96 156 100 150Q104 156 108 150', fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }];
}

const star = (x: number, y: number, s: number): Shape => [
  'path',
  { class: 'mascot__star', d: `M${x} ${y - s}L${x + s * 0.3} ${y - s * 0.3}L${x + s} ${y}L${x + s * 0.3} ${y + s * 0.3}L${x} ${y + s}L${x - s * 0.3} ${y + s * 0.3}L${x - s} ${y}L${x - s * 0.3} ${y - s * 0.3}Z`, fill: GOLD },
];

export function mascotShapes(pose: MascotPose): Shape[] {
  const face = faceOf(pose);
  const earDown = pose === 'sad';
  const extras: Shape[] = [];
  if (pose === 'perfect') {
    // 両手を上げる
    extras.push(['ellipse', { cx: 36, cy: 120, rx: 11, ry: 9, fill: FUR, ...OUTLINE }], ['ellipse', { cx: 36, cy: 118, rx: 6, ry: 5, fill: CREAM }]);
    extras.push(['ellipse', { cx: 164, cy: 120, rx: 11, ry: 9, fill: FUR, ...OUTLINE }], ['ellipse', { cx: 164, cy: 118, rx: 6, ry: 5, fill: CREAM }]);
  }
  if (pose === 'sad') extras.push(['path', { d: 'M162 62Q170 76 162 82Q154 76 162 62Z', fill: '#8fc1df' }]);
  if (pose === 'think') extras.push(['path', { d: 'M156 44Q156 34 166 34Q176 34 176 43Q176 50 168 53L168 58M168 64L168 66', fill: 'none', stroke: GOLD, 'stroke-width': 4, 'stroke-linecap': 'round' }]);

  return [
    ['ellipse', { cx: 100, cy: 194, rx: 50, ry: 5, fill: INK, opacity: 0.08 }],
    ...(pose === 'perfect' ? [star(30, 46, 11), star(172, 40, 9), star(180, 88, 7)] : []),
    [
      'g',
      { class: 'mascot__whole' },
      [
        ['g', { class: 'mascot__tail' }, [
          ['path', { d: 'M150 160Q192 150 186 112Q170 140 140 146Z', fill: FUR, ...OUTLINE }],
          ['path', { d: 'M186 112Q190 128 178 136Q182 122 186 112Z', fill: TIP }],
        ]],
        ['ellipse', { cx: 100, cy: 172, rx: 36, ry: 20, fill: FUR, ...OUTLINE }],
        ['ellipse', { cx: 100, cy: 176, rx: 18, ry: 13, fill: CREAM }],
        ['g', { transform: earDown ? 'rotate(-28 70 80)' : '' }, [
          ['path', { d: 'M40 96L50 28L94 64Z', fill: FUR, ...OUTLINE }],
          ['path', { d: 'M50 28L56 52L44 60Z', fill: TIP }],
        ]],
        ['g', { transform: earDown ? 'rotate(28 130 80)' : '' }, [
          ['path', { d: 'M160 96L150 28L106 64Z', fill: FUR, ...OUTLINE }],
          ['path', { d: 'M150 28L144 52L156 60Z', fill: TIP }],
        ]],
        ['path', { d: 'M34 104Q38 60 100 58Q162 60 166 104L152 140Q100 172 48 140Z', fill: FUR, ...OUTLINE }],
        ['path', { d: 'M40 118Q72 116 100 148Q128 116 160 118L150 140Q100 170 50 140Z', fill: CREAM }],
        // 狐面の模様
        ['path', { d: 'M64 90Q76 80 88 92M136 90Q124 80 112 92', stroke: MARK, 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }],
        ['circle', { cx: 100, cy: 78, r: 4, fill: MARK }],
        ['path', { d: 'M66 114Q70 122 66 130M134 114Q130 122 134 130', stroke: MARK, 'stroke-width': 3.5, fill: 'none', 'stroke-linecap': 'round' }],
        ...eyes(face),
        ['ellipse', { cx: 100, cy: 142, rx: 7, ry: 5, fill: INK }],
        mouth(face),
        ['ellipse', { cx: 60, cy: 128, rx: 9, ry: 5.5, fill: '#f29aa6', opacity: 0.75 }],
        ['ellipse', { cx: 140, cy: 128, rx: 9, ry: 5.5, fill: '#f29aa6', opacity: 0.75 }],
        ...extras,
      ],
    ],
  ];
}

function build(shapes: Shape[], parent: Element): void {
  for (const [tag, attrs, children] of shapes) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== '') el.setAttribute(k, String(v));
    if (children) build(children, el);
    parent.append(el);
  }
}

function mascotSvg(pose: MascotPose): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('class', `mascot__img pose-${pose}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('mascotName'));
  build(mascotShapes(pose), svg);
  return svg;
}

/** ヨコンと吹き出し。fr はフランス語の口ぐせ(空なら出さない)、text はその後の文。 */
export function mascotLine(pose: MascotPose, fr: string, text: string, big = false): HTMLElement {
  const el = h(
    'div',
    { class: `mascot${big ? ' mascot--big' : ''}`, 'data-testid': 'mascot', 'data-pose': pose },
    h('p', { class: 'mascot__bubble', 'aria-live': 'polite' }, fr ? h('span', { class: 'mascot__fr', lang: 'fr' }, fr) : null, text),
  );
  el.prepend(mascotSvg(pose));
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
