import { AdditiveBlending, Color, Group } from 'three';
import { FULL, PLOTS } from '../../shared/forest.js';
import { boardTap, notesOf } from './board.js';
import { churchTap } from './chapel.js';
import * as H from './church.js';
import { critStart, spawnShells } from './creatures.js';
import { tags } from './dom.js';
import { tapAny } from './dye.js';
import { folkEnt } from './folk.js';
import * as K from './models.js';
import { DECO, mesh, mix } from './models.js';
import { itemTap } from './place.js';
import { nextPlot, plotTap } from './plots.js';
import { add, BOX, clear, drop, ents, HOME, label, LAND, MUST, poke, pxz, SCALE, SEAT, TREES, Z } from './scene.js';
import { sound } from './sound.js';
import { away, D, FRUIT, LOOK, now, S, show } from './state.js';
import { cells, decoMesh, glow, hex, hues, leafOf, th, wide } from './thumbs.js';
import { mustTap, treeTap } from './trees.js';
import { ui } from './ui-state.js';
import { drawMe, friendEnt, me } from './walk.js';
import * as W from './world.js';
import { GR, world } from './world.js';

export function drawPlots(only) {
  D.plots.forEach((p, i) => {
    if (only === undefined || only === i) plotEnt(i);
  });
  if (only === undefined) {
    clear('next');
    if (!away && S.plots.length < maxPlots()) {
      const [x, z] = pxz(S.plots.length);
      add({ layer: 'next', x, z, h: .2, r: .45, near: .75, sc: Z.plot, o: mesh(K.soil(), K.MG), act: nextPlot });
    }
  }
}
export const maxPlots = () => Math.min(PLOTS, 4 + S.land * 2);
export function plotEnt(i) {
  const p = D.plots[i], [x, z] = pxz(i);
  let e = ents.find((e) => e.layer === 'plot' && e.i === i);
  if (!e) {
    const o = new Group(), soil = mesh(K.soil(0, hex(D.paint['plot' + i])));
    o.add(soil);
    e = add({
      layer: 'plot',
      pid: 'plot' + i,
      i,
      soil,
      wet: 0,
      x,
      z,
      h: .4,
      r: .46,
      near: .75,
      sc: Z.plot,
      o,
      stand: [x - .28, z - .6],
      act: () => {
        me.a = .45;
        plotTap(i);
      },
    });
  }
  wetness(e);
  if (e.c) {
    e.o.remove(e.c);
    e.c.geometry.dispose();
    e.c = null;
  }
  if (!p) return;
  if (p.g !== undefined) {
    if (p.g !== i) return;
    const [x2, z2] = pxz(i + 3);
    e.c = mesh(K.giant(p.k));
    e.c.position.set((x2 - x) / 2 / Z.plot, .1, (z2 - z) / 2 / Z.plot);
    e.big = 1;
  } else {
    e.c = mesh(K.crop(p.k, LOOK[p.s]));
    e.c.position.y = .1;
    e.big = 0;
  }
  e.o.add(e.c);
}
// 자라는 동안에는 흙이 젖어 짙고, 자라고 나면 물방울이 떠서 물을 달라고 알린다
export const rest = (p) => p && p.s < FULL && p.until ? Math.max(1, p.until - now()) : 0;
export const growing = (p) => p && p.s < FULL;
export const thirsty = (p) => p && p.s < FULL && !p.until;
const DROP =
  '<div class="mark sm"><i><svg width="26" height="32" viewBox="0 0 26 32"><path d="M13 2.500C17 9 23 14 23 20a10 10 0 0 1-20 0C3 14 9 9 13 2.500z" fill="#48b4e8" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg></i></div>';
const SACK = () => `<div class="mark sm"><i><img src="${th.sack()}" width="44" height="44" alt=""></i></div>`;
export function wetness(e) {
  const p = D.plots[e.i], w = p && rest(p) ? 1 : 0, t = (away ? !away.watered && D.plots.findIndex(growing) === e.i : thirsty(p) && S.step !== 1) ? 1 : 0;
  if (e.wet !== w) {
    e.wet = w;
    e.soil.geometry.dispose();
    e.soil.geometry = K.build(K.soil(w, hex(D.paint['plot' + e.i])));
  }
  if ((e.dry || 0) !== t) {
    e.dry = t;
    label(e, t ? away ? SACK() : DROP : '', 1);
    return 1;
  }
}
export const drawItem = (i) =>
  add({
    layer: 'item',
    item: i,
    x: i.x,
    z: i.z,
    sc: Z.item,
    h: i.t === 'flower' ? .27 : .62,
    r: wide(i.t) === 2 ? .62 : .38,
    near: wide(i.t) === 2 ? 1.05 : .72,
    solid: i.t === 'flower' || DECO[i.t]?.flat && 0 || DECO[i.t]?.pass ? 0 : wide(i.t) === 2 ? .6 : .28,
    o: ((o) => {
      o.rotation.y = (i.r || 0) * Math.PI / 2;
      return o;
    })(decoMesh(i)),
    act: () => itemTap(i),
  });
export function drawFences() {
  clear('fence');
  clear('post');
  const ks = Object.keys(D.fences);
  if (!ks.length) return;
  const ps = ks.map((k) => [...k.split(',').map(Number), hex(D.paint['fence:' + k])]), r = [];
  for (const [x, z, c] of ps) {
    if (D.fences[x + 1 + ',' + z]) r.push([x + .5, z, 0, c]);
    if (D.fences[x + ',' + (z + 1)]) r.push([x, z + .5, Math.PI / 2, c]);
  }
  add({ layer: 'fence', x: 0, z: 0, sc: GR, o: mesh(K.fence(ps, r)), free: 1 });
  for (const k of ks) {
    const [x, z] = k.split(',').map((v) => v * GR);
    add({ layer: 'post', pid: 'fence:' + k, x, z, h: .22, r: .3, near: .6, tiny: 1, o: new Group(), act: () => tapAny('fence:' + k) });
  }
}
export function drawTrees() {
  clear('tree');
  TREES.slice(0, D.land + 1).forEach(([k, x, z], i) => {
    const [l, v] = leafOf(D.tdye[i]);
    add({
      layer: 'tree',
      i,
      x,
      z,
      sc: Z.tree,
      h: 1.05,
      r: .62,
      near: .85,
      solid: .34,
      o: mesh(K.TREE[k](l, D.trees[i] ?? 3, FRUIT[k][1], v), K.MW),
      act: () => treeTap(i),
    });
  });
  clear('must');
  const n = D.tree;
  add({
    layer: 'must',
    x: MUST[0],
    z: MUST[1],
    sc: Z.tree,
    h: .3 + n * .0155,
    r: mix(.45, 1.15, n / 100),
    near: 1.05,
    solid: mix(.22, .5, n / 100),
    o: mesh(K.mustard(n, leafOf(D.tdye.m)[0]), K.MW),
    act: mustTap,
  });
  mustMark();
}
export const mustDry = () => !away && S.step > 6 && S.tree < 100 && !S.treeUntil;
export function mustMark() {
  const e = ents.find((e) => e.layer === 'must'), t = mustDry() ? 1 : 0;
  if (e && (e.dry || 0) !== t) {
    e.dry = t;
    label(e, t ? DROP : '', .8 + D.tree * .021);
    return 1;
  }
}
// 예배당과 교육관: 누구의 숲에나 같은 건물이 선다. 키우거나 사는 단계가 없고, 색만 염료로 바꿀 수 있다
export let doorM;
let houseM;
const houseMat = () => houseM ??= K.mat({ emissive: '#fff1d8', emissiveIntensity: .03 }, 0, 0);
const lampOn = (g, l) => {
  if (!world.theme.glow) return;
  const m = mesh(l, glow());
  m.castShadow = false;
  g.add(m);
};
export function drawChurch() {
  clear('church');
  const m0 = houseMat(), b = mesh(H.bell(), m0), g = new Group();
  b.position.set(...H.BELL);
  g.add(mesh(H.churchOf(hues(D.hue)), m0), b, H.SIGN1());
  const e = add({
    layer: 'church',
    now: 1,
    x: HOME[0],
    z: HOME[1],
    sc: Z.church,
    h: 1.3,
    r: 1.05,
    near: 1.9,
    solid: 1.02,
    my: 1.5,
    mz: 1.1,
    box: [[-1.1, .98, -.05, 1.55, .6], [-.12, .6, 1.5, 3.6, -.1]],
    o: g,
    bell: b,
    act: churchTap,
  });
  lampOn(g, H.churchGlow());
  const l = mesh(
    H.doorGlow(),
    doorM ??= K.mat({ transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, emissive: '#ffcf70', emissiveIntensity: 1 }, 0, 0),
  );
  l.castShadow = false;
  l.visible = false;
  g.add(l);
  e.lamp = l;
}
export function drawBoard() {
  clear('hall');
  const m0 = houseMat(), ns = notesOf(), g = new Group();
  g.add(mesh(H.hallOf(hues(D.hue), hex(D.paint.board), ns, !!(away ? away.msg : S.board.me)), m0), H.SIGN2());
  const e = add({
    layer: 'hall',
    now: 1,
    x: BOX[0],
    z: BOX[1],
    sc: Z.church,
    h: .62,
    r: .98,
    near: 1.6,
    solid: .82,
    my: 1.35,
    mz: .5,
    box: [[-.76, 1.1, -.05, 1.2, .35], [-.8, -.1, 1.1, 1.62, 0]],
    o: g,
    act: boardTap,
  });
  lampOn(g, H.hallGlow());
  const n = ns.filter((n) => n.x).length;
  if (!away && n) {
    label(e, `<div class="mail"><i>새 글 ${n}</i></div>`, 1.62);
    e.tx = H.WALLB[0] * Z.church;
    e.tz = H.WALLB[2] * Z.church;
  }
}
// 뒤쪽을 두른 숲과 한가운데의 보좌. 보좌는 누르면 빛나고 말씀이 나올 뿐, 옮기거나 사거나 물들일 수 없다
let woods = [];
export function drawWoods() {
  const n = 8 + D.land * 2;
  woods = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (.05 + .9 * i / (n - 1)), r = W.edge(a) * (.87 - .03 * (i % 2)), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (
      Math.hypot(x - MUST[0], z - MUST[1]) < 1.3 || Math.hypot(x - HOME[0], z - HOME[1]) < 1.6 || Math.hypot(x - BOX[0], z - BOX[1]) < 1.3
      || TREES.slice(0, D.land + 1).some(([, q, w]) => Math.hypot(x - q, z - w) < 1)
      || Array.from({ length: 8 }, (_, j) => pxz(j)).some(([q, w]) => Math.hypot(x - q, z - w) < .9)
    ) { continue; }
    woods.push([x, z, [0, 1, 2, 1][i % 4], .6 + .2 * ((i * 7 % 5) / 5), i]);
  }
  clear('woods');
  for (const [x, z, k, sc, i] of woods) {
    add({
      layer: 'woods',
      pid: 'wood' + i,
      kind: k,
      x,
      z,
      sc,
      h: 1.15 * sc,
      r: .72 * sc,
      near: .75,
      tiny: 1,
      o: mesh(K.grove([[0, 0, k, 1]], ...leafOf(D.paint['wood' + i])), K.MW),
      act: () => tapAny('wood' + i),
    });
  }
}
let seatE;
function drawThrone() {
  clear('throne');
  const o = mesh(K.throne(), SEATM ??= K.mat({ transparent: true }));
  o.scale.setScalar(SCALE);
  seatE = add({ layer: 'throne', x: 0, z: 0, free: 1, solid: SEAT, o });
}
export let SEATM;
// 보좌를 누르면 말없이 점 세 개만 뜬다
let hushT;
export function throneTap() {
  clearTimeout(hushT);
  const e = seatE;
  label(e, '<div class="hush" aria-label="..."><b>.</b><b>.</b><b>.</b></div>', 1.5);
  e.tz = -.2;
  hushT = setTimeout(() => {
    e.tag?.firstChild.classList.add('bye');
    hushT = setTimeout(() => label(e, ''), 320);
  }, 3000);
}
// 돌: 늘 같은 자리에 있어서 물들인 색이 남는다. [각도, 가장자리까지의 비율, 종류, 크기, 필요한 땅]
const ROCKS = [
  [.62, .6, 0, .9, 0],
  [2.45, .7, 1, .8, 0],
  [1.25, .74, 0, .8, 0],
  [3.35, .62, 0, 1, 0],
  [5.75, .58, 1, .75, 0],
  [1.9, .925, 1, .85, 0],
  [.42, .93, 2, .62, 0],
  [2.75, .93, 0, 1.1, 0],
  [4.3, .52, 0, .9, 0],
  [.15, .7, 0, .9, 1],
  [2.9, .45, 1, .85, 1],
  [1.05, .93, 0, 1.05, 1],
  [3.75, .72, 2, .6, 2],
  [1.62, .62, 0, 1, 2],
  [5.4, .72, 1, .9, 3],
  [2.15, .93, 2, .6, 3],
];
export const ROCKN = ['조약돌', '둥근 바위', '큰 바위'];
export function drawRocks() {
  clear('rock');
  ROCKS.forEach(([a, f, k, sc, l], i) => {
    if (D.land < l) return;
    const r = W.edge(a) * f, x = Math.cos(a) * r, z = Math.sin(a) * r, beach = f > .88;
    if (beach ? 0 : blocked(x, z) || D.paths[gk(x, z)]) return;
    add({
      layer: 'rock',
      pid: 'rock' + i,
      i,
      kind: k,
      x,
      z,
      y: beach ? -.13 : 0,
      sc,
      h: .1 + k * .05,
      r: .3 + k * .07,
      near: .5,
      tiny: 1,
      solid: k ? .1 + .09 * k * sc : 0,
      o: mesh(K.rock(k, hex(D.paint['rock' + i]) || undefined)),
      act: () => tapAny('rock' + i),
    });
  });
}
let grassE;
export function drawGrass() {
  drawRocks();
  clear('grass');
  const parts = [];
  let s = 77;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = R() * 6.283, q = Math.sqrt(R()) * W.edge(a) * .82, x = Math.cos(a) * q, z = Math.sin(a) * q;
    if (blocked(x, z, 1) || D.paths[gk(x, z)]) continue;
    for (const g of K.grass(new Color(world.theme.grass).offsetHSL(0, 0, -.035).getHexString().replace(/^/, '#')).slice(0, 3 + (i % 3))) {
      const c = [...g];
      c[2] = [g[2][0] + x, g[2][1], g[2][2] + z];
      parts.push(c);
    }
  }
  if (parts.length) {
    grassE = add({ layer: 'grass', x: 0, z: 0, o: mesh(parts, K.MW), free: 1 });
    grassE.o.castShadow = false;
  }
}
export const gk = (x, z) => Math.round(x / GR) + ',' + Math.round(z / GR); // 길과 울타리의 칸
export function blocked(x, z, soft) {
  if (W.inland(x, z) > .83 || Math.hypot(x, z) < 1.2 || woods.some(([a, b]) => Math.hypot(x - a, z - b) < .5)) return 1;
  if (
    Math.hypot(x - HOME[0], z - HOME[1]) < 1.5 || Math.hypot(x - HOME[0], z - HOME[1] - 1.35) < .62 || Math.abs(x - BOX[0]) < 1.3 && Math.abs(z - BOX[1] - .15) < 1.15
    || Math.hypot(x - MUST[0], z - MUST[1]) < .95
  ) { return 1; }
  if (TREES.slice(0, D.land + 1).some(([, a, b]) => Math.hypot(x - a, z - b) < .65)) return 1;
  for (let i = 0; i < (away ? D.plots.length : PLOTS); i++) {
    const [a, b] = pxz(i);
    if (Math.abs(x - a) < .74 && Math.abs(z - b) < .74) return 1;
  }
  if (D.items.some((i) => cells(i).some((c) => Math.abs(c[0] - x) < .5 && Math.abs(c[1] - z) < .5))) return 1;
  return !soft && D.fences[gk(x, z)] ? 1 : 0;
}
export function drawAll() {
  [...ents].forEach(drop);
  tags.innerHTML = '';
  world.r = LAND[D.land];
  world.paths = D.paths;
  world.tint = { sand: hex(D.paint.sand), sea: hex(D.paint.sea), cloud: hex(D.paint.cloud) };
  world.pathHue = (k) => hex(D.paint['path:' + k]);
  W.setSky(ui.tryon ?? D.sky);
  sound.sky(ui.tryon ?? D.sky);
  drawThrone();
  drawWoods();
  drawChurch();
  drawBoard();
  drawTrees();
  drawPlots();
  D.items.forEach(drawItem);
  drawFences();
  drawGrass();
  if (!away && S.guest.k) folkEnt(S.guest.k);
  spawnShells();
  critStart();
  friendEnt();
}
// 보고 있는 이웃 숲을 주인이 그사이 가꾼 모습으로 바꾼다. 달라진 것만 새로 그린다
export function redraw(o, who) {
  const was = D, json = JSON.stringify, seen = json([away.msg, away.pray, away.notes]);
  const diff = (...ks) => ks.some((k) => json(was[k]) !== json(o[k]));
  const dyed = Object.keys({ ...was.paint, ...o.paint }).filter((k) => was.paint[k] !== o.paint[k]);
  const hit = (...ks) => dyed.some((k) => ks.some((s) => k.startsWith(s)));
  const all = diff('land', 'sky') || hit('sand', 'sea', 'cloud');
  const old = new Map(was.items.map((i) => [json(i), i]));
  o.items = o.items.map((i) => old.get(json(i)) ?? i);
  show(o, Object.assign(away, who));
  if (all) return drawAll();
  world.paths = D.paths;
  const items = D.items.filter((i) => !was.items.includes(i)), gone = ents.filter((e) => e.layer === 'item' && !D.items.includes(e.item));
  gone.forEach(drop);
  items.forEach((i) => poke(drawItem(i)));
  if (diff('trees', 'tree', 'tdye')) drawTrees();
  if (diff('hue')) drawChurch();
  if (diff('hue') || hit('board') || seen !== json([away.msg, away.pray, away.notes])) drawBoard();
  if (hit('wood')) drawWoods();
  D.plots.forEach((p, i) => {
    const e = ents.find((e) => e.layer === 'plot' && e.i === i);
    if (e && hit('plot' + i)) e.wet = -1;
    if (!e || e.wet < 0 || json(p) !== json(was.plots[i])) plotEnt(i);
  });
  if (diff('fences') || hit('fence:')) drawFences();
  if (diff('paths') || hit('path:')) W.paint();
  if (items.length || gone.length || was.plots.length !== D.plots.length || diff('paths', 'fences') || hit('rock')) drawGrass();
  // 비료 표시는 비료를 줄 수 있는 밭 하나에만 뜬다
  ents.forEach((e) => e.layer === 'plot' && wetness(e));
}
export const setSky = () => {
  const keep = me && { x: me.x, z: me.z };
  drawAll();
  if (keep) Object.assign(me, keep);
  drawMe();
};
export const churchE = () => ents.find((e) => e.layer === 'church');
export const boardE = () => ents.find((e) => e.layer === 'hall');
