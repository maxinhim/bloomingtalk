import { HOUR } from '../../shared/forest.js';
import * as P from './look.js';
import * as K from './models.js';
import { CROPS, DECO, DYE, FLOWERS, FOLK, rnd } from './models.js';
import { add, drop, ents, label, poke } from './scene.js';
import { snd } from './sound.js';
import { away, D, ITEM, josa, now, pick, S } from './state.js';
import { gain, save } from './sync.js';
import { hex, th } from './thumbs.js';
import { ui } from './ui-state.js';
import { closeCard, draw, got, plus, say, toast } from './ui.js';
import { me, open, roomy } from './walk.js';
import * as W from './world.js';

// ── 성경 인물: 숲에는 한 번에 한 명만 머문다 ──
const ASK = () => {
  const g = Object.keys(S.book.crop);
  return pick([...g, ...g, ...Object.keys(CROPS).slice(0, 4)]);
};
const unitOf = (k) => CROPS[k]?.ask ?? '개';
const STAY = 24;
export const folkLook = (k) => {
  const l = FOLK[k].look, c = hex(D.paint['folk:' + k]);
  return c ? { ...l, robe: c } : l;
};
export function folkEnt(k, arrive) {
  const p = S.folk[k],
    s = roomy(),
    f = FOLK[k],
    e = add({
      layer: 'folk',
      k,
      p,
      x: s.x,
      z: s.z,
      h: .75,
      r: .6,
      near: 1.05,
      pid: 'folk:' + k,
      o: K.person(folkLook(k)),
      a: 0,
      w: 0,
      to: null,
      wait: rnd(3),
      pet: 1,
      act: () => folkTap(e),
    });
  // 모래밭에서 걸어 들어온다
  if (arrive) {
    const a = 1.1 + rnd(-.5, .5), r = W.edge(a) * .95;
    e.x = Math.cos(a) * r;
    e.z = Math.sin(a) * r;
    const q = open(me.x + (me.x > 0 ? -1.3 : 1.3), me.z + .7);
    e.to = { ...q, r: .2 };
    e.sp = 2.6;
    e.wait = 7;
  }
  askTag(e);
  return e;
}
const askTag = (e) => {
  const q = !away && e.p.q,
    n = FOLK[e.k].name,
    h = `<div class="fk">${
      q ? `<div class="ask ${(S.box[q.k] || 0) >= q.n ? 'ok' : ''}"><img src="${th.crop(q.k)}" alt="">${q.n}</div>` : ''
    }<span class="who">${n}</span></div>`;
  if (e.tagH !== h) {
    label(e, h, 1.5);
    e.tagH = h;
  }
};
export const asks = () => ents.forEach((e) => e.layer === 'folk' && !e.going && askTag(e));
export function folkTap(e) {
  const o = FOLK[e.k], q = e.p.q, p = { ref: o.ref, h: away ? undefined : e.p.h };
  poke(e, 4);
  e.a = Math.atan2(me.x - e.x, me.z - e.z);
  e.to = null;
  e.wait = 5;
  if (away) return folkSay(e.k, o.hi, [['반가워요', 'close']], p);
  const have = q ? S.box[q.k] || 0 : 0, u = q && unitOf(q.k);
  if (!e.p.met) {
    e.p.met = 1;
    save();
    return folkSay(e.k, o.hi, [[q ? '무엇이 필요하세요?' : '반가워요', q ? 'ask' : 'close', e.k]], p);
  }
  if (q) p.slots = slots(q.k, q.n, have);
  if (q && have >= q.n) return folkSay(e.k, `${ITEM(q.k)} ${q.n}${josa(u, '이네요', '네요')}! 저에게 주시는 거예요?`, [[`${ITEM(q.k)} ${q.n}${u} 주기`, 'give', e.k]], p);
  if (!q) {
    W.love(e.x, 1.4, e.z, 3);
    return folkSay(e.k, pick(o.idle), [['또 만나요', 'close']], p);
  }
  folkSay(e.k, `${josa(ITEM(q.k), '이', '가')} 필요해요. ${q.n}${u}만 나누어 주실래요?`, [['알겠어요', 'close']], p);
}
// 처음 온 사람은 룻이 맞아 준다
export function greet() {
  const e = guestE();
  if (S.step || !e) return;
  Object.assign(e, { x: me.x + 1.1, z: me.z - .45, to: null });
  folkTap(e);
  e.wait = 9;
  me.a = 1.1;
}
export const addDye = (c, n = 1) => {
  S.dyes[c] = (S.dyes[c] || 0) + n;
};
export const newDye = () => pick(((a) => a.length ? a : DYE)(DYE.filter((c) => !S.book.flower[c] && !S.dyes[c])));
export function give(k) {
  const e = ents.find((e) => e.layer === 'folk' && e.k === k), p = S.folk[k], q = p.q, o = FOLK[k];
  if ((S.box[q.k] || 0) < q.n) return;
  S.box[q.k] -= q.n;
  p.h = Math.min(5, p.h + 1);
  p.q = null;
  p.met = 1;
  askTag(e);
  W.love(e.x, 1.4, e.z, 9);
  e.joy = 1.6;
  snd.yay();
  me.lift = .6;
  closeCard();
  if (S.step === 5) S.step = 6;
  const gi = { 1: 0, 3: 1, 5: 2 }[p.h], g = !p.full && gi !== undefined ? o.gifts[gi] : null;
  if (p.h === 5) p.full = 1;
  const c = newDye(), by = `${josa(o.name, '이', '가')} 고마워서 주는 선물이에요`, coins = plus(gain('crop'));
  if (!g || k === 'lydia') addDye(c, 2);
  setTimeout(() => {
    if (g) {
      if (g.startsWith('hat:')) {
        const h = g.slice(4);
        if (!S.wear.includes(h)) S.wear.push(h);
        got(th.wear(h), P.ITEMS[h].name, by, [['써 보기', 'wear', h]], coins);
      } else {
        S.stock[g] = (S.stock[g] || 0) + 1;
        got(th.deco(g), DECO[g].name, k === 'lydia' ? `${FLOWERS[c][0]} 염료 2병도 함께 주었어요` : by, [['숲에 놓기', 'put', g], ['나중에', 'close', , 1]], coins);
      }
    } else { got(th.dye(c), FLOWERS[c][0] + ' 염료 2병', by, [['좋아요', 'close']], coins); }
    save();
  }, 700);
  if (S.guest.k === k) S.guest.done = now() + HOUR * 12;
  save();
  draw();
}
const has = (t) => S.items.some((i) => i.t === t);
const NEED = {
  rain: () => S.rains > 0,
  flowers: () => S.items.filter((i) => i.t === 'flower').length > 4,
  well: () => has('well'),
  fire: () => has('fire'),
  pond: () => has('pond'),
  night: () => S.sky === 'night',
};
// 다음에 올 사람: 처음 만날 사람이 먼저, 그다음은 가장 오래 못 본 사람
const fresher = () => Object.keys(FOLK).find((k) => !S.folk[k] && NEED[FOLK[k].need]?.());
const nextGuest = () => fresher() ?? Object.keys(S.folk).filter((k) => k !== S.guest.k).sort((a, b) => (S.folk[a].at || 0) - (S.folk[b].at || 0))[0];
export const guestE = () => ents.find((e) => e.layer === 'folk' && !e.going);
function leave() {
  const e = guestE();
  if (!e) return;
  e.going = 1;
  e.o && (e.wave = 1.2);
  label(e, '');
  S.folk[e.k].at = now();
  const a = Math.atan2(e.z, e.x) || 1, r = W.edge(a) * .95;
  e.to = {
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    r: .3,
    cb: () => {
      W.burst(e.x, .6, e.z, { n: 10, c: ['#fff'] });
      drop(e);
    },
  };
  e.sp = 2.6;
  setTimeout(() => !e.dead && drop(e), 5000);
}
function welcome(k) {
  const neu = !S.folk[k];
  if (neu) {
    const [a, n] = FOLK[k].q;
    S.folk[k] = { h: 0, q: { k: a, n } };
    S.fresh.push(k);
  } else if (!S.folk[k].q) { S.folk[k].q = { k: ASK(), n: 2 + Math.floor(rnd(2 + S.folk[k].h * .6)) }; }
  S.guest = { k, until: now() + STAY * HOUR };
  folkEnt(k, 1);
  save();
  snd.yay();
  neu && !ui.card && !ui.sheet && !ui.mode
    ? got(th.bookFolk(k), `${josa(FOLK[k].name, '이', '가')} 찾아왔어요!`, FOLK[k].ref, [['반가워요', 'close']])
    : toast(`${josa(FOLK[k].name, '이', '가')} 찾아왔어요`, th.folk(k));
  draw();
}
function swap(k) {
  if (ui.coming) return;
  ui.coming = 1;
  leave();
  S.guest = { ...S.guest, k: null };
  const go = () => {
    if (!away && ents.some((e) => e.layer === 'folk')) return setTimeout(go, 200);
    ui.coming = 0;
    if (away) {
      S.guest = { k };
      S.folk[k] ??= { h: 0, q: { k: FOLK[k].q[0], n: FOLK[k].q[1] } };
      return save();
    }
    welcome(k);
  };
  setTimeout(go, 300);
}
export const canGive = () => {
  const p = S.folk[S.guest.k];
  return p?.q && (S.box[p.q.k] || 0) >= p.q.n;
};
// 새 사람이 올 준비가 되면 곧바로, 아니면 부탁을 들어준 뒤나 하루가 지난 뒤에 바뀐다
export function arrivals() {
  if (away || ui.coming || ui.mode || ui.card || ui.sheet || S.step < 7) return;
  const n = fresher(), g = S.guest, t = now();
  if (!g.k) return swap(nextGuest() ?? 'ruth');
  if (n && !canGive()) return swap(n);
  if ((g.done && t > g.done) || (g.until && t > g.until && !canGive())) {
    const k = nextGuest();
    if (k) return swap(k);
    S.folk[g.k].q ??= { k: ASK(), n: 2 + Math.floor(rnd(3)) };
    S.guest = { k: g.k, until: t + STAY * HOUR };
    asks();
    save();
    draw();
  }
  g.until ??= t + STAY * HOUR;
}
const slots = (k, n, have) =>
  `<div class="slots ${n > 4 ? 'many' : ''}">${
    Array.from({ length: n }, (_, i) => `<i class="${i < have ? 'on' : ''}"><img src="${th.crop(k)}" alt=""></i>`).join('')
  }<span>${Math.min(have, n)}/${n}</span></div>`;
const folkSay = (k, t, bs, o = {}) =>
  say(FOLK[k].name, t, bs, {
    p: FOLK[k].look.veil ? 1.14 : FOLK[k].look.beard ? .78 : .95,
    img: th.bust(folkLook(k), k + (S.paint['folk:' + k] || '')),
    c: folkLook(k).robe,
    ...o,
  });
