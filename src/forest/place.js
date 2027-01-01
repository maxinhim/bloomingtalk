import { HOUR, priceOf } from '../../shared/forest.js';
import { $ } from './dom.js';
import { tintCard } from './dye.js';
import { blocked, drawFences, drawGrass, drawItem, gk } from './forest.js';
import { btn } from './html.js';
import * as K from './models.js';
import { DECO, FLOWERS, mesh } from './models.js';
import { canSit, sitOn } from './play.js';
import { ents, poke, scene, Z } from './scene.js';
import { snd } from './sound.js';
import { away, gaveToday, now, S } from './state.js';
import { save } from './sync.js';
import { cells, decoMesh, nameOf, th, wide } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, closeCard, closeSheet, draw, pay, toast, top, view } from './ui.js';
import { me } from './walk.js';
import * as W from './world.js';
import { GR, PATHS } from './world.js';

// ── 장식 ──
export const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function plantFlower(c, x, z) {
  const i = { id: Date.now() + Math.random(), t: 'flower', c, x, z, r: 0 };
  S.items.push(i);
  const e = drawItem(i);
  poke(e, 9);
  W.burst(x, .6, z, { n: 14, c: [FLOWERS[c][1], '#fff', '#ffe27a'] });
  S.book.flower[c] = (S.book.flower[c] || 0) + 1;
}
export function itemTap(i) {
  const e = ents.find((e) => e.item === i), d = DECO[i.t];
  poke(e, 5);
  if (i.t === 'bell') {
    snd.bell();
    e.shake = .5;
    if (away) return;
  } else { snd.pop(); }
  if (i.t === 'fountain' || i.t === 'pond') W.burst(i.x, .9, i.z, { n: 16, c: ['#9be2f2', '#fff'], up: 2.6, sp: 1 });
  if (away) {
    if (canSit(i)) return sitOn(i);
    if (i.t !== 'flower' || i.c === 'white') return;
    const from = gaveToday();
    if (from.includes(away.id)) return toast('염료는 한 사람에게 하루에 한 병만 얻을 수 있어요');
    if (from.length > 2) return toast('이웃에게 얻는 염료는 하루에 세 병까지예요');
    return card(top(th.dye(i.c), `${FLOWERS[i.c][0]} 염료`, `${away.name}님이 나눠 줘요`) + `<div class="btns">${btn('한 병 얻기', 'take', i.c)}</div>`, 'take');
  }
  tintCard({ k: 'item', i });
}
// ── 놓기와 그리기 ──
export function placing(o) {
  closeCard();
  closeSheet();
  ui.mode = 'put';
  const s = o.item ?? {};
  let x = o.item?.x, z = o.item?.z;
  const w = wide(o.t) === 2 ? .5 : 0;
  if (x === undefined) {
    outer: for (let r = 0; r < 9; r++) {
      for (let a = -r; a <= r; a++) {
        for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const X0 = (Math.round(me.x / GR) + a + w) * GR, Z0 = (Math.round(me.z / GR) + 1 + b + w) * GR;
          if (okAt(o.t, X0, Z0)) {
            x = X0;
            z = Z0;
            break outer;
          }
        }
      }
    }
  }
  ui.draft = { ...o, x: x ?? w * GR, z: z ?? w * GR, r: s.r ?? 0 };
  const g = decoMesh(ui.draft);
  g.scale.setScalar(Z.item);
  ui.draft.o = g;
  ui.draft.ring = mesh([[K.RB(wide(o.t) * .98, .03, wide(o.t) * .98, .014), '#fff', [0, .03, 0], , , 0]], ringM());
  g.add(ui.draft.ring);
  scene.add(g);
  draftMove(ui.draft.x, ui.draft.z);
  draftBar();
  view();
}
let ringMt;
const ringM = () => ringMt ??= K.mat({ transparent: true, opacity: .6, depthWrite: false });
const okAt = (t, x, z) => cells({ t, x, z }).every(([a, b]) => !blocked(a, b));
export function draftMove(x, z) {
  const w = wide(ui.draft.t) === 2 ? .5 : 0;
  ui.draft.x = (Math.round(x / GR - w) + w) * GR;
  ui.draft.z = (Math.round(z / GR - w) + w) * GR;
  ui.draft.ok = okAt(ui.draft.t, ui.draft.x, ui.draft.z);
  ui.draft.o.position.set(ui.draft.x, .08, ui.draft.z);
  ui.draft.o.rotation.y = ui.draft.r * Math.PI / 2;
  ringMt.color.set(ui.draft.ok ? '#8be36b' : '#ff6b6b');
  $('[data-a=drop]')?.classList.toggle('off', !ui.draft.ok);
}
// 놓을 때 치를 값. 옮기는 것과 가지고 있던 것은 거저 놓는다
const billOf = (d) => d.item || d.stock ? null : d.t === 'flower' ? ['seed', 'flower'] : ['deco', d.t];
const draftBar = () => {
  const b = billOf(ui.draft);
  card(
    `<div class="top"><div class="tt"><b>${nameOf(ui.draft)}</b><small>땅을 눌러 자리를 고르세요</small></div></div><div class="btns">${
      ui.draft.t === 'flower' ? '' : btn('돌리기', 'turn', '', 'lite sq')
    }${btn('놓기', 'drop', '', ui.draft.ok ? '' : 'off', b && priceOf(...b))}${btn(ui.draft.placed ? '다 했어요' : '그만두기', 'undraft', '', 'lite sq')}</div>`,
    'draft',
  );
};
export function undraft() {
  if (!ui.draft) return;
  scene.remove(ui.draft.o);
  if (ui.draft.item) {
    S.items.push(ui.draft.item);
    drawItem(ui.draft.item);
  }
  ui.draft = null;
  ui.mode = null;
  closeCard();
  view();
  draw();
}
export function dropIt() {
  if (!ui.draft.ok) return snd.bonk(), toast('여기에는 놓을 수 없어요');
  const d = ui.draft;
  if (d.item) {
    Object.assign(d.item, { x: d.x, z: d.z, r: d.r });
    S.items.push(d.item);
    scene.remove(d.o);
    poke(drawItem(d.item), 7);
    ui.draft = null;
    ui.mode = null;
    closeCard();
    snd.pop();
    view();
    draw();
    return save();
  }
  if (d.t === 'flower') {
    if (!pay(billOf(d))) return;
    plantFlower(d.c, d.x, d.z);
    snd.pop();
    d.placed = 1;
    const s = AROUND.map(([a, b]) => [d.x + a * GR, d.z + b * GR]).find(([x, z]) => okAt('flower', x, z));
    if (s) draftMove(...s);
    else d.ok = false;
    draftBar();
    draw();
    return save();
  }
  if (d.stock) S.stock[d.t]--;
  else if (!pay(billOf(d))) return;
  const i = { id: Date.now(), t: d.t, x: d.x, z: d.z, r: d.r };
  S.items.push(i);
  scene.remove(d.o);
  poke(drawItem(i), 9);
  W.burst(i.x, .7, i.z, { n: 16 });
  snd.yay();
  if (S.step === 6) {
    S.step = 7;
    S.guest.done = now() + HOUR;
  }
  ui.draft = null;
  ui.mode = null;
  closeCard();
  view();
  drawGrass();
  draw();
  save();
}
export function brush(x, z) {
  const k = gk(x, z);
  [x, z] = k.split(',').map((v) => v * GR);
  if (W.inland(x, z) > .86 || Math.hypot(x, z) < .86) return;
  const P = S.paths, F = S.fences;
  if (ui.brush === 'erase') {
    if (P[k]) {
      delete P[k];
      delete S.paint['path:' + k];
      ui.brushDirty = 1;
    }
    if (F[k]) {
      delete F[k];
      delete S.paint['fence:' + k];
      drawFences();
    }
    return;
  }
  const near = (t, M) => {
    const [a, b] = k.split(',').map(Number);
    for (const [q, w] of AROUND.slice(0, 4)) {
      const n = (a + q) + ',' + (b + w);
      if (M[n] === ui.brush || t === 'fence' && M[n]) {
        const c = S.paint[t + ':' + n];
        c ? S.paint[t + ':' + k] = c : delete S.paint[t + ':' + k];
        return;
      }
    }
    delete S.paint[t + ':' + k];
  };
  if (ui.brush === 'fence') {
    if (F[k] || blocked(x, z)) return;
    F[k] = 1;
    near('fence', F);
    drawFences();
    snd.tap();
    return save();
  }
  if (P[k] === ui.brush) return;
  P[k] = ui.brush;
  near('path', P);
  ui.brushDirty = 1;
  snd.step();
  save();
}
export const brushBar = () =>
  card(
    `<div class="top"><div class="tt"><b>${ui.brush === 'erase' ? '지우개' : ui.brush === 'fence' ? '울타리' : PATHS[ui.brush][0]}</b><small>땅을 손가락으로 문질러 ${
      ui.brush === 'erase' ? '지우세요' : '그리세요'
    }</small></div></div><div class="btns">${btn(ui.brush === 'erase' ? '다시 그리기' : '지우개', 'erase', '', 'lite')}${btn('다 했어요', 'unbrush')}</div>`,
    'brush',
  );
