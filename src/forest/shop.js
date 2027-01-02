import { priceOf } from '../../shared/forest.js';
import { maxPlots } from './forest.js';
import { btn } from './html.js';
import * as P from './look.js';
import * as K from './models.js';
import { DECO, DYE, FLOWERS } from './models.js';
import { refundPill } from './refund.js';
import { ITEM, S } from './state.js';
import { nameOf, th } from './thumbs.js';
import { ui } from './ui-state.js';
import { cell, own, pan, price, sheet, stall, tabsH } from './ui.js';
import { PATHS, SKIES } from './world.js';

const shop = (f, n = 0) => K.GOODS.filter(f).map((k, i) => cell(th.deco(k), DECO[k].name, price(priceOf('deco', k)), 'buy', k, '', i + n)).join('');
export function decoSheet() {
  const T = [
    ['장식', '소품', th.deco('bench')],
    ['성경', '성경', th.deco('ark')],
    ['길', '길', th.path('flower')],
    ['하늘', '하늘', th.sky('spring')],
    ['땅', '땅', th.land()],
  ];
  let b = '', foot = '', cls = '';
  if (ui.tab === '장식' || ui.tab === '성경') {
    b = `<div class="pick">${
      ui.tab === '성경' ? shop((k) => DECO[k].ref) : cell(th.flower('white'), '꽃씨', price(priceOf('seed', 'flower')), 'seed', 'white') + shop((k) => !DECO[k].ref, 1)
    }</div>`;
  }
  if (ui.tab === '길') {
    b = `<div class="pick">${
      [...Object.keys(PATHS), 'fence'].map((k, i) => {
        const n = priceOf('kit', k);
        return cell(th.path(k), k === 'fence' ? '울타리' : PATHS[k][0], !n || S.kits.includes(k) ? own('그리기') : price(n), 'kit', k, '', i);
      }).join('')
    }</div><p class="note1">한 번 사면 얼마든지 그리고 지울 수 있어요.</p>`;
  }
  if (ui.tab === '하늘') {
    const cur = ui.tryon ?? S.sky;
    cls = 'sky';
    b = `<div class="pick two">${
      Object.entries(SKIES).map(([k, s], i) =>
        `<button class="it ${
          cur === k ? 'on' : ''
        }" style="--i:${i}" data-a="sky" data-v="${k}"><span class="pv" style="--a:${s.top};--b:${s.low};--g:${s.grass}"><img src="${
          th.treeOf(k)
        }" alt=""></span>${s.name}${S.skies.includes(k) ? own(S.sky === k && !ui.tryon ? '쓰는 중' : '가진 것') : price(priceOf('sky', k))}</button>`
      ).join('')
    }</div>`;
    if (ui.tryon) foot = `<div class="foot">${btn(SKIES[ui.tryon].name + ' 사기', 'buysky', ui.tryon, '', priceOf('sky', ui.tryon))}</div>`;
  }
  if (ui.tab === '땅') {
    b = `<div class="pick two">${S.land < 3 ? cell(th.land(), '숲 넓히기', price(priceOf('land', S.land + 1)), 'land', '') : ''}${
      S.plots.length < maxPlots() ? cell(th.plot(), '밭 한 칸', price(priceOf('plot', S.plots.length)), 'plot', '', '', 1) : ''
    }</div>${S.land > 2 && S.plots.length > 7 ? '<p class="note1">땅을 모두 가꿨어요.</p>' : ''}`;
  }
  sheet('deco', stall('꾸미기', pan(b, { tabs: tabsH(T, ui.tab, 'tab'), cls }) + foot), '', ui.tab);
}
export const sws = (list, cur, a) =>
  `<div class="sw">${
    list.map((c, i) =>
      `<button data-a="set" data-v="${a}:${i}" class="${i === cur ? 'on' : ''} ${c ? '' : 'non'}" style="${c ? 'background:' + c : ''}" aria-label="${
        c ? '색 ' + (i + 1) : '없음'
      }"></button>`
    ).join('')
  }</div>`;
// ── 소지품: 가진 것을 한 판에 모아 본다. 누르면 바로 쓴다 ──
let bagN = 0;
const view1 = (s) =>
  `<span class="pv" style="--a:${s.top};--b:${s.low};--g:${s.grass}"><img src="${th.treeOf(Object.keys(SKIES).find((k) => SKIES[k] === s))}" alt=""></span>`;
const bagCell = (img, name, n, a, v, on) =>
  `<button class="bg ${on ? 'on' : ''}" style="--i:${Math.min(bagN++, 16)}" data-a="${a}" data-v="${v}">${img[0] === '<' ? img : `<img src="${img}" alt="">`}${name}${
    n > 1 ? `<em>${n}</em>` : ''
  }</button>`;
export const pic = (t) => t.startsWith('big') ? th.big(t.slice(4)) : th.deco(t);
export function bagSheet() {
  const out = {};
  for (const i of S.items) if (i.t !== 'flower') out[i.t] = (out[i.t] || 0) + 1;
  const has = (o) => Object.keys(o).filter((k) => o[k] > 0), sky = S.skies.filter((k) => k !== 'spring');
  bagN = 0;
  const L = [
    ['염료', '눌러서 물들이기', DYE.filter((c) => S.dyes[c] > 0).map((c) => bagCell(th.dye(c), FLOWERS[c][0], S.dyes[c], 'dye', c))],
    ['소품', '눌러서 놓기', has(S.stock).map((k) => bagCell(pic(k), nameOf({ t: k }), S.stock[k], 'put', k))],
    ['숲에 놓은 소품', '눌러서 찾아가기', has(out).map((k) => bagCell(pic(k), nameOf({ t: k }), out[k], 'find', k))],
    ['열매', '인물과 나누어요', has(S.box).map((k) => bagCell(th.crop(k), ITEM(k), S.box[k], 'share', k))],
    ['옷', '눌러서 입기', S.wear.map((k) => bagCell(th.wear(k), P.ITEMS[k].name, 1, 'dress', k, S.look.on[P.ITEMS[k].slot] === k))],
    ['길과 하늘', '눌러서 쓰기', [
      ...S.kits.map((k) => bagCell(th.path(k), k === 'fence' ? '울타리' : PATHS[k][0], 1, 'kit', k)),
      ...sky.length ? S.skies.map((k) => bagCell(view1(SKIES[k]), SKIES[k].name, 1, 'hang', k, S.sky === k)) : [],
    ]],
  ].filter((l) => l[2].length);
  sheet(
    'bag',
    stall(
      '소지품',
      pan(
        L.map(([t, s, c]) => `<h3>${t}<span>${s}</span></h3><div class="bag">${c.join('')}</div>`).join('')
          || `<div class="blank"><img src="${
            th.crit('pinkfly')
          }" alt="">아직 비어 있어요<small>나비에게 다가가거나 낚시하면 염료를 얻고<br>꾸미기에서 소품을 살 수 있어요</small></div>`,
      ),
      { pill: refundPill() },
    ),
    'mid',
  );
}
