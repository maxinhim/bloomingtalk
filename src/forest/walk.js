import { seenLook } from './dress.js';
import { esc } from './html.js';
import * as P from './look.js';
import * as K from './models.js';
import { mesh, rnd } from './models.js';
import { add, ents, label, SAFE, scene } from './scene.js';
import { away, D, now } from './state.js';
import { th } from './thumbs.js';
import { say } from './ui.js';
import * as W from './world.js';
import { SKIES } from './world.js';

// ── 나와 이웃 ──
export let me = { x: 0, z: 2.4, a: 0, w: 0, to: null };
export let fr = null;
export function drawMe() {
  if (me.o) scene.remove(me.o);
  me.o = P.me(seenLook());
  me.can = mesh(K.can());
  me.can.position.set(.12, -.24, .14);
  me.can.visible = false;
  me.o.armR.add(me.can);
  me.sack = mesh(K.sack());
  me.sack.position.set(.1, -.3, .16);
  me.sack.rotation.x = 1.9;
  me.sack.visible = false;
  me.o.armR.add(me.sack);
  scene.add(me.o);
}
export function friendEnt() {
  fr = null;
  const f = away;
  if (!f || f.here) return; // 주인이 정말 와 있으면 대신 서 있지 않는다(live.js)
  const o = P.me(f.look);
  fr = add({
    layer: 'friend',
    x: 1.1,
    z: 2.3,
    h: .9,
    r: .6,
    near: 1.15,
    o,
    person: 1,
    a: 0,
    w: 0,
    to: null,
    wait: 4,
    act: () => {
      const sky = SKIES[D.sky];
      say(f.name, f.msg ? esc(f.msg.t) : '제 숲에 온 걸 환영해요. 천천히 둘러보세요!', [['포스트잇 쓰기', 'write', 'guest'], ['선물하기', 'gift', f.id, 1]], {
        p: f.look.sex === 'm' ? .88 : 1.15,
        img: th.bust(f.look, JSON.stringify(f.look)),
        c: sky.stars ? '#5a66b8' : sky.top,
      });
    },
  });
  label(fr, `<div class="who">${f.name}</div>`, 1.7);
}
const solidPush = (m, self) => {
  if (!m.live) for (const e of ents) { // 다른 사람은 제 화면에서 이미 비켜 갔다
    const so = e.solid || (m !== me && e.layer === 'plot' ? .46 : 0);
    if (!so || e === self || (m.free && e.layer !== 'throne')) continue;
    const dx = m.x - e.x, dz = m.z - e.z, d = Math.hypot(dx, dz), r = so + .24;
    if (d < r && d > 1e-4) {
      m.x = e.x + dx / d * r;
      m.z = e.z + dz / d * r;
      const s = (dx * Math.cos(m.a) - dz * Math.sin(m.a)) > 0 ? 1 : -1;
      m.x += dz / d * -.018 * s * -1;
      m.z += dx / d * -.018 * s;
    }
  }
  const l = W.inland(m.x, m.z);
  if (l > .97) {
    m.x *= .97 / l;
    m.z *= .97 / l;
  }
};
export function walk(m, dt, sp) {
  if (!m.to) {
    m.w = Math.max(0, m.w - dt * 7);
    return;
  }
  const dx = m.to.x - m.x, dz = m.to.z - m.z, d = Math.hypot(dx, dz);
  if (d <= (m.to.r ?? .06)) {
    const f = m.to.cb;
    m.free = 0;
    m.a = Math.atan2(dx, dz);
    m.to = null;
    f?.();
    return;
  }
  // 보좌가 길을 막으면 옆으로 돌아간다
  let ax = dx, az = dz, around = 0;
  const ux = dx / d, uz = dz / d, ahead = -(m.x * ux + m.z * uz);
  if (ahead > 0 && ahead < d) {
    const px = m.x + ux * ahead, pz = m.z + uz * ahead, h = Math.hypot(px, pz);
    if (h < SAFE - .03) {
      const nx = h > .02 ? px / h : -uz, nz = h > .02 ? pz / h : ux;
      ax = nx * SAFE * 1.1 - m.x;
      az = nz * SAFE * 1.1 - m.z;
      around = 1;
    }
  }
  const l = Math.hypot(ax, az) || 1, a = Math.atan2(ax, az);
  let da = ((a - m.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  m.a += da * Math.min(1, dt * 13);
  m.w = Math.min(1, m.w + dt * 8);
  const s = Math.min(d, sp * dt);
  m.x += ax / l * s;
  m.z += az / l * s;
  solidPush(m, m);
  if (around && (m.turn = (m.turn || 0) + dt) < 4) return;
  m.turn = 0;
  const now = Math.hypot(m.to.x - m.x, m.to.z - m.z);
  m.stuck = !m.free && now > d - s * .25 ? (m.stuck || 0) + dt : 0;
  if (m.stuck > .3) {
    m.stuck = 0;
    if (m === me) m.free = 1;
    else m.to = null;
  }
}
// 물건에 막히면 잠깐 가볍게 지나간다. 그래서 누른 곳에는 늘 닿는다
// 서로 붙어 있지 않도록 가장 한가한 자리로 간다
export function open(x, z) {
  const d = Math.hypot(x, z);
  return d < SAFE ? d < .01 ? { x: 0, z: SAFE } : { x: x / d * SAFE, z: z / d * SAFE } : { x, z };
}
export const roomy = (e) =>
  Array.from({ length: 5 }, () => {
    const a = rnd(6.283), r = W.edge(a) * rnd(.15, .74), x = Math.cos(a) * r, z = Math.sin(a) * r;
    return {
      ...open(x, z),
      r: .15,
      d: Math.min(...[me, ...ents.filter((o) => o !== e && (o.pet || o.solid || o.layer === 'plot'))].map((o) => Math.hypot(o.x - x, o.z - z)), z < -1.6 ? .1 : 9),
    };
  }).sort((a, b) => b.d - a.d)[0];
// 춤추거나 앉거나 손잡은 것을 그친다
export const rise = () => Object.assign(me, { act: '', y: 0, mate: null });
export const goTo = (x, z, r, cb) => {
  rise();
  ({ x, z } = open(x, z));
  {
    const l = W.inland(x, z);
    if (l > .95) {
      x *= .95 / l;
      z *= .95 / l;
    }
  }
  me.to = { x, z, r, cb };
  me.stuck = 0;
  me.free = 0;
};
export function pose(o, m, t, dt) {
  const k = Math.sin(t * 13) * m.w;
  m.hop = Math.max(0, (m.hop || 0) - dt);
  o.position.set(m.x, (m.y || 0) + Math.abs(Math.cos(t * 13)) * .05 * m.w + (m.hop ? Math.abs(Math.sin(t * 9)) * .3 : 0), m.z);
  o.rotation.y = m.a;
  o.rotation.z = 0;
  if (o.legL) {
    const q = o.long ? .45 : .95;
    o.legL.rotation.x = k * q;
    o.legR.rotation.x = -k * q;
  } else { o.torso.rotation.z = k * .05; }
  o.armL.rotation.x = -k * .8;
  const idle = Math.sin(t * 2.2) * .02;
  o.head.position.y = (o.hy ?? .72) + idle;
  m.bow = Math.max(0, (m.bow || 0) - dt);
  m.clap = Math.max(0, (m.clap || 0) - dt);
  m.cheer = Math.max(0, (m.cheer || 0) - dt);
  m.fold = Math.max(0, (m.fold || 0) - dt);
  o.head.rotation.z = Math.sin(t * 1.1) * .03;
  o.head.rotation.x = m.bow ? .38 : 0;
  o.torso.scale.y = 1 + idle * .5;
  m.pour = Math.max(0, (m.pour || 0) - dt);
  m.sow = Math.max(0, (m.sow || 0) - dt);
  m.wave = Math.max(0, (m.wave || 0) - dt);
  m.lift = Math.max(0, (m.lift || 0) - dt);
  o.armR.rotation.x = m.rod ? -1.25 : m.sow ? -1.3 + Math.sin(t * 22) * .18 : m.pour ? -1.25 : m.lift ? -2.7 : m.wave ? 1 : k * .8;
  o.armR.rotation.z = m.wave ? 2.5 + Math.sin(t * 14) * .3 : 0;
  o.armL.rotation.x = m.lift ? -2.7 : o.armL.rotation.x;
  // 두 손을 앞으로 모은다. 손뼉을 칠 때는 벌렸다 모은다
  if (m.fold || m.clap) {
    const q = m.clap ? .32 + Math.sin(t * 20) * .22 : .5;
    o.armL.rotation.x = o.armR.rotation.x = m.clap ? -1.5 : -1.75;
    o.armL.rotation.z = q;
    o.armR.rotation.z = -q;
  } else if (m.cheer) { // 두 팔을 들고 흔든다
    const q = 2.4 + Math.sin(t * 7) * .25;
    o.armL.rotation.x = o.armR.rotation.x = 1; // 머리에 가리지 않게 앞으로 내민다
    o.armL.rotation.z = -q;
    o.armR.rotation.z = q;
  } else { o.armL.rotation.z = 0; }
  if (m.can) m.can.visible = m.pour > 0;
  if (m.sack) m.sack.visible = m.sow > 0;
  const free = !(m.fold || m.clap || m.cheer || m.wave || m.pour || m.sow || m.lift || m.rod); // 감정표현은 춤추거나 앉아서도 한다
  if (m.arm && free) (m.arm > 0 ? o.armR : o.armL).rotation.z = .75 * m.arm; // 손잡은 쪽 팔을 든다
  if (m.act === 'sit') {
    if (o.legL) o.legL.rotation.x = o.legR.rotation.x = o.long ? -1.1 : -1.4;
    if (free) o.armL.rotation.x = o.armR.rotation.x = -.45;
  }
  if (m.act === 'dance' && !m.to) dancing(o, m, free);
}
// 1분에 120박. 여덟 박마다 춤이 바뀐다
export const beatOf = () => now() / 500;
function dancing(o, m, free) {
  const b = beatOf(), step = Math.floor(b / 8) % 4, up = Math.abs(Math.sin(b * Math.PI)), side = Math.sin(b * Math.PI / 2), { armL: l, armR: r } = o;
  const arms = (lx, lz, rx, rz) => {
    if (!free) return;
    l.rotation.set(lx, 0, -lz);
    r.rotation.set(rx, 0, rz);
  };
  const kick = (q) => {
    if (!o.legL) return;
    o.legL.rotation.x = -Math.max(0, q) * (o.long ? .4 : .9);
    o.legR.rotation.x = Math.min(0, q) * (o.long ? .4 : .9);
  };
  o.position.y += up * .07;
  o.rotation.z = side * .09;
  o.head.rotation.z = -side * .16;
  if (step === 0) { // 두 팔을 들고 좌우로 흔든다
    o.position.x += side * .13;
    arms(1, 2.3 - side * .4, 1, 2.3 + side * .4);
    kick(side);
  } else if (step === 1) { // 팔을 벌리고 한 바퀴씩 돈다
    o.rotation.y += b % 4 / 4 * 6.283;
    arms(0, 1.35, 0, 1.35);
  } else if (step === 2) { // 팔을 번갈아 뻗으며 뛴다
    o.position.y += up * .16;
    side > 0 ? arms(1, 2.5, 0, .5) : arms(0, .5, 1, 2.5);
    kick(-side);
  } else { // 손뼉을 치며 발을 찬다
    arms(-1.45, -.1 - up * .45, -1.45, -.1 - up * .45);
    kick(Math.sin(b * Math.PI));
  }
}
export function clearSpot() {
  const big = ents.filter((e) => /^(tree|must|woods)$/.test(e.layer)),
    ok = (x, z) =>
      W.inland(x, z) < .86 && big.every((e) => {
        const s = (e.solid || .3) + .45, q = z - e.z;
        return Math.abs(x - e.x) > s || q > .35 || q < -3.2;
      }) && Math.hypot(x, z) > 1.1;
  let b = null;
  for (let x = -4; x <= 4; x += .4) {
    for (let z = -3; z <= 6; z += .4) {
      if (ok(x, z)) {
        const d = Math.hypot(x - me.x, z - me.z);
        if (!b || d < b[2]) b = [x, z, d];
      }
    }
  }
  return ok(me.x, me.z) || !b ? [me.x, me.z] : b;
}
