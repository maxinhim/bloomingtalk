import { AdditiveBlending, Group } from 'three';
import * as H from './church.js';
import { critPic } from './files.js';
import * as P from './look.js';
import * as K from './models.js';
import { CROPS, DECO, FLOWERS, FOLK, MAIN, mesh, SHELLS } from './models.js';
import { TREES } from './scene.js';
import { FRUIT, LOOK, S } from './state.js';
import * as W from './world.js';
import { GR, PATHS, SKIES, world } from './world.js';

// 여러 장이 필요한 작은 그림은 빈칸으로 먼저 보이고 조금씩 그린다
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const lz = new Map();
let lzN = 0;
let lzOn = 0;
export const lazy = (k, f, o) => {
  const c = W.seen(k);
  if (c) return c;
  let q = lz.get(k);
  if (!q) lz.set(k, q = { id: ++lzN, f, o });
  if (!lzOn) {
    lzOn = 1;
    requestAnimationFrame(lzRun);
  }
  return `${BLANK}" data-lz="${q.id}`;
};
function lzRun() {
  const t = performance.now();
  for (const [k, q] of lz) {
    lz.delete(k);
    const im = document.querySelectorAll(`[data-lz="${q.id}"]`);
    if (!im.length) continue;
    const u = W.thumb(k, q.f, q.o);
    im.forEach((m) => {
      m.src = u;
      m.removeAttribute('data-lz');
    });
    if (performance.now() - t > 12) break;
  }
  lz.size ? requestAnimationFrame(lzRun) : lzOn = 0;
}
// 이웃 단추에 그려진 두 사람
const PAIR = [P.norm({ hair: 5, hc: 2, blush: 2, on: { hat: 'flower' } }), P.norm({ sex: 'm', hair: 0, hc: 1, lash: 0, on: { hat: 'beanie' } })];
export const th = {
  crop: (k) => W.thumb('c' + k, () => CROPS[k] ? K.fruit(k, 1) : K.ball(k, FRUIT[k][1])),
  seed: (k) => W.thumb('s' + k, () => K.crop(k, 0)),
  grown: (k, s) => W.thumb('g' + k + s, () => K.crop(k, LOOK[s])),
  flower: (c) => W.thumb('f' + c, () => K.flower(c), { pad: 1 }),
  deco: (k, d = '') => W.thumb('d' + k + d, () => decoMesh({ t: k, d }, 1), { up: .5 }),
  big: (k, d = '') => W.thumb('big' + k + d, () => decoMesh({ t: 'big:' + k, d }, 1)),
  dye: (c) => W.thumb('y' + c, () => K.dye(c), { up: .2 }),
  folk: (k) => W.thumb('p' + k, () => K.person(FOLK[k].look).head, { up: .1 }),
  crit: critPic,
  icon: (k) =>
    W.thumb('ic' + k, () => {
      const m = mesh(H.ICON[k]());
      m.rotation.y = -.14;
      return m;
    }, { up: .24, px: 208 }),
  folks: () =>
    W.thumb('icfr', () => {
      const g = new Group();
      PAIR.forEach((l, i) => {
        const h = P.me(l).head;
        h.position.set(i ? -.3 : .33, i ? .14 : 0, i ? -.4 : .1);
        h.rotation.y = i ? .5 : .2;
        g.add(h);
      });
      return g;
    }, { up: .1, px: 208 }),
  church: (q = {}) =>
    W.thumb('chu' + (q.roof || '') + '/' + (q.wall || ''), () => {
      const g = new Group(), b = mesh(H.bell());
      b.position.set(...H.BELL);
      g.add(mesh(H.churchOf(hues(q))), b, H.SIGN1());
      g.rotation.y = .2;
      return g;
    }, { up: .3, px: 240, pad: 1.06 }),
  hall: (q = {}, c) =>
    W.thumb('hal' + (q.eroof || '') + '/' + (q.ewall || '') + '/' + (c || ''), () => {
      const g = new Group();
      g.add(mesh(H.hallOf(hues(q), hex(c), [{ p: 0 }, { p: 1 }, { p: 2 }, { p: 3 }, { p: 4 }, { p: 5 }], 1)), H.SIGN2());
      g.rotation.y = .2;
      return g;
    }, { up: .34, px: 240, pad: 1.04 }),
  board: (c, n = 3) => W.thumb('brd' + (c || '') + n, () => H.boardOf(hex(c), [{ p: 0 }, { p: 1 }, { p: 2 }, { p: 3 }, { p: 4 }].slice(0, n)), { up: .16, px: 208 }),
  bust: (l, k) =>
    W.thumb('bu' + k, () => {
      const g = l.robe ? K.person(l) : P.me(l);
      g.rotation.y = .86;
      return g;
    }, { box: [-.52, .44, -.4, .52, 1.5, .4], px: 320, up: .07 }),
  // 이웃 목록의 창가에 선 사람
  half: (l) =>
    lazy('v|h' + JSON.stringify(l), () => {
      const g = P.me(l);
      g.rotation.y = .86;
      return g;
    }, { box: [-.52, .44, -.4, .52, 1.5, .4], px: 208, up: .07 }),
  headCut: (k) => W.thumb('hc' + k, () => K.person(FOLK[k].look).head, { cut: 1, up: .1, px: 208 }),
  bookFolk: (k) =>
    W.thumb('bf' + k, () => {
      const g = K.person(FOLK[k].look);
      g.rotation.y = .32;
      return g;
    }, { cut: 1, up: .08, px: 208 }),
  flowerCut: (c) => W.thumb('fc' + c, () => K.flower(c), { cut: 1, px: 208 }),
  cropCut: (k) => W.thumb('cc' + k, () => CROPS[k] ? K.fruit(k, 1) : K.ball(k, FRUIT[k][1]), { cut: 1, px: 208 }),
  shellCut: (k) => W.thumb('sc' + k, () => K.shell(SHELLS[k][1]), { cut: 1, up: .9, px: 208 }),
  rod: () =>
    W.thumb('irod', () => {
      const g = new Group(), r = mesh(K.fishrod()), b = mesh(K.bobber());
      r.rotation.z = -.75;
      b.position.set(.62, .22, .1);
      b.scale.setScalar(1.5);
      g.add(r, b);
      return g;
    }, { up: .2 }),
  bait: (k) => W.thumb('bt' + k, () => K.bait(k), { up: .3 }),
  can: () =>
    W.thumb('ican', () => {
      const m = mesh(K.can());
      m.rotation.y = 1.2;
      return m;
    }, { up: .2 }),
  sack: () =>
    W.thumb('isack', () => {
      const m = mesh(K.sack());
      m.rotation.y = .4;
      return m;
    }, { up: .2 }),
  treeOf: (k) => W.thumb('to' + k, () => K.tree(SKIES[k].leaf, 0, ''), { up: .12 }),
  wear: (k) => {
    const l = { ...S.look, sex: P.ITEMS[k].sex || S.look.sex }, hd = /^(hat|glass|ear)$/.test(P.ITEMS[k].slot);
    return lazy('v|w' + l.sex + k + P.colOf(l, k) + l.skin + (hd ? JSON.stringify({ ...l, on: 0, dye: 0 }) : ''), () => P.show(l, k), {
      up: hd ? .1 : P.ITEMS[k].slot === 'back' ? .1 : .22,
    });
  },
  me: (l) => lazy('v|m' + JSON.stringify(l), () => P.me(l, 1), { up: .1 }),
  rock: (k, c) => W.thumb('rk' + k + c, () => K.rock(k, c), { up: .5 }),
  woods: (k, l, v) => W.thumb('wd' + k + l + v, () => K.grove([[0, 0, k, 1]], l, v), { up: .15 }),
  soil: (c) => W.thumb('so' + c, () => K.soil(0, c), { up: .8 }),
  fenced: (c) => W.thumb('fe' + c, () => K.fence([[-.5, 0, c], [.5, 0, c]], [[0, 0, 0, c]])),
  flat: (c, r) =>
    W.thumb('fl' + c + r, () => [[K.RB(1.6, .22, 1.2, .1), c], ...[-.45, .1, .5].map((x, i) => [K.RB(.36, .1, .28, .045), r, [x, .08, [-.25, .24, -.12][i]]])], {
      up: .9,
    }),
  cloud: (c) => W.thumb('cl' + c, () => K.cloud(4).map((p) => [p[0], c, ...p.slice(2)]), { up: .2 }),
  wood: (i, c = '') => W.thumb('tr' + i + c + world.theme.leaf, () => K.TREE[TREES[i][0]](leafOf(c)[0], 3, FRUIT[TREES[i][0]][1], leafOf(c)[1]), { up: .15 }),
  shell: (k) => W.thumb('sh' + k, () => K.shell(SHELLS[k][1]), { up: .9 }),
  tree: (n) => W.thumb('mt' + n, () => K.mustard(n, world.theme.leaf), { up: .15 }),
  sky: (k) => W.thumb('sk' + k, () => [...K.tree(SKIES[k].leaf, 0, ''), [K.RB(2.4, .3, 2, .12), SKIES[k].grass, [0, -.1, 0]]], { up: .3 }),
  path: (k) =>
    W.thumb(
      'pa' + k,
      () =>
        k === 'fence'
          ? K.fence([[-.5, 0], [.5, 0]], [[0, 0, 0]])
          : [
            [K.RB(1.5, .16, 1.1, .07), PATHS[k][1]],
            ...[-.4, .1, .45].map((x, i) => [K.RB(.34, .08, .26, .03), k === 'flower' ? ['#ff9fc0', '#fff', '#ffd23f'][i] : PATHS[k][2], [x, .07, [-.2, .22, -.1][i]]]),
          ],
      { up: .9 },
    ),
  land: () => W.thumb('land', () => [[K.RB(2.2, .3, 2.2, .14), '#f8e6bb', [0, -.12, 0]], [K.RB(1.8, .3, 1.8, .12), '#8fd268'], ...K.flower('pink')], { up: .7 }),
  plot: () => W.thumb('plot', () => K.soil(), { up: .8 }),
  gift: () => W.thumb('gift', () => K.balloon().slice(3), { up: .4 }),
};
// 염료 이름을 색으로
export const hex = (c) => c ? FLOWERS[c][1] : null;
export const hues = (q) => ({ roof: hex(q.roof), wall: hex(q.wall), eroof: hex(q.eroof), ewall: hex(q.ewall) });
export function decoMesh(i, plain) {
  const g = new Group();
  if (i.t === 'flower') {
    g.add(mesh(K.flower(i.c), K.MW));
    return g;
  }
  if (i.t.startsWith('big')) {
    const k = i.t.slice(4), m = mesh(K.dyed(K.giant(k), [CROPS[k].col], hex(i.d)));
    m.scale.setScalar(.8);
    g.add(m);
    return g;
  }
  const d = DECO[i.t], leafy = i.t === 'topiary';
  g.add(mesh(leafy ? d.p(hex(i.d) ?? world.theme.leaf) : K.dyed(d.p(world.theme.leaf), MAIN[i.t], hex(i.d))));
  if (d.fan) {
    const f = mesh(K.dyed(d.fan(), MAIN[i.t], hex(i.d)));
    f.position.set(...d.spin);
    g.add(f);
    g.fan = f;
  }
  if (d.glow && world.theme.glow && !plain) {
    const m = mesh([.34, .52].map((q) => [K.BALL(), '#ffb84d', [0, d.glow, 0], q, , 0]), glow());
    m.castShadow = false;
    g.add(m);
  }
  return g;
}
let glowM;
export const glow = () =>
  glowM ??= K.mat({ transparent: true, opacity: .3, depthWrite: false, blending: AdditiveBlending, emissive: '#ff9d3c', emissiveIntensity: .9 }, 0, 0);
export const wide = (t) => t.startsWith('big') ? 2 : t === 'flower' ? 1 : DECO[t].w;
export const cells = (i) => wide(i.t) === 1 ? [[i.x, i.z]] : [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].map(([a, b]) => [i.x + a * GR, i.z + b * GR]);
export const nameOf = (i) => i.t === 'flower' ? FLOWERS[i.c][0] + ' 꽃' : i.t.startsWith('big') ? '커다란 ' + CROPS[i.t.slice(4)].name : DECO[i.t].name;
// 나뭇잎 색: 물들였으면 그 색, 아니면 하늘에 맞춘 색
export const leafOf = (c) => c ? [hex(c), hex(c)] : [world.theme.leaf, world.theme.ever];
