import { FIRE, priceOf } from '../../shared/forest.js';
import { cho, DECKS, FACES, QUIZ, TOPICS } from './cards.js';
import { $, app } from './dom.js';
import { emoPic } from './files.js';
import { shoreWith } from './fish.js';
import { blocked } from './forest.js';
import { host } from './host.js';
import { btn, esc, X } from './html.js';
import { peers, send, showPic } from './live.js';
import * as K from './models.js';
import { BAITS, clamp, DECO, mesh } from './models.js';
import { add, clear, poke, Z } from './scene.js';
import { pic } from './shop.js';
import { snd, sound } from './sound.js';
import { away, D, josa, now, pick, S } from './state.js';
import { baitIn, buyBait, giveItem, net, takeGifts, feedFire } from './sync.js';
import { nameOf, th } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, closeCard, draw, toast, top } from './ui.js';
import { beatOf, goTo, me, rise } from './walk.js';
import * as W from './world.js';

// ── 함께하기 ──
// 춤, 손잡고 걷기, 앉기, 모닥불, 가위바위보, 나눔 카드, 초성 퀴즈, 합주, 선물.
// 서로에게 보내는 것은 모두 { t: 'do', k: 종류 }이고 서버는 그대로 전하기만 한다. 그래서 받는 쪽에서 올바른지 살핀다

const say = (k, more) => send({ t: 'do', k, ...more });
const bodyOf = (id) => id === host.me.id ? me : peers.get(id)?.e;

// 사람을 눌렀을 때. 함께 할 일을 고른다
let who = null;
const cell = (k, l, a, v = '', img = emoPic(k)) => `<button class="it" data-a="${a}" data-v="${v}"><img class="th emoji" src="${img}" alt="">${l}</button>`;
export function peerCard(p) {
  who = p.id;
  snd.pop();
  card(
    top(th.bust(p.look, JSON.stringify(p.look)), `${p.name}님`, '무엇을 함께 할까요?')
      + `<div class="pick">${cell('wave', '인사하기', 'emo1', 'wave')}${cell('dance', '함께 춤추기', 'invite', 'dance')}${cell('hand', '손잡고 걷기', 'invite', 'hand')}${
        cell('scissors', '가위바위보', 'invite', 'rps')
      }${cell('gift', '선물하기', 'gift', p.id)}${cell('love', '사랑해요', 'emo1', 'love')}${cell('', '함께 낚시하기', 'invite', 'fish', th.rod())}${cell('', '미끼 부탁하기', 'beg', p.id, th.bait('shrimp'))}</div>`,
    'peer',
  );
}
export function hubCard() {
  const f = fire();
  card(
    `<div class="top"><div class="tt"><b>함께하기</b></div>${X}</div><div class="pick">${cell('fire', f.until > now() ? '모닥불에 앉기' : '모닥불 피우기', 'fire')}${
      cell('dance', '다 같이 춤추기', 'dance')
    }${cell('topic', '나눔 카드', 'decks')}${cell('quiz', '초성 퀴즈', 'quiz')}${cell('band', '합주하기', 'band')}${away ? cell('gift', '주인에게 선물', 'gift', away.id) : ''}</div>`,
    'hub',
  );
}

// ── 함께 하자고 묻기 ──
const ASK = { dance: '함께 춤추자고 해요', hand: '손잡고 걷자고 해요', rps: '가위바위보 하자고 해요', fish: '함께 낚시하자고 해요', bait: '미끼를 부탁해요' };
const LIFE = 20000;
let asked = null; // 내가 받은 물음
let mine = {}; // 내가 물은 것: 무엇을 → 누구에게, 언제까지
export function invite(w, more) {
  const p = peers.get(who);
  closeCard();
  if (!p) return toast('그사이 숲을 떠났어요');
  mine[w] = { id: p.id, until: Date.now() + LIFE };
  say('ask', { to: p.c, w, ...more });
  toast(`${p.name}님에게 물어보았어요`);
}
// 미끼를 부탁한다. id가 없으면 함께 있는 사람이 하나일 때는 그 사람에게, 여럿이면 골라서 부탁한다
let begTo = '';
export function beg(id) {
  begTo = id;
  card(
    `<div class="top"><div class="tt"><b>어떤 미끼를 부탁할까요?</b><small>${id ? `${peers.get(id)?.name}님` : '함께 있는 사람'}이 달란트로 사 줄 수 있어요</small></div>${X}</div><div class="pick">${
      Object.entries(BAITS).map(([b, name]) => `<button class="it" data-a="beg1" data-v="${b}"><img class="th" src="${th.bait(b)}" alt="">${name}</button>`).join('')
    }</div>`,
    'beg',
  );
}
export function begFor(b) {
  const all = [...peers.values()], id = begTo || all.length === 1 && all[0].id;
  if (id || !all.length) return begSend(`${b}:${id}`);
  card(
    `<div class="top"><div class="tt"><b>누구에게 부탁할까요?</b><small>${BAITS[b]} 미끼</small></div>${X}</div><div class="pick gifts">${
      all.map((p) => `<button class="it" data-a="beg2" data-v="${b}:${p.id}"><img class="th" src="${th.bust(p.look, JSON.stringify(p.look))}" alt="">${p.name}</button>`).join('')
    }</div>`,
    'beg',
  );
}
export function begSend(v) {
  const [b, id] = v.split(':');
  who = id;
  invite('bait', { b });
}
async function treat(p, b) {
  try {
    if (net.talent < priceOf('bait', b)) throw { code: 'poor' };
    await buyBait(p.id, b);
    say('gift', { to: p.c });
    snd.yay();
    W.love(p.e.x, 1.5, p.e.z, 8);
    toast(`${p.name}님에게 ${BAITS[b]} 미끼를 사 주었어요`, th.bait(b));
    draw();
  } catch (e) {
    say('no', { to: p.c, w: 'bait' });
    snd.bonk();
    toast(host.errorText(e));
  }
}
export function answer(yes) {
  const q = asked;
  asked = null;
  banner();
  const p = q && peers.get(q.id);
  if (!p) return;
  if (yes && q.w === 'bait') return treat(p, q.b);
  say(yes ? 'yes' : 'no', { to: p.c, w: q.w });
  if (yes) begin(q.w, p, false);
}
// 물은 사람(lead)과 답한 사람의 화면에서 함께 시작한다
function begin(w, p, lead) {
  snd.yay();
  if (w === 'dance') {
    if (!lead) return dance(true);
    const e = p.e, s = e.x > me.x ? -1 : 1;
    goTo(e.x + .8 * s, e.z, .1, () => dance(true));
  }
  if (w === 'hand') {
    rise();
    if (lead) return toast(`걸으면 ${p.name}님이 손잡고 함께 가요`);
    Object.assign(me, { act: 'hand', mate: p.id, to: null, chase: null });
    toast(`${p.name}님을 따라가요. 땅을 누르면 손을 놓아요`);
  }
  if (w === 'rps') rpsCard(p);
  if (w === 'fish') shoreWith(lead ? me : p.e, lead);
}

// ── 춤 ──
// 모두 같은 시계(서버의 시간)로 춰서 따로 맞추지 않아도 박자가 같다
export function dance(quiet) {
  closeCard();
  rise();
  Object.assign(me, { act: 'dance', a: 0, to: null, chase: null });
  if (!quiet) say('dance');
}
// 네 박씩 네 마디. 반 박마다 한 음이고 0은 쉰다
const TUNE = [72, 0, 76, 79, 0, 76, 79, 81, 84, 0, 81, 79, 76, 0, 74, 0, 72, 0, 76, 79, 0, 84, 81, 79, 76, 74, 76, 79, 72, 0, 72, 0];
const BASS = [60, 57, 65, 67];
let beat = 0;
function music(on) {
  sound.duck(on);
  if (!on) return;
  const b = Math.floor(beatOf() * 2);
  if (b === beat) return;
  beat = b;
  const i = b % 32;
  if (TUNE[i]) snd.tune('mar', TUNE[i], .15);
  if (i % 4 === 0) snd.tune('glo', BASS[i >> 3] + 12, .06);
  if (i % 4 === 2) snd.beat();
}

// ── 앉기 ──
const SIT_Y = { picnic: -.2, booth: -.2, parasol: -.2, tea: .03, swing: .13 }; // 앉는 곳의 높이. 없으면 벤치와 같다
const SIT_X = { swing: 0, hammock: 0, tea: .54 }; // 두 자리가 가운데에서 떨어진 만큼
const taken = (x, z) => [...peers.values()].some(({ e }) => e.act === 'sit' && Math.hypot(e.x - x, e.z - z) < .3);
function settle(x, z, y, a) {
  rise();
  Object.assign(me, { act: 'sit', x, z, y, a, to: null, chase: null });
  snd.pop();
}
export const canSit = (i) => !!DECO[i.t]?.sit;
export function sitOn(i) {
  closeCard();
  const a = (i.r || 0) * Math.PI / 2, dx = SIT_X[i.t] ?? (DECO[i.t].w === 2 ? .27 : 0);
  const seat = (dx ? [-dx, dx] : [0]).map((d) => [i.x + Math.cos(a) * d + Math.sin(a) * .05, i.z - Math.sin(a) * d + Math.cos(a) * .05]).find(([x, z]) => !taken(x, z));
  if (!seat) return toast('자리가 모두 찼어요');
  settle(...seat, SIT_Y[i.t] ?? .09, a);
}

// ── 모닥불 ──
// 숲마다 하나이고, 앞쪽의 빈 곳에 선다. 모두의 화면에서 같은 자리가 되도록 숲의 모습만 보고 고른다
const SEATS = 7, ROUND = 1.12;
const fire = () => (away ? away.fire : net.fire) ?? { paid: 0, until: 0 };
let fireE = null;
let lit = false;
let check = 0;
export const fireFits = (x, z) => !blocked(x, z) && Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * .785) * ROUND, z + Math.sin(i * .785) * ROUND]).every(([a, b]) => !blocked(a, b));
function spot() {
  const put = D.spots.fire;
  if (put && fireFits(...put)) return put;
  for (let r = 0; r < 5; r++) {
    for (const x of [0, -.9, .9, -1.8, 1.8, -2.7, 2.7]) {
      const z = 3.4 + (r % 2 ? 1 : -1) * Math.ceil(r / 2) * .7;
      if (fireFits(x, z)) return [x, z];
    }
  }
  return [0, 3.6];
}
export function drawFire() {
  const f = fire();
  clear('fire');
  fireE = null;
  lit = f.until > now();
  if (!lit && !f.paid) return;
  const [x, z] = spot(), wood = DECO.fire.p();
  fireE = add({
    layer: 'fire',
    x,
    z,
    h: .25,
    r: .7,
    near: 1.3,
    solid: .42,
    o: mesh([
      ...wood.slice(0, 11),
      ...lit ? wood.slice(11).map(([g, c, p, r, ...q]) => [g, c, [p[0], p[1], p[2]], r.map((v) => v * 1.45), ...q]) : [],
      ...Array.from({ length: SEATS }, (_, i) => {
        const a = (i + .5) / SEATS * 6.283;
        return [[K.RB(.36, .24, .3, .08), '#a9794f', [Math.cos(a) * ROUND, .12, Math.sin(a) * ROUND], , [0, -a, 0]], [K.RB(.3, .03, .24, .01), '#e3bd8a', [Math.cos(a) * ROUND, .245, Math.sin(a) * ROUND], , [0, -a, 0]]];
      }).flat(),
    ]),
    act: () => fire().until > now() ? sitFire() : fireCard(),
  });
}
export const fireLight = () => fireE && lit ? [[fireE.x, .7, fireE.z + .3]] : [];
function sitFire() {
  const seat = Array.from({ length: SEATS }, (_, i) => (i + .5) / SEATS * 6.283).map((a) => [fireE.x + Math.cos(a) * ROUND, fireE.z + Math.sin(a) * ROUND])
    .filter(([x, z]) => !taken(x, z)).sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z))[0];
  if (!seat) return toast('자리가 모두 찼어요');
  settle(...seat, -.01, Math.atan2(fireE.x - seat[0], fireE.z - seat[1]));
}
export function fireCard() {
  const f = fire();
  if (f.until > now()) {
    closeCard();
    drawFire();
    return goTo(fireE.x, fireE.z, 1.3, sitFire);
  }
  const n = FIRE.goal / FIRE.step, have = f.paid / FIRE.step;
  card(
    top(emoPic('fire'), '모닥불 피우기', `${FIRE.goal}달란트가 모이면 ${FIRE.time / 60000}분 동안 타올라요`, `<div class="dots">${Array.from({ length: n }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</div>`)
      + `<div class="btns">${btn('보태기', 'feed', '', '', FIRE.step)}</div>`,
    'fire',
  );
}
export async function feed() {
  if (net.talent < FIRE.step) return snd.bonk(), toast('달란트가 모자라요');
  try {
    const where = away, f = await feedFire((away ?? host.me).id);
    if (where !== away) return;
    say('fire', { f });
    warm(f);
    draw();
    if (f.until) fireCard();
    else if (ui.card === 'fire') fireCard();
  } catch (e) {
    toast(host.errorText(e));
  }
}
function warm(f) {
  const was = lit;
  Object.assign(away ?? net, { fire: f });
  drawFire();
  poke(fireE, 8);
  snd.coin();
  if (lit && !was) {
    snd.yay();
    W.burst(fireE.x, .8, fireE.z, { n: 40, c: ['#ffce6b', '#ff9b4a', '#fff0a8'], up: 4, sp: 1.6 });
    toast('모닥불이 타올랐어요. 둘러앉아 보세요', emoPic('fire'));
  }
}

// ── 가위바위보 ──
const HANDS = ['rock', 'scissors', 'paper'], HANDN = ['바위', '가위', '보'];
let match = null;
function rpsCard(p) {
  match = { id: p.id, me: null, you: null, until: Date.now() + 25000 };
  card(
    `<div class="top"><div class="tt"><b>가위바위보</b><small>${p.name}님과 겨뤄요</small></div>${X}</div><div class="pick">${[1, 0, 2].map((i) => cell(HANDS[i], HANDN[i], 'throw', i)).join('')}</div>`,
    'rps',
  );
}
export function throwHand(v) {
  const p = match && peers.get(match.id);
  closeCard();
  if (!p) return match = null;
  match.me = +v;
  say('rps', { to: p.c, v: +v });
  if (match.you === null) toast(`${p.name}님이 내기를 기다려요`);
  else judge(p);
}
function judge(p) {
  const { me: a, you: b } = match, won = (b - a + 3) % 3; // 바위(0)는 가위(1)를, 가위는 보(2)를, 보는 바위를 이긴다
  match = null;
  reveal(null, a, won);
  reveal(p, b, won && 3 - won);
  say('hand', { v: a, won });
  toast(won === 0 ? '비겼어요. 한 판 더 해 보세요' : won === 1 ? `${p.name}님을 이겼어요` : `${p.name}님이 이겼어요`, emoPic(HANDS[a]));
  won === 1 ? snd.yay() : snd.pop();
}
// won: 1이면 이겼고 2면 졌다
const reveal = (p, v, won) => {
  showPic(p, HANDS[v]);
  Object.assign(p ? p.e : me, won === 1 ? { cheer: 2, hop: .7 } : won === 2 ? { bow: 2 } : {});
};

// ── 나눔 카드와 초성 퀴즈 ──
let topic = null; // 지금 나누는 물음
let quiz = null; // 지금 푸는 문제. mine이면 내가 낸 것이라 맞힌 사람을 내가 정한다
const fresh1 = (n, seen) => {
  if (seen.length >= n) seen.length = 0;
  const i = pick(Array.from({ length: n }, (_, i) => i).filter((i) => !seen.includes(i)));
  seen.push(i);
  return i;
};
const seenT = [], seenQ = [];
// 어떤 갈래의 카드를 뽑을지 고른다
export function deckCard() {
  card(
    `<div class="top"><div class="tt"><b>나눔 카드</b><small>마음에 드는 카드를 뽑아 보세요</small></div>${X}</div><div class="pick decks">${
      Object.entries(DECKS).map(([k, [l, , c]]) => `<button class="it" style="background:${c}" data-a="topic" data-v="${k}"><img class="th emoji" src="${emoPic(k)}" alt="">${l}</button>`).join('')
    }</div><div class="btns">${btn('아무 카드나 뽑기', 'topic')}</div>`,
    'decks',
  );
}
const here = () => [host.me.id, ...peers.keys()];
const nameIs = (id) => id === host.me.id ? '나' : `${peers.get(id)?.name ?? '떠난 사람'}님`;
export function newTopic(deck) {
  closeCard();
  const all = TOPICS.map((_, i) => i).filter((i) => !deck || TOPICS[i][0] === deck);
  if (all.every((i) => seenT.includes(i))) seenT.splice(0);
  const i = pick(all.filter((i) => !seenT.includes(i))), who = pick(here());
  say('topic', { i, who });
  setTopic(i, who, '내가');
}
// who: 카드가 고른 사람. 주인공이거나, 이어 말하기를 처음 할 사람이다
function setTopic(i, who, by) {
  if (!seenT.includes(i)) seenT.push(i);
  quiz = null;
  topic = { i, k: TOPICS[i][0], who, by, votes: {}, lines: [], isNew: true };
  snd.paper();
  const b = topic.k === 'star' && bodyOf(who);
  if (b) {
    Object.assign(b, { cheer: 2.4, hop: .7 });
    W.burst(b.x, 1.5, b.z, { n: 30, c: ['#ffe27a', '#fff', '#ffb3c9'], up: 3.4, sp: 1.6 });
  }
  banner();
}
// 답을 고른다. 모두 고르거나 20초가 지나면 한꺼번에 연다
export function vote(v) {
  if (!topic || topic.open) return;
  say('vote', { i: topic.i, v: +v });
  voted(host.me.id, +v);
}
function voted(id, v) {
  const t = topic;
  if (t.open || !int(v, { pick: 2, face: FACES.length, act: 1 }[t.k] ?? 0)) return;
  t.votes[id] = v;
  t.until ??= Date.now() + 20000;
  if (t.k === 'act') {
    const b = bodyOf(id);
    if (b) Object.assign(b, { cheer: 1.6, hop: .7 });
  }
  snd.pop();
  here().every((id) => id in t.votes) ? reveals() : banner();
}
function reveals() {
  const t = topic, ids = here().filter((id) => id in t.votes), same = ids.length > 1 && ids.every((id) => t.votes[id] === t.votes[ids[0]]);
  t.open = true;
  t.same = same;
  for (const id of ids) {
    const b = bodyOf(id);
    if (t.k === 'face') showPic(peers.get(id), FACES[t.votes[id]]);
    if (same) W.love(b.x, 1.5, b.z, 7);
  }
  same ? snd.yay() : snd.coin();
  banner();
}
// 이어 말하기: 누가 말하면 이야기에 붙이고, 그다음 사람에게 차례를 넘긴다
function chained(id, text) {
  topic.lines.push([id, text]);
  const all = here().sort();
  topic.who = all[(all.indexOf(id) + 1) % all.length];
  snd.coin();
  banner();
}
function topicHtml() {
  const t = topic, [, q, two] = TOPICS[t.i], [name, how, c] = DECKS[t.k], voters = Object.keys(t.votes), done = host.me.id in t.votes;
  const who = (v) => voters.filter((id) => t.votes[id] === v).map(nameIs).join(', ');
  const wait = `<small>${voters.length}명이 골랐어요. ${done ? '다른 사람을 기다려요' : '나도 골라 주세요'}</small>`;
  const body = {
    pick: () => `<div class="two">${two.map((l, v) => `<button data-a="vote" data-v="${v}" class="${t.votes[host.me.id] === v ? 'on' : ''}">${l}${t.open ? `<small>${who(v) || '아무도 없어요'}</small>` : ''}</button>`).join('<i>또는</i>')}</div>`
      + (t.open ? t.same ? '<small>모두 마음이 통했어요!</small>' : '<small>왜 골랐는지 이야기해 보세요</small>' : voters.length ? wait : ''),
    face: () => `<div class="faces">${FACES.map((k, v) => `<button data-a="vote" data-v="${v}" class="${t.votes[host.me.id] === v ? 'on' : ''}"><img src="${emoPic(k)}" alt="">${t.open && who(v) ? `<small>${who(v)}</small>` : ''}</button>`).join('')}</div>`
      + (t.open ? t.same ? '<small>모두 같은 표정이에요!</small>' : '<small>왜 이 표정인지 이야기해 보세요</small>' : voters.length ? wait : ''),
    chain: () => `<p class="tale">${t.lines.slice(-4).map(([id, l]) => `<span><b>${nameIs(id)}</b> ${esc(l)}</span>`).join('')}</p><small class="turn">${t.who === host.me.id ? '내 차례예요. 아래에 이어서 말해 보세요' : `${nameIs(t.who)} 차례예요`}</small>`,
    star: () => `<div class="btns">${btn('박수 보내기', 'emo1', 'clap')}</div>`,
    act: () => (t.open ? '<small>모두 해냈어요!</small>' : `<div class="btns">${btn(done ? '했어요 ✓' : '했어요', 'vote', 0, done ? 'lite' : '')}</div>`) + (voters.length && !t.open ? `<small>${voters.map(nameIs).join(', ')}</small>` : ''),
    dream: () => '',
  }[t.k]();
  const html = `<div class="pc deck ${t.isNew ? 'flip' : ''}" style="--deck:${c}"><img class="dk" src="${emoPic(t.k)}" alt=""><small>${t.by} 뽑은 ${name}</small>${closeX}${
    t.k === 'star' ? `<strong>오늘의 주인공은 ${nameIs(t.who)}!</strong>` : ''
  }<p>${q}${t.k === 'chain' ? '…' : ''}</p>${body}${t.k === 'star' || t.open || t.lines.length || voters.length ? '' : `<small>${how}</small>`}<button class="next" data-a="topic">다른 카드 뽑기</button></div>`;
  t.isNew = false;
  return html;
}
export function newQuiz() {
  closeCard();
  const i = fresh1(QUIZ.length, seenQ);
  say('quiz', { i });
  setQuiz(i, true);
}
function setQuiz(i, own) {
  topic = null;
  quiz = { i, own, until: Date.now() + 90000 };
  snd.paper();
  banner();
}
// 누가 말할 때마다 부른다
export function heard(p, text) {
  if (topic?.k === 'chain') chained(p ? p.id : host.me.id, text);
  if (!quiz?.own || quiz.done || !text.replace(/\s/g, '').includes(QUIZ[quiz.i][0])) return;
  say('won', { i: quiz.i, who: p ? p.id : host.me.id });
  solved(p ? p.id : host.me.id);
}
function solved(id) {
  const b = bodyOf(id);
  quiz.done = id ? id === host.me.id ? '내가 맞혔어요' : `${peers.get(id)?.name ?? '누군가'}님이 맞혔어요` : '아무도 맞히지 못했어요';
  quiz.until = Date.now() + 15000;
  if (b) {
    Object.assign(b, { cheer: 2.4, hop: .7 });
    W.burst(b.x, 1.4, b.z, { n: 26, up: 3, sp: 1.6 });
  }
  id ? snd.yay() : snd.pop();
  banner();
}
export function endPlay() {
  topic = quiz = null;
  banner();
}
// 화면 위쪽의 알림판: 받은 물음, 나눔 카드, 퀴즈
const board = $('#play');
const closeX = '<button class="x" data-a="endplay" aria-label="닫기">' + X.replace(/^<button[^>]*>/, '');
function banner() {
  const p = asked && peers.get(asked.id);
  board.innerHTML = (p ? `<div class="pc"><p><b>${p.name}님</b>이 ${asked.w === 'bait' ? BAITS[asked.b] + ' ' : ''}${ASK[asked.w]}</p><div class="btns">${asked.w === 'bait' ? btn('사 주기', 'yes', '', '', priceOf('bait', asked.b)) : btn('좋아요', 'yes')}${btn('다음에', 'no', '', 'lite')}</div></div>` : '')
    + (topic ? topicHtml() : '')
    + (quiz
      ? `<div class="pc"><small>${QUIZ[quiz.i][1]}</small>${closeX}<p class="cho">${quiz.done ? QUIZ[quiz.i][0] : cho(QUIZ[quiz.i][0])}</p>${
        quiz.done ? `<small>${quiz.done}</small><div class="btns">${btn('한 문제 더', 'quiz', '', 'lite')}</div>` : '<small>아는 사람은 답을 말해 보세요</small>'
      }</div>`
      : '');
  app.classList.toggle('playing', !!board.innerHTML);
}

// ── 합주 ──
const BAND = [['mar', '마림바', 0], ['glo', '종', 12], ['flu', '피리', 0], ['cla', '클라리넷', -12]];
const SCALE = [72, 74, 76, 77, 79, 81, 83, 84], KEYS = ['도', '레', '미', '파', '솔', '라', '시', '도'];
const keys = $('#band');
let tool = 0;
export function band() {
  closeCard();
  keys.hidden = !keys.hidden;
  bandDraw();
}
const bandDraw = () => {
  keys.innerHTML = `<button type="button" data-a="tool2">${BAND[tool][1]}</button>` + KEYS.map((l, i) => `<button type="button" class="k" data-n="${i}" style="--h:${i * 42}">${l}</button>`).join('');
};
export const nextTool = () => {
  tool = (tool + 1) % BAND.length;
  bandDraw();
};
keys.addEventListener('pointerdown', (e) => {
  const n = e.target.dataset.n;
  if (n === undefined) return;
  strike(me, +n, tool);
  say('note', { n: +n, i: tool });
});
function strike(b, n, i) {
  const [k, , up] = BAND[i];
  snd.tune(k, SCALE[n] + up, .2);
  W.burst(b.x, 1.5, b.z, { n: 2, c: [`hsl(${n * 42},80%,62%)`], up: 2, sp: .5, size: .08, g: 1.5, life: .9 });
}

// ── 선물 ──
let to = null;
export function giftCard(id) {
  to = { id, name: id === away?.id ? away.name : peers.get(id)?.name };
  const have = Object.keys(S.stock).filter((k) => S.stock[k] > 0);
  card(
    `<div class="top"><div class="tt"><b>${to.name}님에게 선물하기</b><small>${
      have.length ? '소지품에 있는 소품을 골라 주세요' : '소지품에 소품이 없어요. 숲에 놓은 소품을 보관하면 선물할 수 있어요'
    }</small></div>${X}</div>${have.length ? `<div class="pick gifts">${
      have.map((k) => `<button class="it" data-a="gift1" data-v="${k}"><img class="th" src="${pic(k)}" alt="">${nameOf({ t: k })}<small>${S.stock[k]}개</small></button>`).join('')
    }</div>` : ''}`,
    'gift',
  );
}
export function giftSure(k) {
  const name = nameOf({ t: k });
  card(top(pic(k), name, `${to.name}님에게 줄까요?`) + `<div class="btns">${btn('그만두기', 'close', '', 'lite')}${btn('선물하기', 'gift2', k)}</div>`, 'gift1');
}
export async function giftSend(k) {
  const who = to;
  closeCard();
  try {
    await giveItem(who.id, k);
    snd.yay();
    toast(`${who.name}님에게 ${nameOf({ t: k })}${josa(nameOf({ t: k }), '을', '를').slice(nameOf({ t: k }).length)} 선물했어요`, pic(k));
    const p = peers.get(who.id);
    if (p) say('gift', { to: p.c }), W.love(p.e.x, 1.5, p.e.z, 8);
  } catch (e) {
    toast(host.errorText(e));
  }
}
// 받은 선물을 소지품에 넣었다고 알린다
export function unwrap(list) {
  if (!list?.length) return;
  const g = list[0], b = baitIn(g.item), more = list.length > 1 ? ` 외 ${list.length - 1}개` : '';
  snd.yay();
  if (b) return toast(`<b>${g.name}님</b>이 ${BAITS[b]} 미끼${more}를 사 주었어요. 바다를 눌러 낚시해 보세요`, th.bait(b));
  toast(`<b>${g.name}님</b>이 ${nameOf({ t: g.item })}${more}를 선물했어요. 소지품에 있어요`, pic(g.item));
}

// ── 들은 것 ──
const int = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
export function hearDo(p, m) {
  if (m.k === 'ask' && Object.hasOwn(ASK, m.w)) {
    if (asked && asked.id !== p.id) return say('no', { to: p.c, w: m.w });
    if (m.w === 'bait' && !(typeof m.b === 'string' && Object.hasOwn(BAITS, m.b))) return;
    asked = { id: p.id, w: m.w, b: m.b, until: Date.now() + LIFE };
    snd.pop();
    return banner();
  }
  if (m.k === 'yes' || m.k === 'no') {
    const q = Object.hasOwn(mine, m.w) && mine[m.w];
    if (!q || q.id !== p.id || Date.now() > q.until + 2000) return;
    delete mine[m.w];
    return m.k === 'yes' ? begin(m.w, p, true) : toast(`${p.name}님은 다음에 하고 싶대요`);
  }
  if (m.k === 'dance' && me.act !== 'dance') toast(`<b>${p.name}님</b>이 춤을 춰요. 함께하기에서 같이 출 수 있어요`, emoPic('dance'));
  if (m.k === 'rps' && match?.id === p.id && int(m.v, 3)) {
    match.you = m.v;
    if (match.me !== null) judge(p);
  }
  if (m.k === 'hand' && int(m.v, 3) && !(Date.now() < p.until && p.pic === HANDS[m.v])) reveal(p, m.v, m.won);
  if (m.k === 'topic' && int(m.i, TOPICS.length)) setTopic(m.i, here().includes(m.who) ? m.who : p.id, `${p.name}님이`);
  if (m.k === 'vote' && topic && topic.i === m.i) voted(p.id, m.v);
  if (m.k === 'quiz' && int(m.i, QUIZ.length)) setQuiz(m.i, false);
  if (m.k === 'won' && quiz && quiz.i === m.i && !quiz.done) solved(m.who);
  if (m.k === 'note' && int(m.n, 8) && int(m.i, BAND.length)) strike(p.e, m.n, m.i);
  if (m.k === 'gift') takeGifts().then(unwrap).catch(() => {});
  if (m.k === 'fire' && Number.isFinite(m.f?.paid) && Number.isFinite(m.f.until)) {
    warm({ paid: clamp(m.f.paid, 0, FIRE.goal), until: Math.min(m.f.until, now() + FIRE.time) });
    if (ui.card === 'fire') lit ? closeCard() : fireCard();
  }
}
// 숲을 떠나거나 모두 가면 하던 것을 그친다
export function playOver() {
  asked = topic = quiz = match = null;
  mine = {};
  keys.hidden = true;
  if (me.act === 'hand') rise();
  if (/^(peer|hub|rps|decks|gift|gift1|beg)$/.test(ui.card)) closeCard();
  banner();
}

// ── 화면을 그릴 때마다 ──
export function playStep(dt) {
  const all = [me, ...[...peers.values()].map((p) => p.e)];
  // 손을 잡으면 이끄는 사람의 옆을 따라간다
  for (const b of all) {
    if (b.act !== 'hand') continue;
    const e = bodyOf(b.mate);
    if (!e || e === b) b === me && rise();
    else {
      const side = Math.cos(e.a) * (b.x - e.x) - Math.sin(e.a) * (b.z - e.z) < 0 ? -1 : 1, x = e.x + Math.cos(e.a) * .62 * side, z = e.z - Math.sin(e.a) * .62 * side;
      if (Math.hypot(x - b.x, z - b.z) > .14) b.to = { x, z, r: .05 };
      else if (!b.to) b.a = e.a;
    }
  }
  for (const b of all) b.arm = 0;
  for (const b of all) {
    const o = b.act === 'hand' && bodyOf(b.mate);
    if (!o || Math.hypot(o.x - b.x, o.z - b.z) > 1.1) continue;
    for (const [p, q] of [[b, o], [o, b]]) p.arm = Math.cos(p.a) * (q.x - p.x) - Math.sin(p.a) * (q.z - p.z) < 0 ? -1 : 1;
  }
  music(all.some((b) => b.act === 'dance'));
  // 소품을 놓거나 치우면 모닥불의 자리가 달라진다
  if ((check -= dt) < 0) {
    check = 1;
    const f = fire(), on = f.until > now() || f.paid > 0;
    if (!!fireE !== on || fireE && (fireE.dead || lit !== f.until > now() || spot().join() !== [fireE.x, fireE.z].join())) drawFire();
  }
  if (fireE) {
    if (lit && fire().until <= now()) {
      away ? away.fire = { paid: 0, until: 0 } : net.fire = { paid: 0, until: 0 };
      drawFire();
      toast('모닥불이 꺼졌어요');
    } else if (lit && Math.random() < dt * 9) W.burst(fireE.x, .5, fireE.z, { n: 1, c: ['#ffce6b', '#ff9b4a'], up: 1.5, sp: .25, size: .055, g: -.6, life: 1 });
  }
  const at = Date.now();
  if (asked && (at > asked.until || !peers.has(asked.id))) asked = null, banner();
  if (match && at > match.until) match = null, ui.card === 'rps' && closeCard();
  if (topic?.until && !topic.open && topic.k !== 'act' && (at > topic.until || here().every((id) => id in topic.votes))) reveals();
  if (quiz && at > quiz.until) {
    if (!quiz.done) solved(null);
    else quiz = null, banner();
  }
}
// 같은 감정표현을 곧바로 따라 하면 마음이 통한다
let last = {};
export function mirror(id, k, body) {
  const other = last;
  last = { id, k, at: Date.now() };
  if (other.k !== k || other.id === id || Date.now() - other.at > 6000) return;
  const o = bodyOf(other.id);
  if (!o) return;
  for (const b of [o, body]) W.love(b.x, 1.5, b.z, 7);
  snd.coin();
}
