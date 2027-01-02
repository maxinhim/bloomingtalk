import { A } from './actions.js';
import { dropPeeled } from './board.js';
import { carry, holding, idOf, lift, putDown, unlift } from './carry.js';
import { $ } from './dom.js';
import { aimAt, dyeTap, entOf, tapAny, tintCard } from './dye.js';
import { throneTap } from './forest.js';
import { clamp } from './models.js';
import { brush, draftMove } from './place.js';
import { ents, LAND, poke, SEAT } from './scene.js';
import { snd } from './sound.js';
import { away, D } from './state.js';
import { push } from './sync.js';
import { ui } from './ui-state.js';
import { closeCard, closeSheet } from './ui.js';
import { goTo, me } from './walk.js';
import * as W from './world.js';

// ── 땅을 누르기 ──
export const cv = $('#c');
const at = (e) => {
  const r = cv.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
const pts = new Map();
let press = null;
let pinch = 0;
export const approach = (e) => {
  closeCard();
  if (ui.sheet) closeSheet();
  me.chase = null;
  if (e.touch) {
    me.chase = e;
    poke(e, 2);
    return goTo(e.x, e.z, .05);
  }
  poke(e, 2);
  if (e.now) return e.act();
  goTo(e.stand?.[0] ?? e.x, e.stand?.[1] ?? e.z, e.stand ? .12 : e.near, () => !e.dead && e.act());
  if (e.pet || e.person) e.wait = 6, e.to = null;
};
const inBox = (e, sx, sy) =>
  e.box?.some(([a, b, c, d, z]) => {
    const p = W.toScreen(e.x + a, d, e.z + z), q = W.toScreen(e.x + b, c, e.z + z);
    return sx > p[0] && sx < q[0] && sy > p[1] && sy < q[1];
  });
export function hit(sx, sy, ok) {
  const bld = ents.find((e) => inBox(e, sx, sy));
  if (bld && (!ok || ok(bld))) {
    const o = hit0(sx, sy, (e) => e !== bld && e.z > bld.z && (!ok || ok(e)));
    return o && o[1] < .55 ? o[0] : bld;
  }
  return hit0(sx, sy, ok)?.[0] ?? null;
}
function hit0(sx, sy, ok) {
  let best = null, bd = 1;
  const u = W.unit(), seat = onThrone(sx, sy, W.toGround(sx, sy) ?? [9, 9]);
  for (const e of ents) {
    if (ok && !ok(e)) continue;
    if (e.free || !e.act || e.gone || e.going || (seat && (e.z < SEAT || e.how === 'fly'))) continue;
    const [x, y] = W.toScreen(e.x, (e.y || 0) + (e.h ?? 0), e.z),
      d = Math.hypot(sx - x, (sy - y) * (e.h > 1 ? .72 : 1)) / Math.max(e.layer === 'crit' ? 30 : e.tiny ? 17 : 24, e.r * u) + (e.tiny ? .12 : 0);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best && [best, bd];
}
export const onThrone = (x, y, g) => {
  if (Math.hypot(...g) < SEAT) return true;
  const a = W.toScreen(0, 1.37, -.22), b = W.toScreen(0, .22, 0);
  return Math.abs(x - a[0]) < W.unit() * .38 && y > a[1] && y < b[1];
};
cv.addEventListener('pointerdown', (e) => {
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {}
  if (holding()) return; // 들고 있는 동안 닿은 다른 손가락은 모른 척한다
  pts.set(e.pointerId, at(e));
  if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    pinch = Math.hypot(a[0] - b[0], a[1] - b[1]) / W.eye.zoom ** -1;
    press = null;
    return;
  }
  const [x, y] = at(e), g = W.toGround(x, y);
  press = { x, y, t: performance.now(), e: ui.mode ? null : hit(x, y) };
  if (!ui.mode && !ui.sheet && !away) {
    const p = press;
    setTimeout(() => {
      if (press !== p || p.drag || ui.mode || ui.sheet) return;
      const o = hit(x, y, (e) => idOf(e) || e.pid);
      if (o && idOf(o)) return lift(o, x, y);
      const a = aimAt(x, y);
      if (!a) return;
      press = null;
      snd.tap();
      const e = entOf(a);
      if (e) poke(e, 5);
      tintCard(a);
    }, 480);
  }
  if (ui.mode === 'put' && g) draftMove(...g);
  if (ui.mode === 'brush' && g) brush(...g);
});
cv.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, at(e));
  if (pts.size === 2) {
    const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    W.eye.zoom = clamp(W.eye.zoom * (pinch / d) ** .12, .55, 1.25);
    pinch = d * .12 + pinch * .88;
    return;
  }
  if (!press) return;
  const [x, y] = at(e);
  if (holding()) return carry(x, y);
  if (Math.hypot(x - press.x, y - press.y) > 10) press.drag = 1;
  if (!press.drag) return;
  if (ui.sheet === 'look') {
    me.a += (x - (press.lx ?? press.x)) * .014;
    press.lx = x;
    return;
  }
  const g = W.toGround(x, y);
  if (!g) return;
  if (ui.mode === 'put') { draftMove(...g); }
  else if (ui.mode === 'brush') { brush(...g); }
  else if (!ui.sheet) {
    press.e = null;
    closeCard();
    goTo(g[0], g[1], .1);
  }
});
const up = (e) => {
  if (!pts.delete(e.pointerId) && holding()) return;
  const p = press;
  press = null;
  if (holding()) return p && putDown();
  if (p && ui.mode === 'dye' && !p.drag) {
    dyeTap(p.x, p.y);
    return;
  }
  if (!p || ui.mode) return;
  if (ui.sheet === 'look' && p.drag) return;
  if (ui.sheet) return snd.close(), closeSheet();
  if (p.drag) return;
  const [x, y] = [p.x, p.y];
  if (p.e && !p.e.dead) return approach(p.e);
  const g = W.toGround(x, y), far = !g || Math.hypot(...g) > LAND[D.land] * 3 || W.inland(...g) > 1.05;
  if (far && W.cloudAt(x, y)) {
    closeCard();
    return tapAny('cloud');
  }
  if (!g) return;
  closeCard();
  if (onThrone(x, y, g)) {
    me.chase = null;
    const d = Math.hypot(me.x, me.z) || 1;
    throneTap();
    return goTo(d < 1.6 ? me.x : me.x / d * 1.2, d < 1.6 ? me.z : me.z / d * 1.2, .12, () => me.a = Math.atan2(-me.x, -me.z));
  }
  if (W.inland(...g) > 1.02) {
    W.burst(g[0], -.1, g[1], { n: 12, c: ['#fff', '#cdeffb'], up: 1.9, sp: .9, size: .06 });
    snd.water(1);
    me.chase = null;
    return goTo(g[0], g[1], .08);
  }
  if (Math.hypot(g[0] - me.x, g[1] - me.z) < .45) {
    me.wave = 1.2;
    snd.tap();
    return;
  }
  W.burst(g[0], .05, g[1], { n: 5, c: ['#fff'], up: 1, sp: .8, size: .045, life: .4 });
  me.chase = null;
  goTo(g[0], g[1], .08);
};
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', (e) => {
  if (!pts.delete(e.pointerId) && holding()) return;
  press = null;
  unlift();
});
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  W.eye.zoom = clamp(W.eye.zoom * (1 + e.deltaY * .0008), .55, 1.25);
}, { passive: false });
// 화면을 떠날 때는 기다리지 않고 바로 저장한다
export const settleUp = () => {
  dropPeeled();
  unlift();
  push();
};
addEventListener('pagehide', settleUp);
document.addEventListener('visibilitychange', () => document.hidden && settleUp());
export const keys = {};
addEventListener('keydown', (e) => {
  if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
  if (/^Arrow/.test(e.key) && !ui.sheet) keys[e.key] = 1;
  if (e.key === 'Escape') A.back();
});
addEventListener('keyup', (e) => delete keys[e.key]);
