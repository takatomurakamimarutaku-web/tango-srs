// マスコット「ヨコン」(きつね)。SVG を DOM で組み立てる(innerHTML は使わない)。
import type { MascotMood } from '../core/mascot';
import { t } from '../i18n';
import { h } from './dom';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#2b2326';
const FUR = '#e3803a';
const CREAM = '#fff7ee';
const TIP = '#3a2a26';
const MARK = '#c0392b';

type Shape = [tag: string, attrs: Record<string, string | number>];

function eyes(mood: MascotMood): Shape[] {
  const xs = [78, 122];
  const y = 106;
  if (mood === 'happy') {
    return xs.map((x) => ['path', { d: `M${x - 8} ${y + 3}Q${x} ${y - 8} ${x + 8} ${y + 3}`, fill: 'none', stroke: INK, 'stroke-width': 4.5, 'stroke-linecap': 'round' }]);
  }
  const r = mood === 'sad' ? 5.5 : 7;
  const out: Shape[] = xs.flatMap((x): Shape[] => [
    ['circle', { cx: x, cy: y, r, fill: INK }],
    ['circle', { cx: x + 2.2, cy: y - 2.4, r: 2.2, fill: '#fff' }],
  ]);
  if (mood === 'sad') {
    out.push(['path', { d: `M${xs[0] - 9} ${y - 14}L${xs[0] + 6} ${y - 10}M${xs[1] + 9} ${y - 14}L${xs[1] - 6} ${y - 10}`, stroke: INK, 'stroke-width': 3.5, 'stroke-linecap': 'round' }]);
    out.push(['path', { d: 'M162 62Q170 76 162 82Q154 76 162 62Z', fill: '#8fc1df' }]);
  }
  return out;
}

function mouth(mood: MascotMood): Shape {
  const x = 100;
  const y = 150;
  if (mood === 'happy') return ['path', { d: `M${x - 9} ${y}Q${x} ${y + 14} ${x + 9} ${y}Z`, fill: '#c0505f', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' }];
  if (mood === 'sad') return ['path', { d: `M${x - 8} ${y + 5}Q${x - 4} ${y} ${x} ${y + 4}Q${x + 4} ${y} ${x + 8} ${y + 5}`, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }];
  return ['path', { d: `M${x - 8} ${y}Q${x - 4} ${y + 6} ${x} ${y}Q${x + 4} ${y + 6} ${x + 8} ${y}`, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-linecap': 'round' }];
}

export function mascotShapes(mood: MascotMood): Shape[] {
  return [
    ['ellipse', { cx: 100, cy: 192, rx: 52, ry: 6, fill: INK, opacity: 0.08 }],
    // しっぽ
    ['path', { d: 'M150 160Q192 150 186 112Q170 140 140 146Z', fill: FUR }],
    ['path', { d: 'M186 112Q190 128 178 136Q182 122 186 112Z', fill: CREAM }],
    // 体
    ['ellipse', { cx: 100, cy: 172, rx: 36, ry: 20, fill: FUR }],
    ['ellipse', { cx: 100, cy: 176, rx: 18, ry: 13, fill: CREAM }],
    // 耳
    ['path', { d: 'M40 96L50 28L94 64Z', fill: FUR }],
    ['path', { d: 'M50 28L56 52L44 60Z', fill: TIP }],
    ['path', { d: 'M160 96L150 28L106 64Z', fill: FUR }],
    ['path', { d: 'M150 28L144 52L156 60Z', fill: TIP }],
    // 顔
    ['path', { d: 'M34 104Q38 60 100 58Q162 60 166 104L152 140Q100 172 48 140Z', fill: FUR }],
    ['path', { d: 'M40 118Q72 116 100 148Q128 116 160 118L150 140Q100 170 50 140Z', fill: CREAM }],
    // 狐面の模様
    ['path', { d: 'M64 90Q76 80 88 92M136 90Q124 80 112 92', stroke: MARK, 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' }],
    ['circle', { cx: 100, cy: 78, r: 4, fill: MARK }],
    ...eyes(mood),
    ['ellipse', { cx: 100, cy: 142, rx: 7, ry: 5, fill: INK }],
    mouth(mood),
    // ほお
    ['ellipse', { cx: 60, cy: 128, rx: 9, ry: 5.5, fill: '#f29aa6', opacity: 0.75 }],
    ['ellipse', { cx: 140, cy: 128, rx: 9, ry: 5.5, fill: '#f29aa6', opacity: 0.75 }],
  ];
}

function mascotSvg(mood: MascotMood): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('class', 'mascot__img');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('mascotName'));
  for (const [tag, attrs] of mascotShapes(mood)) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.append(el);
  }
  return svg;
}

/** ヨコンと吹き出し。fr はフランス語の口ぐせ、text はその後の文。 */
export function mascotLine(mood: MascotMood, fr: string, text: string, big = false): HTMLElement {
  const el = h('div', { class: `mascot${big ? ' mascot--big' : ''}`, 'data-testid': 'mascot', 'data-mood': mood }, h('p', { class: 'mascot__bubble' }, h('span', { class: 'mascot__fr', lang: 'fr' }, fr), text));
  el.prepend(mascotSvg(mood));
  return el;
}
