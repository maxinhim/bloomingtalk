import { tintCard } from './dye.js';
import { drawFences, drawGrass, drawItem, fits, redrawSpots, ROOMY, solidOf } from './forest.js';
import * as K from './models.js';
import { clamp, mesh } from './models.js';
import { ringM, ringTo } from './place.js';
import { drawFire, fireFits } from './play.js';
import { drop, ents, PIT, poke, pxz, scene, spotOf } from './scene.js';
import { snd } from './sound.js';
import { D, S } from './state.js';
import { save } from './sync.js';
import { cells, hex, wide } from './thumbs.js';
import { together } from './plots.js';
import { ui } from './ui-state.js';
import { closeCard, draw, toast, view } from './ui.js';
import { goTo, me, rise } from './walk.js';
import * as W from './world.js';
import { GR } from './world.js';

// ── 길게 눌러 옮기기 ──
// 보좌를 뺀 모든 것을 길게 누르면 들리고, 손가락을 따라오다가 떼면 그 자리에 선다
const PID = /^(rock|wood|fence:)/;
// 옮길 수 있는 것이면 그 이름. 소품은 소품 자체다
export const idOf = (e) =>
  e.item ?? (/^(church|hall|must|fire)$/.test(e.layer) ? e.layer : /^(tree|plot)$/.test(e.layer) ? e.layer + e.i : e.layer === 'next' ? 'plot' + S.plots.length : PID.test(e.pid) ? e.pid : null);
// 가지런히 놓이게 소품과 울타리는 길과 같은 칸에, 밭은 밭 반 칸에 맞춘다
const snap = (v, step, from = 0) => Math.round((v - from) / step) * step + from;
const SNAP = {
  item: (x, z, i) => [x, z].map((v) => snap(v, GR, wide(i.t) === 2 ? GR / 2 : 0)),
  fence: (x, z) => [snap(x, GR), snap(z, GR)],
  plot: (x, z) => [snap(x, PIT / 2, pxz(0)[0]), snap(z, PIT / 2, pxz(0)[1])],
};
let h = null; // 들고 있는 것
export function lift(e, x, y) {
  const id = idOf(e), kind = e.item ? 'item' : id.match(/^[a-z]+/)[0], es = kind === 'plot' && e.i !== undefined ? together(e.i).map((i) => ents.find((e) => e.layer === 'plot' && e.i === i)) : [e];
  closeCard();
  if (me.act === 'sit') rise();
  ui.mode = 'lift';
  ui.eyes = { x: W.eye.x / .92, z: (W.eye.z - .2) / .92 };
  const at = W.toScreen(e.x, 0, e.z), w = es.length > 1 ? PIT * 2 : ROOMY[kind] ?? (e.item && wide(e.item.t) === 2 ? GR * 2 : GR);
  h = { e, es, id, kind, ids: es.map(idOf), from: [e.x, e.z], to: [e.x, e.z], x, y, dx: at[0] - x, dy: at[1] - y, ok: true };
  h.ring = mesh([[K.RB(w, .03, w, .014), '#fff', [0, .035, 0], , , 0]], ringM());
  h.ring.castShadow = false;
  scene.add(h.ring);
  if (kind === 'fence') { // 이어진 울타리에서 한 칸만 떼어 든다
    h.post = mesh(K.fence([[0, 0, hex(S.paint[id])]], []));
    h.post.scale.setScalar(GR);
    scene.add(h.post);
    drawFences(id.slice(6));
  }
  navigator.vibrate?.(15);
  snd.pop();
  view();
  follow();
}
export const holding = () => !!h;
export const carry = (x, y) => Object.assign(h, { x, y, moved: h.moved || Math.hypot(x - h.x, y - h.y) > 3 });
// 손가락이 가리키는 땅으로 데려간다
function follow() {
  const g = h.moved && W.toGround(h.x + h.dx, h.y + h.dy);
  if (g) h.to = (SNAP[h.kind] ?? ((x, z) => [snap(x, .05), snap(z, .05)]))(...g, h.id);
  const [dx, dz] = h.shift = [h.to[0] - h.from[0], h.to[1] - h.from[1]];
  h.ok = Math.hypot(dx, dz) < .03 || canPut();
  let x = 0, z = 0;
  for (const e of h.es) {
    e.o.position.set(e.x + dx, (e.y || 0) + .22, e.z + dz);
    x += (e.x + dx) / h.es.length;
    z += (e.z + dz) / h.es.length;
  }
  h.post?.position.set(x, .22, z);
  h.ring.position.set(x, 0, z);
  ringTo(h.ok);
}
function canPut() {
  const [dx, dz] = h.shift, at = (e) => [e.x + dx, e.z + dz];
  if (h.kind === 'fire') return fireFits(...at(h.e));
  const mine = h.kind === 'item'
    ? cells({ t: h.id.t, x: h.to[0], z: h.to[1] }).map((c) => [...c, .34])
    : h.kind === 'fence'
    ? [[...h.to, .34]]
    : h.es.flatMap((e, i) => solidOf(h.ids[i], at(e)));
  return fits(mine, h.ids, h.kind === 'rock');
}
// 손가락이 화면 가장자리에 닿으면 그쪽으로 숲을 밀어 준다
export function carryStep(dt, w, t) {
  if (!h) return;
  const push = (v, a, b) => v < a ? -1 : v > b ? 1 : 0;
  if (h.moved) {
    ui.eyes.x = clamp(ui.eyes.x + push(h.x, 46, w - 46) * dt * 4, -W.world.r, W.world.r);
    ui.eyes.z = clamp(ui.eyes.z + push(h.y, 110, t - 90) * dt * 4, -W.world.r, W.world.r);
  }
  follow();
}
function rest() {
  const was = h, eyes = ui.eyes;
  scene.remove(h.ring);
  if (h.post) scene.remove(h.post);
  for (const e of h.es) e.o.position.set(e.x, e.y || 0, e.z);
  h = null;
  ui.mode = null;
  setTimeout(() => ui.eyes === eyes && (ui.eyes = null), 700); // 놓은 자리를 잠깐 보여 준다
  view();
  return was;
}
// 제자리로 돌려놓는다
export function unlift() {
  if (!h) return;
  if (rest().kind === 'fence') drawFences();
  draw();
}
export function putDown() {
  const { e, es, id, ids, kind, ok, to, shift: [dx, dz] } = h;
  if (Math.hypot(dx, dz) < .03) { // 길게 눌렀다가 그대로 떼면 카드를 연다
    unlift();
    if (kind !== 'fire' && e.layer !== 'next') tintCard(e.item ? { k: 'item', i: e.item } : kind === 'tree' ? { k: 'tree', i: e.i } : /^(must|church|hall)$/.test(kind) ? { k: kind } : { k: 'any', id });
    return;
  }
  if (!ok) {
    unlift();
    snd.bonk();
    return toast('여기에는 놓을 수 없어요');
  }
  rest();
  if (kind === 'item') {
    [id.x, id.z] = to;
    drop(e);
    drawItem(id);
    drawGrass();
  } else if (kind === 'fence') {
    const was = id.slice(6), k = to.map((v) => Math.round(v / GR)).join();
    for (const [o, a, b] of [[S.fences, was, k], [S.paint, id, 'fence:' + k]]) {
      const v = o[a];
      delete o[a];
      v ? o[b] = v : delete o[b];
    }
    drawFences();
    drawGrass();
  } else {
    es.forEach((e, i) => S.spots[ids[i]] = [e.x + dx, e.z + dz].map((v) => +v.toFixed(3)));
    kind === 'fire' ? drawFire() : redrawSpots(ids);
  }
  const [x, z] = to, now = ents.find((e) => idOf(e) === (kind === 'fence' ? 'fence:' + to.map((v) => Math.round(v / GR)).join() : id));
  if (now) {
    poke(now, 7);
    const r = (now.solid || 0) + .3, d = Math.hypot(me.x - x, me.z - z); // 내가 선 자리에 놓았으면 비켜 선다
    if (now.solid && d < r) goTo(x, z + r + .2, .1);
  }
  W.burst(x, .15, z + .3, { n: 10, c: ['#fff', '#e8dcc4'], up: 1.2, sp: 1.2, size: .07, life: .6 });
  snd.pop();
  draw();
  save();
}
