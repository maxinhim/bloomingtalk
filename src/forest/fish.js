import { Group, Vector3 } from 'three';
import { sizeOf } from '../../shared/fish.js';
import { priceOf } from '../../shared/forest.js';
import { app } from './dom.js';
import { HUE } from './dye.js';
import { fishPic } from './files.js';
import { addDye } from './folk.js';
import { btn, coin, X } from './html.js';
import * as K from './models.js';
import { BAITS, clamp, CRIT, FLOWERS, mesh, rnd, SEA } from './models.js';
import { fights, newReel, RED, slip, TIME, tug, WAIT, YELLOW, zoneOf } from './reel.js';
import { scene } from './scene.js';
import { snd } from './sound.js';
import { peers, send } from './live.js';
import { away, josa, pick, S } from './state.js';
import { catchFish, save } from './sync.js';
import { th } from './thumbs.js';
import { cv } from './touch.js';
import { ui } from './ui-state.js';
import { bagHop, card, cardAt, closeCard, draw, got, pay, still, toast, top, view } from './ui.js';
import { goTo, me } from './walk.js';
import * as W from './world.js';

// ── 낚시 ──
// 바다를 누르면 미끼를 사서 던진다. 입질이 오면 10초 동안 릴 감기를 눌러 게이지를 맞추고, 10초가 되는 순간 게이지가 있는 구간에 따라 크기가 정해진다.
// 규칙의 숫자는 reel.js와 shared/fish.js에 있다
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
// 함께 낚시하기로 한 두 사람이 나란히 바닷가에 선다. 물은 사람(lead)이 있던 쪽으로 가되, 건물에 가리는 뒤쪽은 피한다
export function shoreWith(body, lead) {
  const a = (body.z > 1 ? clamp(Math.atan2(body.z, body.x), .7, 2.4) : Math.PI / 2) + (lead ? -.11 : .11), r = W.edge(a) + 1.3;
  at = [Math.cos(a) * r, Math.sin(a) * r];
  me.chase = null;
  goTo(...at, .08);
  baitCard();
}
const cost = (b) => S.baits[b] > 0 ? `선물 ${S.baits[b]}개` : coin + priceOf('bait', b);
export function baitCard() {
  card(
    `<div class="top"><div class="tt"><b>어떤 미끼를 쓸까요?</b><small>10초가 될 때 빨간 칸에 맞추면 큰 물고기가 잡혀요</small></div>${X}</div><div class="pick">${
      Object.entries(BAITS).map(([b, name]) => {
        const ks = eaters(b), met = ks.filter((k) => S.book.bug[k]).length;
        return `<button class="it" data-a="cast" data-v="${b}"><img class="th" src="${th.bait(b)}" alt="">${name}<span class="pr">${cost(b)}</span><span class="hues">${
          [...new Set(ks.map((k) => CRIT[k].c))].map((c) => `<i style="background:${FLOWERS[c][1]}"></i>`).join('')
        }</span><small>도감 ${met}/${ks.length}</small></button>`;
      }).join('')
    }</div>${peers.size ? `<div class="btns">${btn('미끼 부탁하기', 'beg', '', 'lite')}</div>` : ''}`,
    'baits',
  );
}

// 아주 큰 물고기는 드물게, 아직 못 만난 물고기는 자주 문다
const choose = (b) => pick(eaters(b).flatMap((k) => Array((CRIT[k].rare ? 1 : 3) * (S.book.bug[k] ? 1 : 2)).fill(k)));
const ahead = (d) => {
  const a = Math.atan2(at[1], at[0]), r = W.edge(a) + d;
  return [Math.cos(a) * r, Math.sin(a) * r];
};
export function cast(b) {
  if (f || ui.card === 'got' && performance.now() - cardAt < 700) return; // 릴을 감던 손가락이 이어서 사지 않게 한다
  if (!BAITS[b]) return;
  if (S.baits[b] > 0) S.baits[b]--, save();
  else if (!pay(['bait', b])) return;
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
  Object.assign(f, { phase: 'cast', t: 0, rig: newRig() });
  me.a = Math.atan2(f.x - me.x, f.z - me.z);
  me.rod = 1;
  snd.leaf();
  waiting('물고기를 기다리고 있어요');
}
const band = ([a, b], c) => `<i class="${c}" style="left:${a * 100}%;width:${(b - a) * 100}%"></i>`;
const buzz = (v) => {
  try {
    navigator.vibrate?.(v);
  } catch {}
};
// 게이지는 시간이 갈수록 세게 흔들린다. 마지막 3초는 크게 센다
function gauge(t) {
  const { g } = f.r, k = f.r.t / TIME, z = zoneOf(g), h = (still ? 0 : 1) * (.5 + k * 2 + f.jerk + (fights(f.r) ? 4 : 0)), u = box.querySelector('.rl u'), left = Math.ceil(TIME - f.r.t);
  u.querySelector('s').style.width = u.querySelector('em').style.left = g * 100 + '%';
  u.style.transform = `translate(${(Math.sin(t * 61) * h * .6).toFixed(1)}px,${(Math.sin(t * 47) * h * .5).toFixed(1)}px) rotate(${(Math.sin(t * 53) * h * .1).toFixed(2)}deg)`;
  if (!still) cv.style.transform = `translate(${(Math.sin(t * 43) * h * .6).toFixed(1)}px,${(Math.sin(t * 37) * h * .6).toFixed(1)}px) scale(1.03)`;
  const say = z === 2 ? '지금이에요! 그대로!' : g > YELLOW[1] ? '너무 높아요! 잠깐 쉬세요' : g > RED[1] ? '조금만 내리세요!' : z ? '조금만 더!' : g > .5 ? '빨간 칸에 맞추세요!' : '빠르게 연타하세요!', b = box.querySelector('.rl b');
  if (b.textContent !== say) b.textContent = say;
  if (z !== f.zone) {
    if (z === 2) buzz(40);
    f.zone = u.dataset.z = z;
  }
  if (left === f.left) return;
  f.left = left;
  box.querySelector('small b').textContent = left;
  box.dataset.z = left <= 3 ? 2 : left <= 6 ? 1 : 0;
  if (left > 3 || !left) return;
  const p = document.createElement('p');
  p.className = 'hot num';
  p.textContent = left;
  box.querySelector('.hot').replaceWith(p);
  snd.count(left);
  buzz(50);
}
function bite() {
  document.activeElement?.blur(); // 말을 치고 있었으면 자판을 내린다
  closeCard();
  app.classList.add('reeling');
  Object.assign(f, { phase: 'reel', t: 0, r: newReel(), at: performance.now(), zone: 0, left: TIME });
  ui.eyes = { x: me.x, z: me.z, near: 1 };
  W.burst(f.x, -.1, f.z, { n: 22, c: SPLASH, up: 3, sp: 1.5, size: .08 });
  snd.bite();
  buzz([200, 80, 200]);
  const b = (s) => `<button class="reel ${s}" type="button"><b>연타!</b>릴 감기</button>`;
  box.innerHTML = `<div class="rush"></div><div class="rl"><b role="status">빨간 칸에 맞추세요!</b><u><s></s>${band(YELLOW, 'y')}${band(RED, 'r')}<em></em></u><small><b>10</b>초 남았어요</small></div><p class="hot bit">입질이다!</p>${b('l')}${b('r')}`;
}
function pull(el) {
  if (f?.phase !== 'reel') return;
  tug(f.r);
  f.jerk = 1;
  snd.reel(f.r.g);
  buzz(15);
  if (!el) return;
  el.animate([{ transform: 'scale(.86)' }, { transform: 'scale(1)' }], 110);
  const i = document.createElement('i');
  i.onanimationend = () => i.remove();
  el.append(i);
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

const toss = (...all) => {
  for (const o of all) {
    if (!o) continue;
    scene.remove(o);
    o.traverse((m) => m.geometry?.dispose());
  }
};
// 낚싯대와 찌와 줄. 나와 함께 있는 사람이 저마다 하나씩 든다
function newRig() {
  const g = { rod: mesh(K.fishrod()), bob: mesh(K.bobber()), line: new Group() };
  for (let i = 0; i < 9; i++) g.line.add(mesh(K.line()));
  scene.add(g.rod, g.bob, g.line);
  return g;
}
const calm = () => {
  cv.style.transform = '';
  delete box.dataset.z;
};
function clear() {
  calm();
  toss(...Object.values(f.rig ?? {}), f.o);
  f = null;
  me.rod = 0;
  ui.eyes = null;
  box.hidden = true;
  box.innerHTML = '';
  app.classList.remove('fishing', 'reeling');
}
export function unfish() {
  if (!f || f.phase === 'jump') return;
  clear();
  me.to = null;
  ui.mode = null;
  view();
}
const again = (b) => [[`한 번 더 ${cost(b)}`, 'cast', b], ['다른 미끼 고르기', 'baits', '', 1], ['그만하기', 'close', '', 1]];
function lose() {
  const { b } = f;
  unfish();
  snd.bonk();
  got(th.bait(b), '물고기가 도망갔어요', '<span class="lost">버튼을 눌러 게이지를 올려 보세요</span>', again(b));
}
// 잡은 것은 물에서 튀어 오르는 동안 도감과 소지품에 먼저 넣고, 크기는 서버에서 받는다
function land() {
  const { k } = f, c = CRIT[k], zone = zoneOf(f.r.g), my = f;
  if (!S.book.bug[k]) S.fresh.push(k);
  Object.assign(f, { phase: 'jump', t: 0, zone, best: S.book.size[k] || 0, neu: !S.book.bug[k], o: K.crit(k) });
  S.book.bug[k] = (S.book.bug[k] || 0) + 1;
  addDye(c.c, zone + 1);
  // 답이 늦거나 오지 않으면 여기서 크기를 정하고 순위에는 올리지 않는다
  Promise.race([catchFish(k, zone), new Promise((_, no) => setTimeout(no, 6000))]).catch(() => ({ cm: sizeOf(zone) })).then((r) => {
    my.got = r;
    S.book.size[k] = Math.max(S.book.size[k] || 0, r.cm);
    send({ t: 'do', k: 'caught', f: k, cm: r.cm });
    save();
  });
  scene.add(f.o);
  toss(...Object.values(f.rig));
  f.rig = null;
  me.rod = 0;
  app.classList.remove('reeling');
  calm();
  ui.eyes = { x: (me.x + f.x) / 2, z: (me.z + f.z) / 2 };
  box.innerHTML = `<p class="hot won">${['잡았다!', '큰 놈이다!', '월척이다!'][zone]}</p>`;
  W.burst(f.x, -.1, f.z, { n: 30, c: SPLASH, up: 4, sp: 2, size: .09 });
  snd.water();
  if (zone === 2) snd.rush();
  save();
}
const CARD = ['green', 'yellow', 'red'];
function show() {
  const { b, k, zone, best, neu, got: { cm, place, best: week } } = f, c = CRIT[k];
  clear();
  ui.mode = null;
  view();
  snd.yay();
  W.burst(me.x, 1.6, me.z, { n: 22, c: [FLOWERS[c.c][1], '#fff', '#ffe27a'], up: 3 });
  const rank = !place ? '인터넷이 끊겨 순위에는 오르지 못했어요' : cm < week ? `이번 주 내 최고 ${week.toFixed(1)}cm, 지금 ${place}등` : `금주의 낚시 왕 ${place}등`;
  card(
    `<div class="modal bare caught"><div class="fcard ${CARD[zone]}" style="background-image:url(${fishPic('card-' + CARD[zone])})"><em aria-label="별 ${zone + 1}개">${'★'.repeat(zone + 1)}</em>${
      neu ? '<i>새 물고기</i>' : cm > best ? '<i>최고 기록</i>' : ''
    }<img class="fi" src="${fishPic(k)}" alt=""><b class="tt2">${c.name}</b><div class="fx"><b class="cm">${cm.toFixed(1)}<small>cm</small></b><span>${rank}</span><span><img src="${th.dye(c.c)}" alt="">${
      FLOWERS[c.c][0]
    } 염료 ${zone + 1}병</span></div></div><div class="btns col">${again(b).map(([l, a, v, x]) => btn(l, a, v ?? '', x ? 'lite' : '')).join('')}</div></div>`,
    'got',
  );
  bagHop();
  draw();
}

// ── 매 순간 ──
const A = new Vector3(), B = new Vector3(), P = new Vector3(), Q = new Vector3(), UP = new Vector3(0, 1, 0);
// 낚싯대 끝에서 찌까지 늘어진 줄. 팽팽하면 곧게 편다
function string({ rod, bob, line }, sag) {
  rod.updateMatrixWorld();
  rod.localToWorld(A.set(0, K.ROD, 0));
  B.copy(bob.position).y += .22;
  const l = line.children, n = l.length, spot = (v, i) => {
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
function hold(rig, m, x, y, z, tilt, sag) {
  rig.bob.position.set(x, y, z);
  const w = m.o.armR.position.x;
  rig.rod.position.set(m.x + Math.cos(m.a) * w + Math.sin(m.a) * .27, (m.y || 0) + .57, m.z - Math.sin(m.a) * w + Math.cos(m.a) * .27);
  rig.rod.rotation.set(tilt, m.a, 0, 'YXZ');
  string(rig, sag);
}
// 뒤로 젖혔다가 던진다. t초 뒤의 찌의 자리와 낚싯대의 기울기
function thrown(m, x, z, t) {
  const k = clamp((t - .35) / .5);
  return [m.x + (x - m.x) * k, 1.5 * (1 - k) + WATER * k + Math.sin(Math.PI * k) * .7, m.z + (z - m.z) * k, t < .35 ? .85 - t * 3.4 : -.34 + 1.19 * clamp((t - .35) / .15)];
}
// 잡힌 물고기가 물에서 머리 위로 튀어 오른다
function leap(o, m, x, z, size, at, t) {
  const k = clamp(at / .85), e = 1 - (1 - k) ** 2;
  o.position.set(x + (m.x - x) * e, WATER + (1.62 - WATER) * e + Math.sin(Math.PI * k) * .9, z + (m.z - z) * e);
  o.rotation.set(0, Math.atan2(-Math.sin(k * 3) * 1.2, 1) + (1 - k) * 6, Math.sin(t * 16) * .16);
  o.scale.setScalar(size * (.5 + .5 * k));
  m.lift = .2;
}

// ── 함께 낚시하기 ──
// 걸음을 알릴 때 찌의 자리와 입질이 왔는지를 함께 알린다(live.js). 던지고 감는 모습은 저마다의 화면이 그린다
export const fishing = () => f?.rig ? [+f.x.toFixed(2), +f.z.toFixed(2), +(f.phase === 'reel')] : undefined;
const rigs = new Map(); // 사람 번호 → 그 사람의 낚싯대
const told = new Map(); // 낚시를 시작했다고 알린 때
let leaps = [];
export function caught(p, { f: k, cm }) {
  if (!SEA.includes(k) || !Number.isFinite(cm)) return;
  const n = clamp(cm, 1, 100), [x, z] = p.e.fish ?? [p.e.x, p.e.z], o = K.crit(k);
  p.e.fish = null;
  scene.add(o);
  leaps.push({ o, p, x, z, t: 0, size: .9 + n / 100 * .6 });
  W.burst(x, -.1, z, { n: 26, c: SPLASH, up: 4, sp: 2, size: .09 });
  if (f?.phase !== 'reel') snd.water();
  toast(`<b>${p.name}님</b>이 ${CRIT[k].name} ${n.toFixed(1)}cm를 잡았어요`, th.crit(k));
}
export function fishTogether(dt, t) {
  for (const [id, g] of rigs) {
    if (peers.get(id)?.e.fish) continue;
    toss(g.rod, g.bob, g.line);
    rigs.delete(id);
    if (peers.has(id)) peers.get(id).e.rod = 0;
  }
  for (const [id, p] of peers) {
    const e = p.e;
    if (!e.fish || e.dead) continue;
    if (e.to) {
      // 아직 바닷가로 걷는 중이면 선 뒤에 던진다
      if (!rigs.has(id)) continue;
    } else if (!rigs.has(id)) {
      rigs.set(id, { ...newRig(), t: 0 });
      if (!f && !(Date.now() - told.get(id) < 120000)) toast(`<b>${p.name}님</b>이 낚시를 해요. 바다를 누르면 함께할 수 있어요`, th.rod());
      told.set(id, Date.now());
    }
    const g = rigs.get(id), [x, z, on] = e.fish;
    g.t += dt;
    e.rod = 1;
    if (g.t < .85) {
      const [a, b, c, tilt] = thrown(e, x, z, g.t);
      hold(g, e, a, b, c, tilt, .22);
    } else if (on) {
      hold(g, e, x + Math.sin(t * 7) * .13, WATER - .05 + Math.sin(t * 19) * .03, z + Math.cos(t * 5.3) * .1, .4 + Math.sin(t * 23) * .06, .02);
      if (rnd() < dt * 12) W.burst(x, -.12, z, { n: 2, c: SPLASH, up: 1.7, sp: .9, size: .06, life: .6 });
    } else { hold(g, e, x, WATER + Math.sin(t * 2 + x) * .02, z, .85, .22); }
  }
  leaps = leaps.filter((l) => {
    if ((l.t += dt) < 2 && peers.get(l.p.id) === l.p && !l.p.e.dead) return leap(l.o, l.p.e, l.x, l.z, l.size, l.t, t), true;
    toss(l.o);
    return false;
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
  if (f.phase === 'cast') {
    [x, y, z, tilt] = thrown(me, x, z, f.t);
    if (f.t >= .85) {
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
    // 화면이 느린 휴대폰에서도 같은 빠르기로 눌러야 하도록 실제 시간을 잰다. 화면이 멈춘 동안은 세지 않는다
    const now = performance.now(), end = slip(f.r, Math.min(.25, (now - f.at) / 1000)), k = f.r.g * .55;
    f.at = now;
    x += (me.x - x) * k + Math.sin(t * 7) * .13;
    z += (me.z - z) * k + Math.cos(t * 5.3) * .1;
    y = Math.max(WATER, WATER - .1 + k * .2) + Math.sin(t * 19) * .03;
    tilt = .5 - f.jerk * .22 + Math.sin(t * 23) * (.03 + f.r.g * .05);
    if (!still) me.o.rotation.z = Math.sin(t * 31) * (.02 + f.r.g * .05); // 물고기에게 끌려 버틴다
    sag = .02;
    if (rnd() < dt * (fights(f.r) ? 70 : 20)) W.burst(x, -.12, z, { n: 2, c: SPLASH, up: 1.7 + f.r.g * 1.6, sp: .9, size: .06, life: .6 });
    gauge(t);
    if (end) return f.r.g > 0 ? land() : lose();
  } else {
    leap(f.o, me, x, z, .9 + f.zone * .3, f.t, t);
    if (f.t > 1.6 && f.got) show();
    return;
  }
  hold(f.rig, me, x, y, z, tilt, sag);
}
