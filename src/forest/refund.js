import { lasts, priceOf } from '../../shared/forest.js';
import { drop, ents, LAND, spotOf } from './scene.js';
import { drawMe, me } from './walk.js';
import { drawAll, drawFences, drawGrass, maxPlots, nearest, redrawSpots, setSky } from './forest.js';
import { btn, coin } from './html.js';
import * as P from './look.js';
import { pic } from './shop.js';
import { snd } from './sound.js';
import { S } from './state.js';
import { charge, net, save } from './sync.js';
import { cells, nameOf, th } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, cell, closeCard, draw, pan, price, sheet, stall, toast } from './ui.js';
import * as W from './world.js';
import { PATHS, SKIES, world } from './world.js';

// ── 환불: 달란트를 내고 산 것을 지금 값 그대로 돌려받는다 ──
// 선물로 받은 것은 세지 않으므로, 서버가 세어 둔 수(net.paid)만큼만 환불한다
export const paidFor = (kind, key) => priceOf(kind, key) && lasts(kind, key) ? Math.max(0, net.paid[`${kind}:${key}`] || 0) : 0;
const typeOf = (i) => i.t === 'flower' ? ['seed', 'flower'] : ['deco', i.t];
export const canRefund = (i) => paidFor(...typeOf(i)) > 0;
const inside = (x, z) => W.inland(x, z) < .87;
const dropItem = (i) => {
  S.items = S.items.filter((x) => x !== i);
  drop(ents.find((e) => e.item === i));
};
// 종류마다: 그림, 이름, 함께 알릴 말, 숲에서 빼는 일. 빼지 못하면 까닭을 돌려준다
const KIND = {
  deco: {
    of: (k) => [pic(k), nameOf({ t: k })],
    off(k, i) {
      i ??= S.stock[k] > 0 ? null : S.items.findLast((x) => x.t === k);
      if (!i) return void S.stock[k]--;
      dropItem(i);
      drawGrass();
    },
  },
  seed: {
    of: (_, i) => [th.flower(i?.c ?? 'white'), i ? nameOf(i) : '꽃'],
    off(_, i) {
      dropItem(i ?? S.items.findLast((x) => x.t === 'flower'));
      drawGrass();
    },
  },
  wear: {
    of: (k) => [th.wear(k), P.ITEMS[k].name],
    off(k) {
      const s = P.ITEMS[k].slot;
      S.wear = S.wear.filter((x) => x !== k);
      for (const l of [S.look, ...Object.values(S.alt)]) if (l.on?.[s] === k) delete l.on[s];
      delete S.look.dye[k];
      drawMe();
    },
  },
  kit: {
    of: (k) => [th.path(k), k === 'fence' ? '울타리' : PATHS[k][0], `그려 둔 ${k === 'fence' ? '울타리' : '길'}도 함께 사라져요`],
    off(k) {
      S.kits = S.kits.filter((x) => x !== k);
      const [M, t] = k === 'fence' ? [S.fences, 'fence:'] : [S.paths, 'path:'];
      for (const c in M) if (k === 'fence' || M[c] === k) wipe(M, t, c);
      k === 'fence' ? drawFences() : W.paint();
      drawGrass();
    },
  },
  sky: {
    of: (k) => [th.treeOf(k), SKIES[k].name + ' 하늘'],
    off(k) {
      S.skies = S.skies.filter((x) => x !== k);
      if (S.sky !== k) return;
      S.sky = 'spring';
      setSky();
    },
  },
  // 값이 번호마다 달라 마지막 칸부터 환불한다. 그 칸에 작물이 있으면 빈 칸으로 옮겨 심는다
  plot: {
    of: () => [th.plot(), '밭 한 칸'],
    off() {
      const last = S.plots.length - 1, was = S.plots[last], free = S.plots.findIndex((p) => !p);
      if (was && (free < 0 || was.g !== undefined)) return '밭 한 칸을 비우고 나서 환불해 주세요';
      if (was) {
        S.plots[free] = was;
        S.spots['plot' + free] = [...spotOf('plot' + last)];
        const c = S.paint['plot' + last];
        c ? S.paint['plot' + free] = c : delete S.paint['plot' + free];
      }
      S.plots.pop();
      delete S.paint['plot' + last];
      delete S.spots['plot' + last];
      redrawSpots(['plot']);
    },
  },
  land: {
    of: () => [th.land(), '넓힌 땅', '줄어드는 땅에 둔 소품은 소지품에 들어가요'],
    off() {
      if (S.plots.length > Math.min(8, 2 + S.land * 2)) return '밭을 먼저 환불해 주세요';
      delete S.spots['tree' + S.land];
      world.r = LAND[--S.land];
      for (const i of [...S.items]) {
        if (cells(i).every(([x, z]) => inside(x, z))) continue;
        S.items = S.items.filter((x) => x !== i);
        if (i.t === 'flower') {
          const [x, z] = nearest('wood', ...pull(i.x, i.z), W.GR);
          S.items.push({ ...i, x, z });
        } else { S.stock[i.t] = (S.stock[i.t] || 0) + 1; }
      }
      for (const [M, t] of [[S.paths, 'path:'], [S.fences, 'fence:']]) {
        for (const c in M) if (!inside(...c.split(',').map((v) => v * W.GR))) wipe(M, t, c);
      }
      for (const id in S.spots) {
        const at = S.spots[id];
        if (inside(...at)) continue;
        delete S.spots[id];
        if (!/^(rock|wood|fire)/.test(id)) S.spots[id] = nearest(id, ...pull(...at));
      }
      Object.assign(me, inside(me.x, me.z) ? {} : { x: 0, z: 2.4 }, { to: null });
      drawAll();
      drawMe();
    },
  },
};
const wipe = (M, t, c) => {
  delete M[c];
  delete S.paint[t + c];
};
const pull = (x, z) => {
  const k = .8 / Math.max(.8, W.inland(x, z));
  return [x * k, z * k].map((v) => Math.round(v / W.GR) * W.GR);
};
// 지금 환불할 수 있는 것 [종류, 이름, 수]
const list = () => {
  const have = {};
  for (const i of S.items) have[i.t] = (have[i.t] || 0) + 1;
  for (const k in S.stock) have[k] = (have[k] || 0) + S.stock[k];
  const some = (kind, ks, n = () => 1) => ks.map((k) => [kind, String(k), Math.min(n(k), paidFor(kind, String(k)))]).filter((x) => x[2] > 0);
  return [
    ['소품', [...some('deco', Object.keys(have), (k) => have[k]), ...some('seed', ['flower'], () => have.flower || 0)]],
    ['옷', some('wear', S.wear)],
    ['길과 하늘', [...some('kit', S.kits), ...some('sky', S.skies)]],
    ['땅', [...some('plot', [S.plots.length - 1]), ...some('land', [S.land])]],
  ].filter((l) => l[1].length);
};
export function refundSheet() {
  sheet(
    'refund',
    stall(
      '환불',
      pan(
        list().map(([t, L]) =>
          `<h3>${t}</h3><div class="pick">${
            L.map(([kind, k, n], i) => {
              const [img, name] = KIND[kind].of(k);
              return cell(img, name + (n > 1 ? ` ${n}개` : ''), price(priceOf(kind, k)), 'refund', kind + ':' + k, '', Math.min(i, 8));
            }).join('')
          }</div>`
        ).join('') || `<div class="blank"><img src="${th.icon('paint')}" alt="">환불할 것이 없어요<small>달란트를 내고 산 것만<br>환불할 수 있어요</small></div>`,
      ),
      { back: 'bag' },
    ),
    'mid',
  );
}
let one = null; // 카드에서 고른 바로 그 소품
// 정말 환불할지 묻는다
export function refundSure(v) {
  const [kind, k] = v ? v.split(':') : typeOf(ui.sel);
  one = v ? null : ui.sel;
  const [img, name, more] = KIND[kind].of(k, one);
  card(
    `<div class="modal"><img class="prize" src="${img}" alt=""><b class="tt2">${name}</b><span class="plus">${coin}${priceOf(kind, k)}달란트를 돌려받아요</span>${
      more ? `<small>${more}</small>` : ''
    }<div class="btns col">${btn('환불하기', 'refund2', kind + ':' + k)}${btn('그만두기', 'close', '', 'plain')}</div></div>`,
    'see',
  );
}
export function refund(v) {
  const [kind, k] = v.split(':');
  closeCard();
  if (!paidFor(kind, k)) return;
  const no = KIND[kind].off(k, one);
  if (no) return snd.bonk(), toast(no);
  charge('refund', v);
  snd.coin();
  toast(`${priceOf(kind, k)}달란트를 돌려받았어요`);
  draw();
  save();
  if (ui.sheet) refundSheet();
}
export const refundPill = () => list().length ? `<button class="dyeb refb" data-a="refunds">${coin}환불하기</button>` : '';
