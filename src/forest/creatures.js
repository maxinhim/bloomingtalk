import { Group } from 'three';
import { HOUR } from '../../shared/forest.js';
import { seaTap } from './fish.js';
import { addDye, newDye } from './folk.js';
import * as K from './models.js';
import { clamp, CRIT, FLOWERS, mesh, rnd, SHELLS } from './models.js';
import { add, drop, ents } from './scene.js';
import { snd } from './sound.js';
import { away, D, josa, now, pick, S, SHDYE } from './state.js';
import { gain, save } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { bagHop, draw, got, plus, toast } from './ui.js';
import { me, open, walk } from './walk.js';
import * as W from './world.js';

// ── 도감 생물과 조개: 몸이 닿으면 도감에 들어오고 염료를 준다. 바다 생물은 낚시로만 만난다(fish.js) ──
// 조개는 두 자리에 놓이고, 주우면 반나절 뒤에 다시 놓인다
export function spawnShells() {
  if (away) return;
  S.shells.forEach((at, i) => {
    if (now() < at || ents.some((e) => e.layer === 'shell' && e.i === i)) return;
    const a = rnd(.15, 2.95), r = W.edge(a) * .935, k = pick(Object.keys(SHELLS)), o = mesh(K.shell(SHELLS[k][1]));
    o.rotation.y = rnd(6);
    add({ layer: 'shell', i, k, sc: .85, x: Math.cos(a) * r, z: Math.sin(a) * r, y: -.13, h: 0, r: .5, touch: .42, o, act: () => {} });
  });
}
// 여섯 시간에 한 마리쯤 찾아오고, 숲에는 많아야 두 마리(숲을 넓히면 세 마리)가 머문다
const critMax = () => S.land > 1 ? 3 : 2;
const critGap = () => rnd(5, 7) * HOUR;
const alive = () => ents.filter((e) => e.layer === 'crit' && !e.gone);
export const critLive = () => alive().filter((e) => !CRIT[e.k].sea);
const seaLive = () => alive().filter((e) => CRIT[e.k].sea);
const seaMax = () => S.land > 1 ? 2 : 1;
const seaGap = () => rnd(8, 12) * HOUR;
export function critStart() {
  if (away) return;
  const ks = S.live.filter((k) => CRIT[k] && (!CRIT[k].night || S.sky === 'night'));
  S.live = [];
  ks.forEach((k) => spawnCrit(k));
  critTime();
}
export function critTime() {
  const t = now();
  if (!S.critAt) S.critAt = t;
  if (t - S.critAt > 12 * HOUR) S.critAt = t - 7 * HOUR;
  while (t >= S.critAt) {
    S.critAt += critGap();
    if (critLive().length < critMax()) spawnCrit();
  }
  if (!S.seaAt) S.seaAt = t + 2 * HOUR;
  if (t - S.seaAt > 20 * HOUR) S.seaAt = t - HOUR;
  while (t >= S.seaAt) {
    S.seaAt += seaGap();
    if (S.step > 3 && seaLive().length < seaMax()) spawnCrit(null, null, 1);
  }
}
const critOff = (e) => {
  S.live = S.live.filter((k) => k !== e.k);
  save();
};
const spot = () => {
  for (let i = 0; i < 30; i++) {
    const a = rnd(6.283), r = W.edge(a) * Math.sqrt(rnd(.06, .72)), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 1.25 || Math.hypot(x - me.x, z - me.z) < 1.6 || ents.some((e) => e.solid && Math.hypot(x - e.x, z - e.z) < e.solid + .35)) continue;
    return { x, z };
  }
  return { x: -2.4, z: 2.2 };
};
// 물고기는 먼바다를 돌아다니다가 이따금 모래밭 바로 앞까지 온다. 누르면 바다를 누른 것과 같다
const shore = (a, d = .4) => {
  const r = W.edge(a) + d;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
};
// 아직 못 만난 생물이 더 자주 나온다. 같은 생물은 한꺼번에 둘이 나오지 않는다
export function spawnCrit(k, near, sea = 0) {
  if (away) return;
  const on = alive(), pool = Object.keys(CRIT).filter((q) => !!CRIT[q].sea === !!sea && !on.some((e) => e.k === q) && (!CRIT[q].night || S.sky === 'night'));
  k ??= pick(pool.flatMap((q) => S.book.bug[q] ? [q] : [q, q, q]));
  if (!k) return;
  const c = CRIT[k], swim = c.how === 'swim', fly = c.how === 'fly', ang = rnd(.5, 2.6), p = swim ? shore(ang, 2) : near ?? spot(), o = new Group(), m = K.crit(k);
  o.add(m);
  m.scale.setScalar(c.sea ? k === 'whale' ? .8 : .88 : c.ref ? .8 : fly && !c.fast ? 1.05 : 1);
  const e = add({
    layer: 'crit',
    k,
    how: c.how,
    ang,
    dir: rnd() < .5 ? 1 : -1,
    x: p.x,
    z: p.z,
    y: swim ? -.3 : fly ? .8 : 0,
    h: fly ? 0 : k === 'camel' ? .55 : c.ref ? .32 : .1,
    r: swim ? .7 : .5,
    touch: swim ? 0 : c.ref && c.how === 'walk' ? .66 : c.ref ? .55 : .5,
    o,
    m,
    seed: rnd(100),
    a: rnd(6),
    w: 0,
    to: null,
    wait: rnd(2),
    t: 0,
    life: rnd(10, 16) * HOUR / 1000,
    ...(swim && { dep: 2, far: 1, pt: rnd(4, 8), calm: /seahorse|turtle|octopus|jelly|squid|crab|ray|moray|sunfish/.test(k), now: 1 }),
    act: () => swim && seaTap(e.x, e.z),
  });
  o.scale.setScalar(.01);
  S.live.push(k);
  save();
  return e;
}
export function meet(e) {
  if (e.gone || away) return;
  const g = e.layer === 'shell' ? 'shell' : 'bug',
    o = g === 'shell' ? SHELLS[e.k] : null,
    name = o ? o[0] : CRIT[e.k].name,
    c = o ? SHDYE[e.k] : CRIT[e.k].c,
    neu = !S.book[g][e.k];
  e.gone = 1;
  e.t = 0;
  if (me.chase === e) {
    me.chase = null;
    me.to = null;
  }
  S.book[g][e.k] = (S.book[g][e.k] || 0) + 1;
  if (neu) S.fresh.push(e.k);
  addDye(c);
  bagHop();
  W.burst(e.x, (e.y || 0) + .5, e.z, { n: neu ? 22 : 11, c: [FLOWERS[c][1], '#fff', '#ffe27a'], up: 3 });
  W.love(e.x, (e.y || 0) + .8, e.z, neu ? 5 : 2);
  snd[neu ? 'yay' : 'pop']();
  me.lift = .5;
  const what = `${FLOWERS[c][0]} 염료 한 병`;
  toast(
    neu ? `${josa(name, '이', '가')} 도감에 들어왔어요<br><b>${what}</b>을 얻었어요` : `${name}에게서 <b>${what}</b>을 얻었어요`.replace('조개에게서', '조개에서'),
    o ? th.shell(e.k) : th.crit(e.k),
  );
  if (o) {
    drop(e);
    S.shells[e.i] = now() + 12 * HOUR;
  } else { critOff(e); }
  save();
  draw();
}
// 하루에 한 번쯤 바람을 타고 지나간다
export function balloon() {
  if (ents.some((e) => e.layer === 'balloon')) return;
  const e = add({
    layer: 'balloon',
    x: me.x - 7,
    z: me.z - .5,
    y: 1.7,
    h: 2.3,
    r: .8,
    near: 1.2,
    o: mesh(K.balloon()),
    float: 1,
    act: () => {
      const s = newDye();
      W.burst(e.x, 2.5, e.z, { n: 16, c: ['#ff7f8e', '#fff', '#ffd66b'] });
      drop(e);
      addDye(s, 2);
      S.balAt = now() + 20 * HOUR;
      snd.yay();
      got(th.dye(s), FLOWERS[s][0] + ' 염료 2병', '풍선에 실려 온 깜짝 선물이에요', [['좋아요', 'close']], plus(gain('balloon')));
      draw();
      save();
    },
  });
}
export const nearCrit = () => critLive().sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
// ── 매 순간 ──
const turn = (e, a, dt, k) => {
  e.a += (((a - e.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * k);
};
// 생물의 움직임: 날고, 걷고, 기고, 뛴다. 때가 되면 떠나고 다른 생물이 다른 곳에 나타난다
export function critStep(e, dt, t, q) {
  const m = e.m, s = e.seed;
  e.t += dt;
  if (e.gone) {
    const k = clamp(e.t / .9);
    e.y = (e.y || 0) + dt * (1.2 + k * 3);
    e.o.rotation.y += dt * 9;
    e.o.scale.setScalar(Math.max(.01, 1.12 * (1 - k * k)));
    e.o.position.set(e.x, e.y, e.z);
    if (m.l) m.l.rotation.z = -Math.sin(t * 26), m.r.rotation.z = Math.sin(t * 26);
    if (m.wl) m.wl.rotation.z = -Math.sin(t * 24) * .8, m.wr.rotation.z = Math.sin(t * 24) * .8;
    if (k >= 1) drop(e);
    return;
  }
  if (!ui.mode && !ui.sheet && e.t > .5 && Math.hypot(me.x - e.x, me.z - e.z) < e.touch) return meet(e);
  const out = e.t > e.life && me.chase !== e && S.step > 3, k = out ? 1 - clamp((e.t - e.life) / .8) : clamp(e.t / .6);
  if (out && k <= 0) {
    drop(e);
    critOff(e);
    return;
  }
  let lift = 0, flap = 0;
  if (e.how === 'swim') { // 먼바다를 돌다가 물가로 다가온다
    if ((e.pt -= dt) < 0) {
      e.far = e.far ? 0 : 1;
      e.pt = e.far ? rnd(9, 16) : rnd(11, 16);
      if (!e.far) W.burst(e.x, -.15, e.z, { n: 8, c: ['#fff', '#cdeffb'], up: 1.6, sp: .9, size: .06 });
    }
    const want = e.far ? 1.9 + Math.sin(t * .35 + s) * .35 : .36, was = e.dep;
    e.dep += clamp(want - e.dep, -dt * .55, dt * .55);
    const vd = (e.dep - was) / Math.max(dt, .001);
    e.ang += e.dir * dt * (e.far ? .075 : .045);
    if (e.ang < .35 || e.ang > 2.8) e.dir = e.ang < .35 ? 1 : -1;
    const g = shore(e.ang, e.dep), vt = e.dir * (e.far ? .55 : .32);
    e.x = g.x;
    e.z = g.z;
    turn(e, Math.atan2(-Math.sin(e.ang) * vt + Math.cos(e.ang) * vd, Math.cos(e.ang) * vt + Math.sin(e.ang) * vd), dt, 3);
    if (rnd() < dt * 1.6) W.burst(e.x, -.2, e.z, { n: 1, c: ['#e9fbff'], up: .5, sp: .5, size: .05, life: .6, g: 1 });
    e.hop = e.calm ? 9 : (e.hop ?? rnd(2, 5)) - dt;
    const p = e.hop < 0 ? -e.hop / 1.15 : 0;
    if (p >= 1) {
      e.hop = rnd(5, 9);
      e.up = 0;
      W.burst(e.x, -.15, e.z, { n: 12, c: ['#fff', '#cdeffb'], up: 2.4, sp: 1.1, size: .07 });
    } else if (p && !e.up) {
      e.up = 1;
      W.burst(e.x, -.15, e.z, { n: 9, c: ['#fff', '#cdeffb'], up: 2.1, sp: .9, size: .06 });
    }
    e.y = -.33 + Math.sin(t * 1.5 + s) * .03 + Math.sin(Math.PI * p) * .75;
    m.rotation.x = p ? -Math.cos(Math.PI * p) * .75 : Math.sin(t * 1.5 + s) * .05;
    m.rotation.y = e.calm ? 0 : Math.sin(t * (e.far ? 5 : 7) + s) * .13;
  } else if (e.how === 'fly') { // 꽃 사이를 팔랑팔랑
    if (!e.to || Math.hypot(e.to.x - e.x, e.to.z - e.z) < .3) {
      const f = rnd() < .5 && D.items.filter((i) => i.t === 'flower'), i = f && f.length && pick(f);
      e.to = i ? { x: i.x, z: i.z } : spot();
    }
    const dx = e.to.x - e.x, dz = e.to.z - e.z, d = Math.hypot(dx, dz) || 1, fast = CRIT[e.k].fast, v = (fast ? .9 : .55) * (.6 + .4 * Math.sin(t * 1.7 + s));
    e.x += (dx / d * v + Math.cos(t * 2.3 + s) * .35) * dt;
    e.z += (dz / d * v + Math.sin(t * 1.9 + s) * .35) * dt;
    turn(e, Math.atan2(dx, dz), dt, 2.2);
    e.y = .7 + Math.sin(t * 2.6 + s) * .15;
    flap = Math.sin(t * (fast ? 44 : 15) + s);
    m.l.rotation.z = -flap * (fast ? .4 : .95);
    m.r.rotation.z = -m.l.rotation.z;
    m.rotation.x = fast ? 0 : .3;
    m.halo?.scale.setScalar(1 + Math.sin(t * 2.4 + s) * .18);
  } else {
    const bird = e.how === 'bird', hop = e.how === 'hop', sp = e.how === 'crawl' ? .32 : hop ? .95 : bird ? 1.7 : .85, near = Math.hypot(me.x - e.x, me.z - e.z) < 1.9;
    if (!e.to && (e.wait -= dt) < 0) {
      const a = rnd(6.283), r = e.how === 'crawl' ? rnd(.5, 1.2) : hop ? rnd(.5, .9) : rnd(1.2, 2.6), g = open(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r);
      e.to = W.inland(g.x, g.z) < .86 ? { ...g, r: .1 } : { ...spot(), r: .1 };
      e.wait = hop ? rnd(.7, 2) : rnd(1.6, 4.5);
      e.jd = 0;
    }
    const was = e.to && Math.hypot(e.to.x - e.x, e.to.z - e.z);
    if (bird || hop) {
      if (e.to) {
        e.jd = Math.max(e.jd || 0, was);
        const p = 1 - was / (e.jd || 1);
        lift = Math.sin(Math.PI * clamp(p)) * (bird ? .95 : .42);
      }
      e.free2 = 1;
      if (e.to) {
        const dx = e.to.x - e.x, dz = e.to.z - e.z, d = Math.hypot(dx, dz), st = Math.min(d, sp * dt);
        turn(e, Math.atan2(dx, dz), dt, 9);
        e.x += dx / (d || 1) * st;
        e.z += dz / (d || 1) * st;
        if (d < .08) e.to = null;
      }
    } else { walk(e, dt, sp); }
    if (!e.to && near) turn(e, Math.atan2(me.x - e.x, me.z - e.z), dt, 4);
    else if (!e.to && CRIT[e.k].ref) front(e, dt);
    e.y = lift + (e.how === 'walk' ? e.w * Math.abs(Math.sin(t * 8 + s)) * .08 : 0);
    if (m.wl) {
      const f = e.to ? Math.sin(t * 20) * .75 : -1.12;
      m.wl.rotation.z = -f * (e.to ? 1 : -1) * (e.to ? 1 : 1);
      m.wr.rotation.z = -m.wl.rotation.z;
    }
    if (m.head) {
      m.head.rotation.z = Math.sin(t * 1.5 + s) * .06;
      m.head.rotation.x = bird ? (e.to ? 0 : Math.max(0, Math.sin(t * 3 + s)) ** 8 * .7) : Math.max(0, Math.sin(t * .45 + s)) ** 6 * .45;
      m.head.position.y = m.hy + Math.sin(t * 2.1 + s) * .012;
    }
    if (e.how === 'crawl') m.rotation.z = e.w * Math.sin(t * 14) * .06;
  }
  e.o.rotation.y = e.a;
  e.o.position.set(e.x, e.y, e.z);
  const z = Math.max(.01, k * (2 - k));
  e.o.scale.set(z * (1 - q * .5), z * (1 + q), z * (1 - q * .5));
}
export const front = (e, dt) => {
  if (e.w) return e.face = rnd(-.75, .75);
  e.a += ((((e.face ?? 0) - e.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 2.5);
};
