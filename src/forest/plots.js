import { fedUp, FULL, HOUR, priceOf, WATERS, WATERS_ALL } from '../../shared/forest.js';
import { rainSoon } from './chapel.js';
import { $, $$, cardEl } from './dom.js';
import { HUE } from './dye.js';
import { addDye } from './folk.js';
import { plotEnt, rest, thirsty, wetness } from './forest.js';
import { host } from './host.js';
import { btn, coin, X } from './html.js';
import { clamp, CROPS, FLOWERS } from './models.js';
import { ents, PIT, poke, spotOf } from './scene.js';
import { snd } from './sound.js';
import { away, D, josa, enrich, now, S, SOON, sprout } from './state.js';
import { save, waterFor } from './sync.js';
import { th } from './thumbs.js';
import { mustGrow } from './trees.js';
import { ui } from './ui-state.js';
import { bagHop, card, closeCard, draw, got, pay, toast, top } from './ui.js';
import { fr, me } from './walk.js';
import * as W from './world.js';

// i를 넣어 네모로 붙어 있는 네 칸에 같은 작물이 다 자랐으면 그 번호들
const block = (i) => {
  const k = S.plots[i].k, at = S.plots.map((_, j) => spotOf('plot' + j)), near = (a, b) => Math.abs(a - b) < .05;
  const ripe = at.map((_, j) => j).filter((j) => S.plots[j]?.k === k && S.plots[j].s === FULL && S.plots[j].g === undefined);
  for (const a of ripe) {
    const b = [[0, 0], [0, PIT], [PIT, 0], [PIT, PIT]].map(([x, z]) => ripe.find((j) => near(at[j][0], at[a][0] + x) && near(at[j][1], at[a][1] + z)));
    if (b.includes(i) && !b.includes(undefined)) return b.sort((x, y) => x - y);
  }
};
export const together = (i) => S.plots[i]?.g === undefined ? [i] : S.plots.flatMap((p, j) => p?.g === S.plots[i].g ? [j] : []);
export function plotTap(i) {
  const p = D.plots[i];
  if (away) {
    if (!p || p.s >= FULL) return snd.pop(), toast(p ? '다 자란 작물이라 비료가 필요 없어요' : '아직 심은 것이 없는 밭이에요');
    return away.watered ? toast(host.errorText({ code: away.watered })) : feedFor(i, p);
  }
  ui.sel = i;
  if (!p) {
    snd.tap();
    return card(
      `<div class="top"><div class="tt"><b>무엇을 심을까요?</b></div>${HUE('plot' + i)}${X}</div><div class="pick">${
        Object.entries(CROPS).map(([k, c]) =>
          `<button class="it" data-a="plant" data-v="${k}"><img class="th" src="${th.crop(k)}" alt="">${c.name}<span class="pr">${
            S.step === 0 && k === 'potato' ? '처음은 무료' : coin + priceOf('seed', k)
          }</span><small>${span(c.rest * 3)}</small></button>`
        ).join('')
      }</div>`,
      'seed',
    );
  }
  if (p.s >= FULL) return harvest(i);
  rest(p) ? restCard(i) : waterCard(i);
}
// 이웃의 작물에 비료를 준다. 서버가 받아 두었다가 주인이 숲을 열 때 건넨다
async function feedFor(i, p) {
  const who = away, again = () => away === who && (ents.forEach((e) => e.layer === 'plot' && wetness(e)), draw()), was = { ...p }, [x, z] = spotOf('plot' + i);
  who.watered = fedUp(++who.waters, ++who.total);
  enrich(p);
  me.sow = 1;
  me.a = Math.atan2(x - me.x, z - me.z);
  W.burst(x, .9, z, { n: 22, c: ['#8a5f42', '#c69a61', '#74c063'], up: 1, sp: .8, size: .06, life: .8 });
  setTimeout(() => W.burst(x, .5, z, { n: 12, c: ['#fff3b0', '#b9f08a'], up: 2, sp: .6, size: .07, g: .2, life: 1.1 }), 500);
  snd.leaf();
  poke(ents.find((e) => e.layer === 'plot' && e.i === i), 6);
  if (fr) fr.wave = 2;
  again();
  try {
    const n = await waterFor(who.id, i, p.k), all = WATERS_ALL - who.total, left = Math.min(WATERS - who.waters, all);
    toast(`${CROPS[p.k].name}에 비료를 주어 ${p.until ? '' : '물을 받으면 '}${SOON}시간 빨리 자라요. ${n}달란트를 받았어요${left > 0 ? `. 오늘 이 숲에 ${left}번, 모두 ${all}번 더 줄 수 있어요` : all > 0 ? `. 다른 숲에는 오늘 ${all}번 더 줄 수 있어요` : '. 오늘 줄 수 있는 비료를 다 주었어요'}`, th.sack());
    draw();
  } catch (e) {
    delete p.until;
    delete p.f;
    Object.assign(p, was);
    who.waters = e.code === 'forest_watered' ? WATERS : who.waters - 1;
    who.total = e.code === 'forest_fed_all' ? WATERS_ALL : who.total - 1;
    who.watered = fedUp(who.waters, who.total);
    again();
    toast(host.errorText(e));
  }
}
const span = (h) => h < 24 ? h + '시간' : h / 24 + '일';
export const lefts = (u) => {
  const m = Math.max(0, u - now()) / HOUR * 60;
  return m >= 60 ? Math.ceil(m / 60) + '시간' : Math.max(1, Math.ceil(m)) + '분';
};
const STEP = ['씨앗이에요', '새싹이 돋았어요', '꽃이 피었어요', '열매가 익었어요'];
const NEXT = ['새싹이 돋아요', '꽃이 피어요', '열매가 익어요'];
export const dots = (n, t) => `<div class="dots">${Array.from({ length: t }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
// 씨앗, 새싹, 꽃, 열매 네 그림으로 어디까지 자랐는지 보여 준다
const growth = (k, s, part = 0) =>
  `<div class="path" role="img" aria-label="${STEP[s]}">${
    [0, 1, 2, 3].map((i) =>
      `${i ? `<u><s style="width:${i <= s ? 100 : i === s + 1 ? Math.round(part * 100) : 0}%"></s></u>` : ''}<i class="${i <= s ? 'on' : ''} ${
        i === s ? 'now' : ''
      }"><img src="${th.grown(k, i)}" alt=""></i>`
    ).join('')
  }</div>`;
const partOf = (p) => p.until ? clamp(1 - (p.until - now()) / (CROPS[p.k].rest * HOUR), .04) : 0;
// 자라는 동안에는 물을 줄 수 없다
export function restCard(i) {
  const p = S.plots[i], c = CROPS[p.k], h = `${lefts(p.until)} 뒤에 ${NEXT[p.s]}`;
  ui.sel = i;
  if (ui.card === 'rest' && cardEl.firstChild && $('#card .rs').dataset.i == i) {
    $('#card .rs').textContent = h;
    const u = $$('#card .path s')[p.s];
    if (u) u.style.width = Math.round(partOf(p) * 100) + '%';
    return;
  }
  card(
    top(th.grown(p.k, p.s), c.name, `<span class="rs" data-i="${i}">${h}</span>`, '', HUE('plot' + i)) + growth(p.k, p.s, partOf(p))
      + `<div class="btns">${btn('글 쓰고 단비 내리기', 'gopost')}</div>`,
    'rest',
  );
}
export function waterCard(i) {
  const p = S.plots[i], c = CROPS[p.k];
  ui.sel = i;
  card(
    top(th.grown(p.k, p.s), c.name, p.f ? `이웃의 비료로 ${p.f * SOON}시간 빨리 자라요` : STEP[p.s], '', HUE('plot' + i)) + growth(p.k, p.s)
      + `<div class="btns">${btn('물 주기', 'water', i, '', priceOf('water', 'plot'))}</div>`,
    'water',
  );
}
export function splash(x, z, y = .9) {
  me.pour = .8;
  me.a = Math.atan2(x - me.x, z - me.z);
  W.burst(x, y, z, { n: 16, c: ['#8fd8f7', '#d5f3ff'], up: .9, sp: .9, size: .055, life: .6 });
  snd.water(2);
  setTimeout(() => snd.water(4), 140);
}
function pour(i, p) {
  const [x, z] = spotOf('plot' + i);
  sprout(p);
  splash(x, z);
  poke(ents.find((e) => e.layer === 'plot' && e.i === i), 4);
}
export function water(i) {
  i = +i;
  const p = S.plots[i];
  if (!thirsty(p) || !pay(['water', 'plot'])) return;
  pour(i, p);
  if (S.step === 1) {
    S.step = 2;
    rainSoon();
  }
  wetness(ents.find((e) => e.layer === 'plot' && e.i === i));
  S.step === 2 ? closeCard() : restCard(i);
  draw();
  save();
}
// 시간이 되면 한 단계 자란다. 앱을 닫아 둔 사이에도 자란다
function grow(i) {
  const p = S.plots[i];
  if (!p || p.s >= FULL) return false;
  p.s++;
  delete p.until;
  plotEnt(i);
  const e = ents.find((e) => e.layer === 'plot' && e.i === i), [x, z] = spotOf('plot' + i);
  poke(e, p.s === FULL ? 9 : 7);
  W.burst(x, .8, z, { n: p.s === FULL ? 18 : 9, c: [CROPS[p.k].col, '#fff', '#ffe27a'] });
  snd.pop();
  if (p.s === FULL) {
    const b = block(i);
    if (b) {
      b.forEach((j) => S.plots[j].g = b[0]);
      b.forEach((j) => plotEnt(j));
      const g = ents.find((e) => e.layer === 'plot' && e.i === b[0]);
      poke(g, 10);
      W.burst(x, 1.5, z, { n: 30, up: 4, sp: 2.5 });
      snd.yay();
      toast(`네 칸이 합쳐져 커다란 ${josa(CROPS[p.k].name, '이', '가')} 됐어요!`);
    }
  }
  if (ui.sel === i && (ui.card === 'rest' || ui.card === 'water')) p.s === FULL ? ripeCard(i) : waterCard(i);
  return true;
}
export const settle = () => {
  let ch = 0;
  S.plots.forEach((p, i) => {
    if (p && p.s < FULL && p.until && now() >= p.until && grow(i)) ch = 1;
  });
  if (S.treeUntil && now() >= S.treeUntil) {
    mustGrow();
    ch = 1;
  }
  if (ch) save();
  return ch;
};
const ripeCard = (i) => {
  ui.sel = i;
  const p = S.plots[i], big = p.g !== undefined;
  card(
    top(
      big ? th.big(p.k) : th.crop(p.k),
      `${big ? '커다란 ' : ''}${josa(CROPS[p.k].name, '이', '가')} 다 자랐어요`,
      big ? '열매 16개와 장식, 염료 4병을 얻어요' : `열매 3${josa(CROPS[p.k].ask, '과', '와')} ${FLOWERS[CROPS[p.k].dye][0]} 염료를 얻어요`,
    ) + `<div class="btns">${btn('거두기', 'pick', i)}</div>`,
    'ripe',
  );
};
export function harvest(i) {
  const p = S.plots[i], big = p.g !== undefined, ids = together(i), n = big ? 16 : 3, k = p.k, dy = CROPS[p.k].dye, [x, z] = spotOf('plot' + i);
  closeCard();
  ids.forEach((j) => {
    S.plots[j] = null;
    plotEnt(j);
  });
  me.lift = .8;
  S.box[k] = (S.box[k] || 0) + n;
  if (!S.book.crop[k]) S.fresh.push(k);
  S.book.crop[k] = (S.book.crop[k] || 0) + n;
  W.burst(x, .8, z, { n: big ? 34 : 14, c: [CROPS[k].col, '#fff', '#ffe27a'], up: 3.6, size: .1 });
  snd.yay();
  addDye(dy, big ? 4 : 1);
  bagHop();
  if (S.step === 4) S.step = 5;
  if (big) {
    S.stock['big:' + k] = (S.stock['big:' + k] || 0) + 1;
    got(th.big(k), `커다란 ${CROPS[k].name}`, `열매 ${n}개와 ${FLOWERS[dy][0]} 염료 4병도 얻었어요`, [['숲에 놓기', 'put', 'big:' + k], ['나중에', 'close', , 1]]);
  } else { toast(`${CROPS[k].name} ${n}${josa(CROPS[k].ask, '과', '와')} ${FLOWERS[dy][0]} 염료 한 병을 얻었어요`, th.crop(k)); }
  draw();
  save();
}
export const nextPlot = () =>
  card(top(th.plot(), '밭 넓히기', '한 칸 더 심을 수 있어요') + `<div class="btns">${btn('넓히기', 'plot', '', '', priceOf('plot', S.plots.length))}</div>`, 'next');
