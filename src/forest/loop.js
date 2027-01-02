import { FULL } from '../../shared/forest.js';
import { carryStep } from './carry.js';
import { firstDye, rainFall } from './chapel.js';
import { balloon, critStep, critTime, front, meet, spawnShells } from './creatures.js';
import { $, app, cardEl, sheetEl, tags } from './dom.js';
import { fitTags } from './dress.js';
import { entOf } from './dye.js';
import { fishStep, fishTogether } from './fish.js';
import { arrivals } from './folk.js';
import { doorM, mustMark, rest, SEATM, wetness } from './forest.js';
import { goal } from './goal.js';
import { host } from './host.js';
import { lifted, liveStep, liveTags, peerStep } from './live.js';
import * as K from './models.js';
import { clamp, DECO, mesh, rnd } from './models.js';
import { fireLight } from './play.js';
import { lefts, restCard, settle } from './plots.js';
import { drop, ents, poke, scene, spotOf, Z } from './scene.js';
import { snd } from './sound.js';
import { away, D, now, pick, S } from './state.js';
import { cv, keys } from './touch.js';
import { tourStep } from './tour.js';
import { ui } from './ui-state.js';
import { draw, still } from './ui.js';
import { goTo, me, pose, roomy, walk } from './walk.js';
import * as W from './world.js';

let beat = 0;
let tick = 0;
let last = 0;
let stepT = 0;
let zoomW = 1;
let mark;
let held = false;
let raf;
export const stop = () => cancelAnimationFrame(raf);
export function frame(ms) {
  raf = requestAnimationFrame(frame);
  if (ui.typing && ms - last * 1000 < 30) return; // 말을 치는 동안에는 자판이 먼저 움직이게 반만 그린다
  const t = ms / 1000, dt = Math.min(.05, t - last || .016);
  last = t;
  const kx = (keys.ArrowRight || 0) - (keys.ArrowLeft || 0), kz = (keys.ArrowDown || 0) - (keys.ArrowUp || 0);
  if ((kx || kz) && !ui.mode) me.chase = null, goTo(me.x + kx * .6, me.z + kz * .6, .1);
  if (me.chase) {
    const c = me.chase;
    if (c.dead || c.gone) me.chase = null, me.to = null;
    else me.to = { x: c.x, z: c.z, r: .05 };
  }
  walk(me, dt, me.act === 'hand' ? 4.4 : 3.5);
  liveStep(dt);
  pose(me.o, me, t, dt);
  fishStep(dt, t);
  fishTogether(dt, t);
  if (me.w > .5 && (stepT -= dt) < 0) {
    stepT = .24;
    snd.step();
    W.burst(me.x, .03, me.z, { n: 2, c: ['#fff8e6'], up: .5, sp: .3, size: .04, life: .35 });
  }
  // 옷을 고를 때는 둘레를 비우고 둥근 단 위에 세운다
  const dress = ui.sheet === 'look', quiet = ui.mode === 'tour'; // 설명하는 동안에는 가리는 것이 없게 인물과 생물이 비켜 준다
  if (dress && !ui.stage) {
    ui.stage = mesh([[K.C(1, 1.04), '#fffaf0', [0, .0, 0], [.78, .09, .78], , .1], [K.TO(.05), '#dba544', [0, .045, 0], [.74, .74, .6], [1.571, 0, 0], 0]]);
    scene.add(ui.stage);
  }
  if (ui.stage) {
    ui.stage.visible = dress;
    ui.stage.position.set(me.x, .02, me.z);
  }
  for (const e of ents) {
    if (!/^(tree|must|woods|grass)$/.test(e.layer)) e.o.visible = !dress && !(quiet && (e.pet || e.layer === 'crit'));
    if (e.free) continue;
    e.sv += (-e.sq * 210 - e.sv * 13) * dt;
    e.sq += e.sv * dt;
    const q = clamp(e.sq, -.45, .45);
    if (e.layer === 'crit') {
      critStep(e, dt, t, q);
      continue;
    }
    if (e.layer === 'shell' && !ui.mode && !ui.sheet && Math.hypot(me.x - e.x, me.z - e.z) < e.touch) {
      meet(e);
      continue;
    }
    if (e.live) {
      peerStep(e, dt, t);
      e.o.scale.set(1 - q * .5, 1 + q, 1 - q * .5);
      continue;
    }
    if (e.pet) {
      if (ui.mode === 'dye' && !e.going) {
        e.to = null;
        e.wait = 2;
      } // 염료를 고르면 물들이기 쉽게 멈춰 선다
      {
        e.joy = Math.max(0, (e.joy || 0) - dt);
        if (!e.to && !e.going && !e.joy && (e.wait -= dt) < 0) {
          const s = rnd() < .4 && D.items.filter((i) => DECO[i.t] && (DECO[i.t].sit || DECO[i.t].smoke || i.t === 'pond')), i = s && s.length && pick(s);
          e.to = i ? { x: i.x + rnd(-.3, .3), z: i.z + .9, r: .3 } : roomy(e);
          e.wait = rnd(3, 8);
        }
        walk(e, dt, e.sp || 1.35);
        if (!e.to && !e.going) e.sp = 0;
        e.y = e.joy ? Math.abs(Math.sin(t * 9)) * .45 : 0;
        if (!e.w && !ui.card && Math.hypot(me.x - e.x, me.z - e.z) < 1.7) {
          let d = ((Math.atan2(me.x - e.x, me.z - e.z) - e.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          e.a += d * dt * 4;
        } else { front(e, dt); }
      }
      const yaw = e.a;
      e.a += e.joy ? Math.sin(t * 9) * .5 : 0;
      pose(e.o, e, t, dt);
      e.a = yaw;
      e.o.scale.set(1 - q * .5, 1 + q, 1 - q * .5);
      continue;
    }
    if (e.person) {
      if (!e.to && !away && ((e.wait -= dt) < 0 || !ui.card && Math.hypot(me.x - e.x, me.z - e.z) < .62)) {
        e.to = roomy(e);
        e.wait = rnd(4, 9);
      }
      walk(e, dt, 1.7);
      if (!e.w && Math.hypot(me.x - e.x, me.z - e.z) < 2.5) e.a = Math.atan2(me.x - e.x, me.z - e.z);
      pose(e.o, e, t, dt);
      continue;
    }
    if (e.float) {
      e.x += dt * .55;
      e.y = 1.7 + Math.sin(t * 1.2) * .15;
      e.o.position.set(e.x, e.y, e.z);
      e.o.rotation.z = Math.sin(t * 1.2) * .07;
      if (e.x > me.x + 9) drop(e);
      continue;
    }
    e.shake = Math.max(0, (e.shake || 0) - dt);
    e.o.rotation.z = e.shake ? Math.sin(t * 38) * .07 * e.shake : 0;
    if (e.c) { // 심은 것은 늘 조금씩 흔들린다. 씨앗은 가끔 폴짝 뛴다
      const p = D.plots[e.i];
      if (!p) continue;
      const n = p.s, s = t * 2.1 + e.i * 1.3;
      if (n === 0) {
        const h = (t * .55 + e.i * .37) % 1, j = h > .72 ? Math.sin((h - .72) / .28 * Math.PI) : 0;
        e.c.rotation.z = Math.sin(t * 5 + e.i) * .13 * (1 - j);
        e.c.position.y = .1 + j * .16;
        e.c.scale.set(1 - j * .06 - q * .6, 1 + j * .1 + q, 1 - j * .06 - q * .6);
      } else {
        const r = n >= FULL ? 1.7 : 1;
        e.c.rotation.z = Math.sin(s * r) * .045 * r;
        e.c.rotation.x = Math.cos(s * .8) * .025;
        const b = n >= FULL ? Math.abs(Math.sin(t * 2.6 + e.i)) * .05 : 0;
        e.c.scale.set(1 - q * .55 - b * .3, 1 + q + b, 1 - q * .55 - b * .3);
      }
      if (n >= FULL && rnd() < dt * 1.3) W.burst(e.x + rnd(-.3, .3), rnd(.5, 1.1), e.z + .2, { n: 1, c: ['#fff3b0'], up: .7, sp: .1, size: .055, g: 0, life: .9 });
      continue;
    }
    if (e.layer !== 'shell') {
      const c = e.sc || 1;
      e.o.scale.set((1 - q * .45) * c, (1 + q) * c, (1 - q * .45) * c);
    }
    if (e.o.fan) e.o.fan.rotation.z -= dt * (DECO[e.item?.t]?.speed || .9);
    if (e.item && DECO[e.item.t]?.water && rnd() < dt * 22) W.burst(e.x, .92, e.z, { n: 1, c: ['#bdeefa'], up: 1.8, sp: .8, size: .045, life: .75 });
    if (!dress && e.item && DECO[e.item.t]?.smoke && rnd() < dt * 5)
      W.burst(e.x, .5, e.z, { n: 1, c: ['#ffce6b', '#ff9b4a'], up: 1.2, sp: .2, size: .05, g: -.6, life: .9 });
    if (e.item?.t === 'flower') e.o.rotation.z = Math.sin(t * 1.9 + e.x * 1.3) * .06;
    if (e.bell) {
      e.ring = Math.max(0, (e.ring || 0) - dt);
      e.bell.rotation.x = Math.sin(t * 9) * .16 * Math.min(1, e.ring);
      e.bell.rotation.z = Math.sin(t * 9) * .42 * Math.min(1, e.ring);
      const o = ui.sheet === 'church' || e.ring ? 1 : 0;
      doorM.opacity += ((o ? .62 : 0) - doorM.opacity) * Math.min(1, dt * 6);
      e.lamp.visible = doorM.opacity > .02;
      if (o && rnd() < dt * 5) W.burst(e.x + .21 + rnd(-.25, .25), rnd(.2, .6), e.z + .95, { n: 1, c: ['#fff0b8'], up: .9, sp: .25, size: .05, g: -.1, life: 1.3 });
    }
  }
  if (performance.now() - beat > 250 && !away) {
    beat = performance.now();
    let ch = settle();
    critTime();
    for (const e of ents) {
      if (e.layer === 'plot' && wetness(e)) {
        ch = 1;
        if (e.dry) poke(e, 4);
      }
    }
    if (mustMark()) ch = 1;
    if (ch) draw();
    if (ui.card === 'rest' && rest(S.plots[ui.sel])) restCard(ui.sel);
    if (ui.card === 'tint' && ui.aim?.k === 'must' && S.treeUntil && $('#card .rs')) $('#card .rs').textContent = lefts(S.treeUntil) + ' 뒤에 자라요';
    arrivals();
    spawnShells();
    if (!ui.card && !ui.sheet && !ui.mode) {
      if (S.step === 3) firstDye();
      rainFall();
    }
  }
  // 열린 것이 있으면 휴대폰의 뒤로 가기가 그것부터 닫게 한다
  const busy = !!(ui.card && ui.card !== 'iam' || ui.sheet || ui.mode || away && !host.visit);
  if (busy !== held) host.hold(held = busy);
  // 보좌 뒤로 가면 보좌가 비쳐서 내가 보인다
  {
    const b = me.z < .2 && me.z > -2.3 && Math.abs(me.x) < .62 ? .38 : 1;
    SEATM.opacity += (b - SEATM.opacity) * Math.min(1, dt * 6);
  }
  if (ui.brushDirty) {
    ui.brushDirty = 0;
    W.paint();
  }
  if (!away && S.step > 6 && !ui.mode && !ui.sheet && now() > S.balAt && (ui.balT += dt) > 38) {
    ui.balT = 0;
    balloon();
  }
  // 카메라는 나를 따라오고, 판이 열리면 위쪽 빈 곳에 내가 보이게 비킨다
  // 물들일 때는 물들일 것을 카드 위 빈 곳 한가운데에 보여 준다
  const near = ui.eyes?.near; // 입질이 오면 나를 크게 비춘다
  const ae = ui.card === 'tint' && ui.aim && (entOf(ui.aim) ?? (ui.aim.at && { x: ui.aim.at[0], z: ui.aim.at[1], tiny: 1 })),
    lk = /^(look|church|board|write)$/.test(ui.sheet),
    [cx, cz] = spotOf('church'),
    [hx, hz] = spotOf('hall'),
    ta = near
      ? [me.x, .8, me.z, .27]
      : ui.sheet === 'church'
      ? [cx, 1.45, cz + .1, .6]
      : /board|write/.test(ui.sheet)
      ? [hx + .1, .95, hz + .1, .52]
      : lk
      ? [me.x, .74, me.z, .36]
      : ae && [ae.x, ui.aim.k === 'must' ? 1.2 : ui.aim.k === 'item' || ae.tiny || ae.layer === 'plot' ? .3 : .85, ae.z, ui.aim.k === 'item' || ae.tiny ? .85 : 1.02];
  tourStep(dt);
  carryStep(dt, cv.clientWidth, cv.clientHeight);
  const c = ui.draft ?? ui.eyes ?? me,
    half = ui.sheet && ui.sheet !== 'book',
    z = ui.sheet === 'deco' && ui.tab === '하늘'
      ? 1
      : ta
      ? ta[3] * (lk && ui.sheet !== 'look' ? clamp(270 / (sheetEl.offsetTop - 70), 1, 1.75) : 1)
      : ui.card === 'water' || ui.card === 'say' || ui.mode === 'fish'
      ? .8
      : 1;
  zoomW += (z - zoomW) * Math.min(1, dt * (near ? 7 : 4));
  const base = W.eye.zoom;
  W.eye.zoom = base * zoomW;
  const seen = ui.typing ? app.clientHeight - lifted : 0;
  if (seen && seen < cv.clientHeight - 120) { // 자판 위로 남은 곳의 가운데에 내가 보이게 한다
    const y = W.toScreen(me.x, .8, me.z)[1];
    W.look(me.x * .92, W.eye.z + clamp((y - seen * .52) / (W.unit() * .62), -4, 4), dt);
  } else if (ta) {
    const y = W.toScreen(ta[0], ta[1], ta[2])[1], to = near ? cv.clientHeight * .53 : lk ? (66 + sheetEl.offsetTop) / 2 : (118 + cardEl.offsetTop) / 2;
    W.look(ta[0] * (lk || near ? 1 : .92), W.eye.z + clamp((y - to) / (W.unit() * .62), -4, 4), dt);
  } else { W.look(c.x * (ui.mode === 'brush' ? .7 : .92), c.z * .92 + (half ? (ui.sheet === 'deco' ? 4.6 : 5.3) * zoomW : ui.card ? 1.1 : .2), dt); }
  W.step(still ? 0 : dt, t);
  if (!(tick++ % 20)) {
    W.light([
      ...D.items.filter((i) => DECO[i.t]?.glow).map((i) => [i.x, DECO[i.t].glow * Z.item + .25, i.z + .3]),
      [cx + .2, .8, cz + 1.6],
      [hx, .8, hz + 1.3],
      ...fireLight(),
    ]);
  }
  for (const e of ents) {
    if (e.tag) {
      const [x, y] = W.toScreen(e.x + (e.tx || 0), (e.y || 0) + e.ty, e.z + (e.tz || 0));
      e.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      e.tag.style.display = ui.mode && ui.mode !== 'fish' || ui.sheet ? 'none' : '';
    }
  }
  liveTags();
  fitTags();
  const g = !ui.card && !ui.sheet && !ui.mode && S.step < 7 && goal()?.[1]?.();
  if (g) {
    if (!mark) {
      mark = document.createElement('div');
      mark.className = 'tag';
      mark.innerHTML =
        '<div class="mark"><i><svg width="38" height="42" viewBox="0 0 38 42"><path d="M19 39L4 19h8V4h14v15h8z" fill="#ffd23f" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg></i></div>';
    }
    if (!mark.parentNode) tags.append(mark);
    const [x, y] = W.toScreen(g.x, g.pet ? 2.35 : g.my ?? (g.layer === 'crit' ? .7 + (g.y || 0) : .8), g.z + (g.mz || 0));
    mark.style.transform = `translate(${x}px,${y}px)`;
  } else { mark?.remove(); }
  W.eye.zoom = base;
}
