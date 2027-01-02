import { Group, Vector3 } from 'three';
import { priceOf } from '../../shared/forest.js';
import { app } from './dom.js';
import { HUE } from './dye.js';
import { addDye } from './folk.js';
import { btn, coin, X } from './html.js';
import * as K from './models.js';
import { BAITS, clamp, CRIT, FLOWERS, mesh, rnd, SEA } from './models.js';
import { cmOf, dyesOf, newReel, slip, speedOf, tug, WAIT } from './reel.js';
import { scene } from './scene.js';
import { snd } from './sound.js';
import { away, josa, pick, S } from './state.js';
import { save } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { bagHop, card, cardAt, closeCard, draw, got, pay, top, view } from './ui.js';
import { goTo, me } from './walk.js';
import * as W from './world.js';

// ── 낚시 ──
// 바다를 누르면 미끼를 사서 던진다. 입질이 오면 양쪽의 릴 감기를 빠르게 눌러 잡는다. 규칙의 숫자는 reel.js에 있다
const WATER = -.2, SPLASH = ['#fff', '#cdeffb'];
const eaters = (b) => SEA.filter((k) => CRIT[k].bait === b);
let at = [0, 7]; // 누른 바다의 자리
let f = null; // 하고 있는 낚시

const box = document.createElement('div');
box.id = 'fish';
box.hidden = true;
app.append(box);

export function seaTap(x, z) {
  at = [x, z];
  me.chase = null;
  W.burst(x, -.1, z, { n: 12, c: SPLASH, up: 1.9, sp: .9, size: .06 });
  snd.water();
  goTo(x, z, .08);
  card(top(th.rod(), '바다', '미끼마다 다른 물고기가 낚여요', '', away ? '' : HUE('sea')) + `<div class="btns">${btn('낚시하기', 'baits')}</div>`, 'sea');
}
export function baitCard() {
  card(
    `<div class="top"><div class="tt"><b>어떤 미끼를 쓸까요?</b><small>빠르게 감을수록 큰 물고기가 잡혀요</small></div>${X}</div><div class="pick">${
      Object.entries(BAITS).map(([b, name]) => {
        const ks = eaters(b), met = ks.filter((k) => S.book.bug[k]).length;
        return `<button class="it" data-a="cast" data-v="${b}"><img class="th" src="${th.bait(b)}" alt="">${name}<span class="pr">${coin}${priceOf('bait', b)}</span><span class="hues">${
          [...new Set(ks.map((k) => CRIT[k].c))].map((c) => `<i style="background:${FLOWERS[c][1]}"></i>`).join('')
        }</span><small>도감 ${met}/${ks.length}</small></button>`;
      }).join('')
    }</div>`,
    'baits',
  );
}

// 아주 큰 물고기는 드물게, 아직 못 만난 물고기는 자주 문다
const choose = (b) => pick(eaters(b).flatMap((k) => Array((CRIT[k].cm[1] >= 300 ? 1 : 3) * (S.book.bug[k] ? 1 : 2)).fill(k)));
const ahead = (d) => {
  const a = Math.atan2(at[1], at[0]), r = W.edge(a) + d;
  return [Math.cos(a) * r, Math.sin(a) * r];
};
export function cast(b) {
  if (f || ui.card === 'got' && performance.now() - cardAt < 700) return; // 릴을 감던 손가락이 이어서 사지 않게 한다
  if (!BAITS[b] || !pay(['bait', b])) return;
  closeCard();
  ui.mode = 'fish';
  const a = Math.atan2(at[1], at[0]), [x, z] = ahead(clamp(Math.hypot(...at) - W.edge(a), 1, 1.7)), [sx, sz] = ahead(-W.edge(a) * .07);
  f = { b, k: choose(b), phase: 'walk', t: 0, x, z };
  ui.eyes = { x: (x + sx) / 2, z: (z + sz) / 2 };
  goTo(sx, sz, .12, ready);
  box.hidden = false;
  app.classList.add('fishing');
  waiting('바다로 가고 있어요');
  view();
}
const waiting = (t) => {
  box.innerHTML = `<div class="wt"><img src="${th.bait(f.b)}" alt=""><b>${t}</b><button class="btn lite" data-a="unfish">그만하기</button></div>`;
};
function ready() {
  if (f?.phase !== 'walk') return;
  Object.assign(f, { phase: 'cast', t: 0, rod: mesh(K.fishrod()), bob: mesh(K.bobber()), line: new Group() });
  me.a = Math.atan2(f.x - me.x, f.z - me.z);
  me.rod = 1;
  for (let i = 0; i < 9; i++) f.line.add(mesh(K.line()));
  scene.add(f.rod, f.bob, f.line);
  snd.leaf();
  waiting('물고기를 기다리고 있어요');
}
function bite() {
  Object.assign(f, { phase: 'reel', t: 0, r: newReel(), at: performance.now() });
  W.burst(f.x, -.1, f.z, { n: 22, c: SPLASH, up: 3, sp: 1.5, size: .08 });
  snd.bite();
  try {
    navigator.vibrate?.(180);
  } catch {}
  const b = (s) => `<button class="reel ${s}" type="button">릴 감기</button>`;
  box.innerHTML = `<div class="rl" role="status"><b>입질이 왔어요!</b><u><s></s></u><small>양쪽 버튼을 빠르게 눌러 주세요</small></div>${b('l')}${b('r')}`;
}
function pull(el) {
  if (f?.phase !== 'reel') return;
  tug(f.r);
  f.jerk = 1;
  snd.reel(f.r.g);
  el?.animate([{ transform: 'scale(.88)' }, { transform: 'scale(1)' }], 110);
}
// 여러 손가락으로 번갈아 눌러도 모두 세도록 닿는 순간을 센다
box.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.reel');
  if (!b) return;
  e.preventDefault();
  pull(b);
});
addEventListener('keydown', (e) => {
  if (f?.phase !== 'reel' || !/^( |Enter)$/.test(e.key)) return;
  e.preventDefault();
  if (!e.repeat) pull(box.querySelector(e.key === ' ' ? '.l' : '.r'));
});

function clear() {
  for (const o of [f.rod, f.bob, f.line, f.o]) {
    if (!o) continue;
    scene.remove(o);
    o.traverse((m) => m.geometry?.dispose());
  }
  f = null;
  me.rod = 0;
  ui.eyes = null;
  box.hidden = true;
  box.innerHTML = '';
  app.classList.remove('fishing');
}
export function unfish() {
  if (!f || f.phase === 'jump') return;
  clear();
  me.to = null;
  ui.mode = null;
  view();
}
const again = (b) => [[`한 번 더 ${coin}${priceOf('bait', b)}`, 'cast', b], ['다른 미끼 고르기', 'baits', '', 1], ['그만하기', 'close', '', 1]];
function lose() {
  const { b } = f;
  unfish();
  snd.bonk();
  got(th.bait(b), '물고기가 도망갔어요', '<span class="lost">양쪽 버튼을 더 빠르게 눌러 보세요</span>', again(b));
}
// 잡은 것은 물에서 튀어 오르는 동안 도감과 소지품에 먼저 넣는다
function land() {
  const { k } = f, c = CRIT[k], q = clamp(speedOf(f.r) + rnd(-.06, .06)), cm = cmOf(c.cm, q), n = dyesOf(q), best = S.book.size[k] || 0;
  if (!S.book.bug[k]) S.fresh.push(k);
  Object.assign(f, { phase: 'jump', t: 0, cm, n, best, neu: !S.book.bug[k], o: K.crit(k), q });
  S.book.bug[k] = (S.book.bug[k] || 0) + 1;
  S.book.size[k] = Math.max(best, cm);
  addDye(c.c, n);
  scene.add(f.o);
  f.bob.visible = f.line.visible = false;
  me.rod = 0;
  f.rod.visible = false;
  box.innerHTML = '';
  W.burst(f.x, -.1, f.z, { n: 30, c: SPLASH, up: 4, sp: 2, size: .09 });
  snd.water();
  save();
}
function show() {
  const { b, k, cm, n, best, neu } = f, c = CRIT[k];
  clear();
  ui.mode = null;
  view();
  snd.yay();
  W.burst(me.x, 1.6, me.z, { n: 22, c: [FLOWERS[c.c][1], '#fff', '#ffe27a'], up: 3 });
  got(
    th.crit(k),
    `${josa(c.name, '을', '를')} 잡았어요`,
    `<b class="cm">${cm}cm</b>${neu ? '도감에 새로 들어왔어요' : cm > best ? '내 최고 기록이에요' : `내 최고 기록 ${best}cm`}`,
    again(b),
    `<span class="fact"><img src="${th.dye(c.c)}" alt="">${FLOWERS[c.c][0]} 염료 ${n}병</span>`,
  );
  bagHop();
  draw();
}

// ── 매 순간 ──
const A = new Vector3(), B = new Vector3(), P = new Vector3(), Q = new Vector3(), UP = new Vector3(0, 1, 0);
// 낚싯대 끝에서 찌까지 늘어진 줄. 팽팽하면 곧게 편다
function string(sag) {
  f.rod.updateMatrixWorld();
  f.rod.localToWorld(A.set(0, K.ROD, 0));
  B.copy(f.bob.position).y += .22;
  const l = f.line.children, n = l.length, spot = (v, i) => {
    v.lerpVectors(A, B, i / n).y -= Math.sin(Math.PI * i / n) * sag;
    return v;
  };
  l.forEach((m, i) => {
    spot(P, i);
    spot(Q, i + 1).sub(P);
    const d = Q.length();
    m.position.copy(P).addScaledVector(Q, .5);
    m.quaternion.setFromUnitVectors(UP, Q.normalize());
    m.scale.set(1, d, 1);
  });
}
export function fishStep(dt, t) {
  if (!f) return;
  // 숲을 새로 불러오거나 누가 손을 잡아 이끌면 낚시를 그친다
  if (ui.mode !== 'fish') return clear();
  if (f.phase === 'walk') return me.to || ready();
  if (f.phase !== 'jump' && (me.to || me.act)) return unfish();
  f.t += dt;
  f.jerk = Math.max(0, (f.jerk || 0) - dt * 9);
  let { x, z } = f, y = WATER + Math.sin(t * 2) * .02, tilt = .85, sag = .22;
  if (f.phase === 'cast') { // 뒤로 젖혔다가 던진다
    const k = clamp((f.t - .35) / .5);
    tilt = f.t < .35 ? .85 - f.t * 3.4 : -.34 + 1.19 * clamp((f.t - .35) / .15);
    x = me.x + (x - me.x) * k;
    z = me.z + (z - me.z) * k;
    y = 1.5 * (1 - k) + WATER * k + Math.sin(Math.PI * k) * .7;
    if (k >= 1) {
      const wait = rnd(...WAIT);
      Object.assign(f, { phase: 'wait', t: 0, wait, nib: Array.from({ length: 1 + Math.floor(rnd(3)) }, () => rnd(2, wait - 1.5)).sort((a, b) => a - b), dip: 0 });
      W.burst(f.x, -.1, f.z, { n: 12, c: SPLASH, up: 1.9, sp: .9, size: .06 });
      snd.water();
    }
  } else if (f.phase === 'wait') { // 이따금 건드리기만 하고 간다
    if (f.t > f.nib[0]) {
      f.nib.shift();
      f.dip = .5;
      W.burst(f.x, -.15, f.z, { n: 4, c: SPLASH, up: .9, sp: .6, size: .045, life: .5 });
      snd.drip();
    }
    f.dip = Math.max(0, f.dip - dt);
    y -= Math.sin(f.dip * Math.PI * 4) ** 2 * .07;
    if (f.t > f.wait) return bite();
  } else if (f.phase === 'reel') {
    // 화면이 느린 휴대폰에서도 같은 빠르기로 눌러야 하도록 실제 시간을 잰다
    const now = performance.now(), r = slip(f.r, Math.min(.25, (now - f.at) / 1000)), k = clamp((f.r.g - .25) / .75) * .55;
    f.at = now;
    x += (me.x - x) * k + Math.sin(t * 7) * .13;
    z += (me.z - z) * k + Math.cos(t * 5.3) * .1;
    y = Math.max(WATER, WATER - .1 + k * .2) + Math.sin(t * 19) * .03;
    tilt = .5 - f.jerk * .22 + Math.sin(t * 23) * .03;
    sag = .02;
    if (rnd() < dt * 14) W.burst(x, -.12, z, { n: 2, c: SPLASH, up: 1.7, sp: .9, size: .06, life: .6 });
    const s = box.querySelector('.rl s');
    s.style.width = f.r.g * 100 + '%';
    s.className = f.r.g < .2 ? 'low' : '';
    if (r) return r > 0 ? land() : lose();
  } else {
    const k = clamp(f.t / .85), e = 1 - (1 - k) ** 2;
    f.o.position.set(x + (me.x - x) * e, WATER + (1.62 - WATER) * e + Math.sin(Math.PI * k) * .9, z + (me.z - z) * e);
    f.o.rotation.set(0, Math.atan2(-Math.sin(k * 3) * 1.2, 1) + (1 - k) * 6, Math.sin(t * 16) * .16);
    f.o.scale.setScalar((.9 + f.q * .6) * (.5 + .5 * k));
    me.lift = .2;
    if (f.t > 1.6) show();
    return;
  }
  f.bob.position.set(x, y, z);
  const w = me.o.armR.position.x;
  f.rod.position.set(me.x + Math.cos(me.a) * w + Math.sin(me.a) * .27, (me.y || 0) + .57, me.z - Math.sin(me.a) * w + Math.cos(me.a) * .27);
  f.rod.rotation.set(tilt, me.a, 0, 'YXZ');
  string(sag);
}
