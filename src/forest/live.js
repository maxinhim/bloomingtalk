import { TALK_MAX } from '../../shared/forest.js';
import { cleanLook } from './clean.js';
import { $, app, tags } from './dom.js';
import { emoPic } from './files.js';
import { caught, fishing } from './fish.js';
import { redraw } from './forest.js';
import { host } from './host.js';
import * as P from './look.js';
import { clamp } from './models.js';
import { heard, hearDo, mirror, peerCard, playOver, playStep } from './play.js';
import { add, drop, label, poke } from './scene.js';
import { snd } from './sound.js';
import { away, S } from './state.js';
import { push, quick, rev, visit } from './sync.js';
import { ui } from './ui-state.js';
import { draw, toast } from './ui.js';
import { fr, friendEnt, goTo, me, pose, walk } from './walk.js';
import * as W from './world.js';

// ── 같은 숲에 있는 사람들과 실시간으로 함께 놀기 ──
// 어느 숲에든 다른 사람이 있으면 누가 놀러 와도 바로 보이게 WebSocket(server/live.js)으로 미리 이어 둔다. 숲에 나뿐이면 몇 초마다 누가 왔는지만 묻는다(무료 사용량을 아낀다).
// 걸음은 어디에서 어디로 가는지만 주고받고, 걷는 모습은 저마다의 화면이 그린다

const SEC = 1000;
const ASK = { alone: 6 * SEC, still: 30 * SEC };
const STILL = 120 * SEC; // 혼자서 이만큼 만지지 않으면 끊고 드물게 묻는다
const ASLEEP = 300 * SEC; // 이만큼 만지지 않으면 숲을 떠난 것으로 친다
const RENEW = 270 * SEC; // 서버가 5분이면 끊으므로 그 전에 새로 잇는다
const LOST = 45 * SEC; // 이만큼 소식이 없는 사람은 떠난 것으로 친다
const BEAT = 15 * SEC;
const BLINK = 5 * SEC; // 잠깐 끊긴 사람을 기다려 주는 시간
const SPEED = 3.5;
const NAME = 35; // 이름표의 높이

// 감정표현: 이름과 몸짓
const EMO = {
  wave: ['안녕', { wave: 2 }],
  joy: ['신나요', { hop: 2.1 }],
  love: ['사랑해요', { wave: 1.2, hop: .7 }],
  laugh: ['하하하', { hop: 1.4 }],
  clap: ['박수', { clap: 2.4 }],
  praise: ['할렐루야', { cheer: 2.4 }],
  pray: ['기도할게요', { fold: 3, bow: 3 }],
  sad: ['슬퍼요', { bow: 3 }],
};

export const peers = new Map(); // 사람 번호 → 함께 있는 사람
const mine = { bub: null, until: 0 };
let room = null;
let ws = null;
let next = null; // 잇는 중인 것
let conn = ''; // 서버가 붙여 준 내 연결의 이름. 비어 있으면 아직 말할 수 없다
let born = 0;
let asked = 0;
let asking = false;
let others = 0; // 마지막으로 물었을 때 이 숲에 있던 다른 사람의 수. 이어지면 peers가 대신한다
let near = 0; // 어느 숲에든 있는 다른 사람의 수
let aloneAt = 0;
let retry = 0;
let wait = SEC;
let touched = Date.now();
let asides = 0; // 비켜 설 자리를 앞으로 몇 번 더 살필지
let asideAt = 0;
let sent = {}; // 마지막으로 보낸 걸음과 모습
const form = $('#live'), input = $('#live input'), emos = $('#emos'), log = $('#log'), go = $('#live .go');
let unsent = []; // 잇는 동안 한 말. 이어지면 보낸다

const plain = (t) => String(t).replace(/[<>&"'`]/g, '').slice(0, 20);
const spot = (v) => Number.isFinite(v) ? clamp(v, -12, 12) : 0;
export const send = (m) => conn && ws?.readyState === 1 && ws.send(JSON.stringify(m));
// 입은 것과 그 색만 보낸다
const lookNow = () => {
  const on = Object.values(S.look.on);
  return { ...S.look, dye: Object.fromEntries(Object.entries(S.look.dye).filter(([k]) => on.includes(k))) };
};
// 내 숲에 있으면 저장한 숲의 번호(v)도 함께 알린다. 놀러 온 사람은 번호가 오르면 숲을 다시 받는다
const at = () => ({ ...(!away && { v: rev }), x: +me.x.toFixed(2), z: +me.z.toFixed(2), a: +me.a.toFixed(2), ...(me.to && { tx: +me.to.x.toFixed(2), tz: +me.to.z.toFixed(2) }), ...(me.act && { p: me.act, y: +(me.y || 0).toFixed(2), h: me.mate ?? undefined }), ...(fishing() && { f: fishing() }) });

// ── 잇고 끊기 ──
// 새 연결이 준비될 때까지는 쓰던 연결을 그대로 쓴다
function connect() {
  const s = next = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/live?room=${room}`);
  s.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.t !== 'ok') return ws === s && hear(m);
    if (next === s) next = null;
    else if (ws !== s) return s.close(); // 그사이 숲을 떠났다
    const old = ws;
    ws = s;
    conn = m.c;
    born = Date.now();
    wait = SEC;
    others = 0;
    aloneAt = born;
    sent = { ...at(), look: JSON.stringify(lookNow()), on: born };
    send({ t: 'hi', ...at(), look: lookNow() });
    unsent.splice(0).forEach((m) => send({ t: 'say', m }));
    if (old !== s) old?.close();
  };
  s.onclose = () => {
    if (next === s) next = null;
    else if (ws === s) ws = null, conn = '';
    else return;
    retry = Date.now() + wait;
    wait = Math.min(wait * 2, 30 * SEC);
  };
}
function hangUp() {
  const all = [ws, next];
  ws = next = null;
  conn = '';
  all.forEach((s) => s?.close());
}
function forget() {
  for (const p of peers.values()) p.e.dead || drop(p.e);
  peers.clear();
  unsent = [];
  log.textContent = '';
  asides = 0;
  if (away) away.here = false;
  playOver();
  paint();
}
async function ask() {
  const where = room;
  asked = Date.now();
  asking = true;
  try {
    const r = await host.api.forestHere(where);
    if (where === room) ({ others, near } = r);
  } catch {}
  asking = false;
}
// 숲을 떠나거나 화면을 끌 때. 돌아오면 liveStep이 다시 잇는다
export function leaveLive() {
  if (!room) return;
  room = null;
  hangUp();
  forget();
  host.api.forestHere(null).catch(() => {});
}
document.addEventListener('visibilitychange', () => document.hidden && leaveLive());
addEventListener('pagehide', leaveLive);
for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => touched = Date.now(), true);

// ── 들은 것 ──
function hear(m) {
  if (m.t === 'near') return void (near = m.n);
  if (m.id === host.me.id) return; // 다른 기기로 들어온 나
  const p = peers.get(m.id);
  if (m.id === away?.id && m.v > away.rev) follow(m.v);
  if (m.t === 'bye') {
    if (p && p.c === m.c) p.gone = Date.now() + BLINK; // 다시 잇는 중일 수 있다
    return;
  }
  if (m.t === 'who') return send({ t: 'me', to: m.c, ...at(), look: lookNow() });
  if (m.t === 'hi') send({ t: 'me', to: m.c, ...at(), look: lookNow() });
  if (m.t === 'hi' || m.t === 'me') {
    if (p) {
      Object.assign(p, { c: m.c, gone: 0, seen: Date.now() });
      dressUp(p, m.look);
      return move(p.e, m);
    }
    return meet(m);
  }
  if (!p) return send({ t: 'who', to: m.c });
  p.seen = Date.now();
  if (m.t === 'go' || m.t === 'at') move(p.e, m);
  if (m.t === 'look') dressUp(p, m.look);
  if (m.t === 'say' && typeof m.m === 'string') {
    const text = [...m.m].slice(0, TALK_MAX).join('');
    speak(p, text);
    write(p.name, text);
    snd.pop();
    heard(p, text);
  }
  if (m.t === 'do') m.k === 'caught' ? caught(p, m) : hearDo(p, m);
  if (m.t === 'emo' && Object.hasOwn(EMO, m.k)) {
    act(p, p.e, m.k);
    mirror(p.id, m.k, p.e);
  }
}
// 숲 주인이 가꾼 것을 받아 와 화면에 옮긴다
let newest = 0;
let following = false;
async function follow(v) {
  newest = v;
  if (following) return;
  following = true;
  const who = away, mark = () => who.waters + ',' + who.notes.length;
  try {
    for (let got, was; away === who && got !== newest;) {
      [got, was] = [newest, mark()];
      const [o, now] = await visit(who.id);
      if (away !== who) break;
      // 받는 사이에 내가 비료를 주었거나 글을 남겼으면 다시 받는다
      if (was !== mark()) { got = 0; }
      else {
        redraw(o, now);
        draw();
      }
    }
  } catch {} // 주인이 다음에 보내는 번호를 듣고 다시 받는다
  following = false;
}
function meet(m) {
  const p = { id: m.id, c: m.c, name: plain(m.name), look: cleanLook(m.look), seen: Date.now(), gone: 0, bub: null, until: 0 };
  p.pos = { x: spot(m.x), z: spot(m.z), a: spot(m.a) };
  peers.set(p.id, p);
  if (away?.id === p.id) {
    away.here = true;
    if (fr && !fr.dead) drop(fr);
  }
  stand(p);
  move(p.e, m);
  paint();
  if (m.t === 'hi') {
    p.e.wave = 1.5;
    snd.pop();
    toast(`<b>${p.name}님</b>이 ${away ? '이 숲에 왔어요' : '놀러 왔어요'}`);
  } else if (!asides) {
    asides = 4;
    asideAt = Date.now() + 500;
  }
}
function part(p) {
  peers.delete(p.id);
  if (!p.e.dead) drop(p.e);
  if (away?.id === p.id) {
    away.here = false;
    friendEnt();
  }
  paint();
}
function stand(p) {
  const e = p.e = add({
    layer: 'peer', live: 1, h: .9, r: .6, near: 1.15, w: 0, to: null, ex: 0, ez: 0, ...p.pos, dead: 0,
    o: P.me(p.look),
    act: () => {
      me.a = Math.atan2(e.x - me.x, e.z - me.z);
      peerCard(p);
    },
  });
  p.pos = e; // 숲을 새로 그려도 서 있던 자리에 다시 선다
  label(e, `<div class="fk"><div class="who">${p.name}</div></div>`, 1.7);
  if (p.bub) e.tag.firstChild.prepend(p.bub);
}
function dressUp(p, look) {
  const l = cleanLook(look);
  if (JSON.stringify(l) === JSON.stringify(p.look)) return;
  p.look = l;
  if (!p.e.dead) drop(p.e);
  stand(p);
}
function move(e, m) {
  const x = spot(m.x), z = spot(m.z), far = Math.hypot(x - e.x, z - e.z), go = Number.isFinite(m.tx);
  Object.assign(e, { act: /^(dance|sit|hand)$/.test(m.p) ? m.p : '', y: m.p === 'sit' && Number.isFinite(m.y) ? clamp(m.y, -.4, .6) : 0, mate: m.p === 'hand' ? m.h : null });
  e.fish = Array.isArray(m.f) && !go ? [spot(m.f[0]), spot(m.f[1]), m.f[2] === 1] : null; // 찌의 자리와, 입질이 왔는지(fish.js)
  if (e.act === 'sit') return Object.assign(e, { x, z, ex: 0, ez: 0, to: null, face: spot(m.a) });
  if (e.act === 'hand' && far < 1.2) return Object.assign(e, { ex: 0, ez: 0, face: null }); // 이끄는 사람의 옆을 내 화면에서 따라간다(play.js)
  e.face = go ? null : spot(m.a);
  if (far > 2.5) Object.assign(e, { x, z, ex: 0, ez: 0 });
  else if (go) Object.assign(e, { ex: x - e.x, ez: z - e.z }); // 어긋난 만큼은 걸으며 맞춘다
  else e.ex = e.ez = 0;
  e.to = go ? { x: spot(m.tx), z: spot(m.tz), r: .05 } : far > .05 ? { x, z, r: .04 } : null;
}
export function peerStep(e, dt, t) {
  const k = Math.min(1, dt * 5);
  e.x += e.ex * k;
  e.z += e.ez * k;
  e.ex *= 1 - k;
  e.ez *= 1 - k;
  walk(e, dt, e.act === 'hand' ? SPEED * 1.25 : SPEED);
  if (!e.to && e.face !== null) e.a = e.face;
  pose(e.o, e, t, dt);
}
// 숲에 막 왔을 때 먼저 온 사람과 겹쳐 서지 않게 비켜 선다. 여럿이 한꺼번에 오면 또 겹칠 수 있어 몇 번 살핀다
const free = (x, z) => ![...peers.values()].some(({ e }) => Math.hypot((e.to ?? e).x - x, ((e.to ?? e).z - z) * .6) < 1);
function aside() {
  if (me.to || me.act || ui.mode || ui.sheet || free(me.x, me.z)) return;
  const turn = Math.random() * 6.283;
  for (let i = 0; i < 24; i++) {
    const r = 1.2 + Math.floor(i / 8) * .8, x = me.x + Math.cos(turn + i * .785) * r * 1.2, z = me.z + Math.sin(turn + i * .785) * r;
    if (z > .9 && free(x, z) && W.inland(x, z) < .85) return goTo(x, z, .08, () => me.a = 0);
  }
}

// ── 말풍선과 감정표현 ──
function bubble(p, el, ms) {
  p.bub?.remove();
  p.bub = el;
  p.size = null;
  p.until = Date.now() + ms;
  if (p === mine) {
    if (!mine.tag) {
      mine.tag = document.createElement('div');
      mine.tag.className = 'tag';
      mine.tag.innerHTML = '<div class="fk"></div>';
    }
    mine.tag.firstChild.replaceChildren(el);
  } else if (!p.e.dead) { p.e.tag.firstChild.prepend(el); }
}
function speak(p, text) {
  const el = document.createElement('div');
  el.className = 'bub';
  el.textContent = text;
  bubble(p, el, 4500 + text.length * 90);
}
// 머리 위에 그림 하나를 띄운다. p가 없으면 나다
export function showPic(p, k, alt = '') {
  const el = new Image();
  el.src = emoPic(k);
  el.alt = alt;
  el.className = 'emo';
  bubble(p ?? mine, el, 3200);
  (p ?? mine).pic = k;
}
function act(p, body, k) {
  showPic(p, k, EMO[k][0]);
  Object.assign(body, EMO[k][1]);
  if (k === 'love') W.burst(body.x, 1.4, body.z, { n: 12, c: ['#ff7189', '#ffb0be', '#fff'], up: 2, sp: 1 });
}
// 나눈 말. 말을 치는 동안에만 자판 위에 보이고, 숲을 떠나면 사라진다
function write(name, text) {
  const line = document.createElement('p'), b = document.createElement('b'), end = log.scrollTop + log.clientHeight > log.scrollHeight - 30;
  b.textContent = name;
  line.append(b, text);
  log.append(line);
  if (log.children.length > 40) log.firstChild.remove();
  if (end) log.scrollTop = log.scrollHeight;
}
export function emote(k) {
  if (!Object.hasOwn(EMO, k)) return;
  act(mine, me, k);
  send({ t: 'emo', k });
  mirror(host.me.id, k, me);
}
export function emotes() {
  emos.innerHTML ||= Object.entries(EMO).map(([k, [l]]) => `<button type="button" data-a="emo" data-v="${k}" aria-label="${l}"><img src="${emoPic(k)}" alt=""></button>`).join('');
  emos.hidden = !emos.hidden;
}
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = [...input.value.trim()].slice(0, TALK_MAX).join('');
  if (!text) return;
  conn ? send({ t: 'say', m: text }) : unsent.push(text);
  speak(mine, text);
  write('나', text);
  heard(null, text);
  log.scrollTop = log.scrollHeight;
  snd.pop();
  input.value = '';
  go.hidden = true;
});
input.maxLength = TALK_MAX;
input.addEventListener('input', () => go.hidden = !input.value.trim());
const typing = (on) => {
  ui.typing = on;
  app.classList.toggle('typing', on);
  log.scrollTop = log.scrollHeight;
};
input.addEventListener('focus', () => typing(true));
input.addEventListener('blur', () => typing(false));
// 단추를 눌러도 자판이 내려가지 않게 한다
form.addEventListener('pointerdown', (e) => e.target.closest('button') && e.preventDefault());
// 다른 곳을 누르면 감정표현을 접는다
app.addEventListener('pointerdown', (e) => form.contains(e.target) || (emos.hidden = true));
$('#live [data-a=emotes]').innerHTML = `<img src="${emoPic('joy')}" alt="">`;
$('#live [data-a=hub]').innerHTML = `<img src="${emoPic('hand')}" alt="">`;
// 아이폰의 자판은 화면을 줄이지 않고 덮는다. 덮은 만큼 말하는 칸을 올린다
const vv = parent.visualViewport;
export let lifted = 0;
const lift = () => app.style.setProperty('--kb', (lifted = Math.max(0, Math.round(parent.innerHeight - vv.height - vv.offsetTop))) + 'px');
if (vv) for (const k of ['resize', 'scroll']) vv.addEventListener(k, lift);
addEventListener('pagehide', () => vv && ['resize', 'scroll'].forEach((k) => vv.removeEventListener(k, lift)));

// 함께 있는 사람이 있을 때만 말하는 칸을 보여 준다
function paint() {
  const n = peers.size, on = n > 0 && !away;
  if (on && !quick.on) push(); // 아직 저장하지 않은 것을 막 온 사람에게 보여 준다
  quick.on = on;
  form.hidden = !n;
  if (!n) {
    playOver();
    emos.hidden = true;
    input.blur();
  }
  input.placeholder = n === 1 ? `${[...peers.values()][0].name}님에게 말하기` : `함께 있는 ${n}명에게 말하기`;
}

// ── 화면을 그릴 때마다 ──
export function liveStep(dt) {
  if (host.view || document.hidden) return;
  playStep(dt);
  const now = Date.now(), idle = now - touched, where = away ? away.id : host.me.id;
  if (idle > ASLEEP) return leaveLive();
  if (where !== room) {
    hangUp();
    forget();
    room = where;
    others = retry = aloneAt = 0;
    asked = near ? now : 0; // 다른 사람이 있으면 묻지 않고 바로 잇는다
    wait = SEC;
  }
  if (!conn && !asking && now - asked > (idle > STILL ? ASK.still : ASK.alone)) ask();
  if (peers.size || others || near && idle < STILL) aloneAt = now;
  if (now - aloneAt > 30 * SEC) { if (ws || next) hangUp(); }
  else if (!next && now > retry && (!ws || now - born > RENEW)) { connect(); }

  for (const p of peers.values()) {
    if (p.gone && now > p.gone || now - p.seen > LOST) part(p);
    else if (p.e.dead) stand(p);
  }
  if (asides && now > asideAt) {
    asides--;
    asideAt = now + 1200;
    aside();
  }
  if (!conn) return;
  // 걸음이 바뀌면 알리고, 걷는 동안에는 1초마다 자리를 맞춘다. 이 숲에 나뿐이면 가끔만 알린다
  const a = at(), gap = now - sent.on, go = a.tx !== undefined;
  const turned = a.p !== sent.p || a.h !== sent.h || a.y !== sent.y || a.f?.join() !== sent.f?.join() || go !== (sent.tx !== undefined) || go && Math.hypot(a.tx - sent.tx, a.tz - sent.tz) > .05 || !go && Math.hypot(a.x - sent.x, a.z - sent.z) > .05;
  if (peers.size && (turned && gap > (me.act === 'hand' ? 500 : 180) || go && gap > SEC || a.v !== sent.v) || gap > BEAT) {
    send({ t: go ? 'go' : 'at', ...a });
    sent = { ...a, look: sent.look, on: now };
  }
  if (peers.size && !ui.sheet) {
    const l = S.look !== sent.ref || now - sent.lookAt > SEC ? JSON.stringify(lookNow()) : sent.look;
    if (l !== sent.look) send({ t: 'look', look: lookNow() });
    Object.assign(sent, { look: l, ref: S.look, lookAt: now });
  }
}
// 말풍선을 머리 위에 두고, 화면 밖으로 나가지 않게 옆으로, 서로 가리지 않게 위로 민다
export function liveTags() {
  const now = Date.now(), all = [];
  for (const p of [mine, ...peers.values()]) {
    if (!p.bub) continue;
    if (now > p.until) {
      p.bub.remove();
      p.bub = null;
      if (p === mine) mine.tag.remove();
      continue;
    }
    const body = p === mine ? me : p.e, [x, y] = W.toScreen(body.x, (body.y || 0) + 1.7, body.z);
    if (p === mine) {
      if (!mine.tag.parentNode) tags.append(mine.tag);
      mine.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      mine.tag.style.display = ui.mode && ui.mode !== 'fish' || ui.sheet ? 'none' : '';
    }
    const { w, h } = p.size ??= { w: p.bub.offsetWidth, h: p.bub.offsetHeight + 6 }, half = w / 2 + 8, out = x < -20 || x > app.clientWidth + 20;
    const mid = out ? x : clamp(x, half, app.clientWidth - half);
    p.bub.style.setProperty('--sx', (mid - x).toFixed(1) + 'px');
    all.push({ p, w, h, mid, y: p === mine ? y : y - NAME });
  }
  all.sort((a, b) => b.y - a.y).forEach((b, i) => {
    const from = b.y;
    for (const o of all.slice(0, i)) if (Math.abs(o.mid - b.mid) < (o.w + b.w) / 2 && b.y > o.y - o.h && b.y - b.h < o.y) b.y = o.y - o.h;
    b.p.bub.style.setProperty('--sy', (b.y - from).toFixed(1) + 'px');
  });
}
