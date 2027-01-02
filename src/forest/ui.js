import { priceOf } from '../../shared/forest.js';
import { seenNotes } from './board.js';
import { $, app, cardEl, sheetEl } from './dom.js';
import { dressed } from './dress.js';
import { emoPic } from './files.js';
import { asks } from './folk.js';
import { setSky } from './forest.js';
import { goal } from './goal.js';
import { BACK, btn, coin, hearts, NEXTI, soft, svg, words, X } from './html.js';
import { clamp } from './models.js';
import { snd } from './sound.js';
import { away, S } from './state.js';
import { charge, net, save } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { drawMe } from './walk.js';

export const toast = (t, img, undo) => {
  const p = document.createElement('p');
  p.innerHTML = (img ? `<img src="${img}" alt="">` : '') + `<span>${t}</span>` + (undo ? '<button data-a="undo">되돌리기</button>' : '');
  p.className = (img ? 'pic ' : '') + (undo ? 'long' : '');
  if (undo) {
    ui.undo = () => {
      p.remove();
      undo();
    };
  }
  const b = $('#toast');
  b.append(p);
  while (b.children.length > 2) b.firstChild.remove();
  setTimeout(() => p.remove(), undo ? 5000 : 2800);
};
export let cardAt = 0;
export const card = (h, k = 'x') => {
  cardAt = performance.now();
  cardEl.innerHTML = '';
  cardEl.dataset.k = k;
  cardEl.style.animation = 'none';
  cardEl.offsetHeight;
  cardEl.style.animation = '';
  cardEl.innerHTML = h;
  ui.card = k;
};
export const closeCard = () => {
  cardEl.innerHTML = '';
  cardEl.dataset.k = '';
  ui.card = '';
  ui.sel = null;
};
export const closeSheet = () => {
  if (ui.sheet === 'look') {
    ui.fit = {};
    drawMe();
    draw();
  }
  if (ui.sheet === 'board') seenNotes();
  sheetEl.innerHTML = '';
  sheetEl.className = '';
  app.classList.remove('tall');
  if (ui.sheet === 'deco' && ui.tryon) {
    ui.tryon = null;
    setSky();
  }
  ui.sheet = '';
  view();
  if (ui.first) dressed();
};
// 카드 맨 위: 그림이 판 밖으로 살짝 나온다
export const top = (img, t, s = '', more = '', hue = '') =>
  `<div class="top"><img class="hero" src="${img}" alt=""><div class="tt"><b>${t}</b>${s ? `<small>${s}</small>` : ''}${more}</div>${hue}${X}</div>`;
export const say = (n, t, bs, o = {}) => {
  snd.chat(o.p ?? 1);
  card(
    `<div class="talk">${
      o.img ? `<div class="arch" style="--c:${soft(o.c, .35)};--d:${soft(o.c, .78)}"><img src="${o.img}" alt=""></div>` : ''
    }<div class="tt"><b>${n}</b>${o.ref ? `<small>${o.ref}</small>` : ''}${o.h === undefined ? '' : hearts(o.h)}</div>${X}</div><p class="say">${words(t)}</p>${
      o.slots ?? ''
    }<div class="btns">${bs.map(([l, a, v, q]) => btn(l, a, v ?? '', q ? 'lite' : '')).join('')}</div>`,
    'say',
  );
};
// 함께 받은 달란트
export const plus = (n) => `<span class="plus">${coin}${n}달란트도 받았어요</span>`;
export const got = (img, t, s, bs, q = '') => {
  closeSheet();
  card(
    `<div class="modal got"><div class="ray"></div><img class="prize" src="${img}" alt=""><b class="tt2">${t}</b><small>${s}</small>${q}<div class="btns col">${
      bs.map(([l, a, v, x]) => btn(l, a, v ?? '', x ? 'plain' : '')).join('')
    }</div></div>`,
    'got',
  );
};
// 살 것을 [종류, 이름]으로 받아 값을 치른다. 값은 shared/forest.js에 있다
export const pay = (...things) => {
  const short = things.reduce((sum, [kind, key]) => sum + priceOf(kind, key), 0) - net.talent;
  if (short > 0) {
    snd.bonk();
    toast(`${short} 달란트가 모자라요. 예배당에서 글을 써 보세요`, th.church());
    return false;
  }
  things.forEach(([kind, key]) => charge(kind, key));
  draw();
  save();
  return true;
};
export const view = () => app.classList.toggle('busy', !!(ui.sheet || ui.mode && ui.mode !== 'tour'));
const DOCK = [['paint', '꾸미기', 'deco'], ['bag', '소지품', 'bag'], ['me', '내 모습', 'look'], ['album', '도감', 'book'], ['folks', '이웃', 'near']];
// 달란트 숫자는 주르륵 바뀐다
let purseN = null;
let purseT;
function purse() {
  const b = $('#purse b'), to = net.talent, from = purseN;
  purseN = to;
  if (from === null || from === to && !purseT || still) {
    clearInterval(purseT);
    purseT = 0;
    b.textContent = to;
    return;
  }
  if (from === to) return;
  clearInterval(purseT);
  const s = +b.textContent || 0, t0 = performance.now();
  purseT = setInterval(() => {
    const k = clamp((performance.now() - t0) / 450);
    b.textContent = Math.round(s + (to - s) * k * (2 - k));
    if (k >= 1) {
      clearInterval(purseT);
      purseT = 0;
    }
  }, 30);
}
// 얻은 것은 소지품으로 들어간다
export const bagHop = () => {
  const i = $('#dock [data-a=bag] img');
  if (!i || still) return;
  i.classList.remove('hop');
  i.offsetWidth;
  i.classList.add('hop');
};
export const paintH = (el, h) => {
  if (el._h !== h) {
    el._h = h;
    el.innerHTML = h;
  }
};
export function draw() {
  purse();
  app.classList.toggle('away', !!away);
  $('#title').textContent = away ? away.name + '님의 숲' : '말씀의숲';
  const nw = net.notes.filter((n) => n.x).length;
  paintH(
    $('#dock'),
    (away ? [['church', '내 숲으로', 'leave'], ['folks', '다른 이웃', 'near'], ['note', '방명록 쓰기', 'write'], ['gift', '선물하기', 'gift', away.id]] : DOCK).map(([i, l, a, v = '']) =>
      `<button data-a="${a}" data-v="${v}"><img src="${
        i === 'me' ? th.me(S.look) : i === 'folks' ? th.folks() : i === 'church' ? th.church() : i === 'note' ? th.board(null, 3) : i === 'gift' ? emoPic('gift') : th.icon(i)
      }" alt="">${i === 'folks' && nw && !away ? `<i class="nw">${nw}</i>` : ''}${l}</button>`
    ).join(''),
  );
  const g = goal();
  paintH($('#hint'), g ? `<img src="${g[3]}" alt=""><span>${g[0]}</span>${g[1] || g[2] ? svg(NEXTI, 16, 3.2) : ''}` : '');
  asks();
}
// 붉은 기와와 금빛 이름표를 단 나무 가판대. 모든 큰 화면이 함께 쓴다. o.hue: 물들일 건물, o.back: 뒤로 갈 곳, o.sub: 이름표에 작게 적을 말, o.pill: 판 위에 띄울 단추
export const stall = (t, h, o = {}) =>
  `${o.pill ?? ''}${
    o.hue ? `<button class="dyeb" data-a="hue" data-v="${o.hue}"><img src="${th.icon('paint')}" alt="">건물 색 바꾸기</button>` : ''
  }<div class="roof"><h2 class="plate">${t}${o.sub ? `<small>${o.sub}</small>` : ''}</h2>${
    o.back ? `<button class="x bk" data-a="${o.back}" aria-label="뒤로">${svg(BACK, 22, 2.8)}</button>` : ''
  }${X}</div><div class="wood">${h}</div>`;
// 나무 위에 깐 종이 한 장: tabs는 종이와 이어지는 갈피표, subs는 종이 맨 위의 작은 갈래
export const pan = (h, o = {}) => `${o.tabs ?? ''}<div class="pan">${o.subs ?? ''}<div class="body ${o.cls ?? ''}">${h}</div></div>`;
// ── 큰 판 ──
export const cell = (img, name, sub, a, v, c = '', i = 0) =>
  `<button class="it ${c}" style="--i:${i}" data-a="${a}" data-v="${v}"><img class="th" src="${img}" alt="">${name}${sub}</button>`;
export const price = (n) => `<span class="pr">${coin}${n}</span>`;
export const own = (t) => `<span class="own">${t}</span>`;
export const tabsH = (list, cur, a) =>
  `<div class="tabs ${list[0][2] ? '' : 'txt'}">${
    list.map(([v, l, img]) => `<button data-a="${a}" data-v="${v}" class="${v === cur ? 'on' : ''}">${img ? `<img src="${img}" alt="">` : ''}${l}</button>`).join('')
  }</div>`;
let pageK = '';
export function sheet(k, h, cls = '', pg = k) {
  const same = ui.sheet === k && pageK === pg, y = same ? $('#sheet .body')?.scrollTop : 0, tx = ui.sheet === k ? $('#sheet .tabs')?.scrollLeft : 0;
  closeCard();
  sheetEl.innerHTML = h;
  sheetEl.className = cls + (same ? '' : ' first');
  app.classList.toggle('tall', /tall/.test(cls));
  const board = /^(board|write)$/;
  sheetEl.style.animation = ui.sheet === k || board.test(ui.sheet) && board.test(k) ? 'none' : '';
  ui.sheet = k;
  pageK = pg;
  const b = $('#sheet .body'), t = $('#sheet .tabs');
  if (b && y) b.scrollTop = y;
  if (t) {
    t.scrollLeft = tx || 0;
    const o = t.querySelector('.on');
    if (o && (o.offsetLeft + o.offsetWidth > t.scrollLeft + t.clientWidth || o.offsetLeft < t.scrollLeft)) t.scrollLeft = o.offsetLeft - 60;
  }
  view();
}
export const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
