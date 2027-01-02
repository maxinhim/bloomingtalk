import { Color } from 'three';
import { priceOf } from '../../shared/forest.js';
import { A } from './actions.js';
import * as H from './church.js';
import { $ } from './dom.js';
import { folkLook } from './folk.js';
import { boardE, churchE, drawBoard, drawChurch, drawFences, drawItem, drawRocks, drawTrees, drawWoods, gk, mustDry, ROCKN, wetness } from './forest.js';
import { btn } from './html.js';
import * as K from './models.js';
import { DECO, DYE, FLOWERS, FOLK } from './models.js';
import { AROUND } from './place.js';
import { dots, lefts } from './plots.js';
import { canSit } from './play.js';
import { canRefund } from './refund.js';
import { drop, ents, LAND, poke, scene, spotOf, TREES, Z } from './scene.js';
import { snd } from './sound.js';
import { away, D, FRUIT, MUSTN, S } from './state.js';
import { save } from './sync.js';
import { hex, leafOf, nameOf, th } from './thumbs.js';
import { hit, onThrone } from './touch.js';
import { ui } from './ui-state.js';
import { card, draw, toast, top } from './ui.js';
import { me } from './walk.js';
import * as W from './world.js';
import { PATHS, world } from './world.js';

const hueOf = (a) =>
  a.k === 'item'
    ? a.i.t === 'flower' ? a.i.c : a.i.d
    : a.k === 'any'
    ? S.paint[a.id]
    : a.k === 'church'
    ? S.hue[a.part]
    : a.k === 'hall'
    ? a.part === 'board' ? S.paint.board : S.hue['e' + a.part]
    : S.tdye[a.k === 'must' ? 'm' : a.i];
const DROPI =
  '<svg viewBox="0 0 24 24" width="25" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M12 3.500c3 4.300 6.500 7.600 6.500 11.200a6.500 6.500 0 0 1-13 0C5.500 11.100 9 7.800 12 3.500z"/><path d="M9 15a3 3 0 0 0 2.600 2.800" stroke-linecap="round"/></svg>';
export const HUE = (id) => `<button class="x hue" data-a="hue" data-v="${id}" aria-label="색 바꾸기">${DROPI}</button>`;
// 길과 울타리는 이어진 것을 한 번에 물들인다
function linked(id) {
  const [t, k] = id.split(':');
  if (t !== 'path' && t !== 'fence') return [id];
  const M = t === 'path' ? S.paths : S.fences, ty = M[k], on = new Set([k]), q = [k];
  while (q.length) {
    const [x, z] = q.pop().split(',').map(Number);
    for (const [a, b] of AROUND.slice(0, t === 'path' ? 8 : 4)) {
      const n = (x + a) + ',' + (z + b);
      if (M[n] === ty && !on.has(n)) {
        on.add(n);
        q.push(n);
      }
    }
  }
  return [...on].map((k) => t + ':' + k);
}
export const entOf = (a) =>
  ents.find((e) => a.k === 'item' ? e.item === a.i : a.k === 'tree' ? e.layer === 'tree' && e.i === a.i : a.k === 'any' ? e.pid === a.id : e.layer === a.k);
function about(id) {
  const c = hex(S.paint[id]), e = ents.find((e) => e.pid === id), t = world.theme, [l, v] = leafOf(S.paint[id]);
  if (id.startsWith('rock')) return [th.rock(e.kind, c || undefined), ROCKN[e.kind]];
  if (id.startsWith('wood')) return [th.woods(e.kind, l, v), ['상수리나무', '백향목', '종려나무'][e.kind]];
  if (id.startsWith('plot')) return [th.soil(c), '밭'];
  if (id.startsWith('fence')) return [th.fenced(c), '울타리', '이어진 울타리가 함께 물들어요'];
  if (id.startsWith('path')) {
    const p = PATHS[S.paths[id.slice(5)]];
    return [th.flat(c || p[1], c ? mix2(c) : p[2]), p[0], '이어진 길이 함께 물들어요'];
  }
  if (id.startsWith('folk')) {
    const k = id.slice(5);
    return [th.folk(k), FOLK[k].name + '의 옷'];
  }
  return {
    sand: [th.flat(c || t.sand, c ? mix2(c) : '#fff3d6'), '모래밭'],
    sea: [th.flat(c || t.sea[1], c ? mix2(c) : t.sea[0]), '바다'],
    cloud: [th.cloud(c || '#ffffff'), '구름'],
  }[id];
}
const mix2 = (c) => '#' + new Color(c).lerp(new Color('#ffffff'), .4).getHexString();
// 돌, 숲나무, 울타리를 누르면 살짝 튀고 색 고르기가 열린다
export function tapAny(id) {
  const e = ents.find((e) => e.pid === id);
  if (e) {
    poke(e, 6);
    if (e.layer === 'woods') {
      e.shake = .6;
      snd.bonk();
      W.burst(e.x, 1.5 * e.sc, e.z + .2, { n: 9, c: [leafOf(D.paint[id])[e.kind ? 1 : 0], '#fff'], up: 1, sp: 1.2, size: .08, g: 2, life: 1.2 });
    } else {
      snd.tap();
      W.burst(e.x, .25, e.z + .15, { n: 6, c: ['#fff'], up: 1.2, sp: .8, size: .05, life: .5 });
    }
  } else { snd.tap(); }
  if (!away) tintCard({ k: 'any', id, at: ui.aimAtP });
}
// 화면의 한 곳에서 물들일 수 있는 것을 찾는다: 서 있는 것, 길, 모래, 바다, 구름
const hallPart = (x, y) => {
  const [q, w] = spotOf('hall'), [a, b] = W.toScreen(q + H.WALLB[0] * Z.church, H.WALLB[1] * Z.church, w + H.WALLB[2] * Z.church), u = W.unit();
  return Math.abs(x - a) < u * .36 && Math.abs(y - b) < u * .26 ? 'board' : y < W.toScreen(q, 1.3, w + .2)[1] ? 'roof' : 'wall';
};
function aimOf(e, y, x = 0) {
  return e.item
    ? { k: 'item', i: e.item }
    : e.layer === 'tree'
    ? { k: 'tree', i: e.i }
    : e.layer === 'must'
    ? { k: 'must' }
    : e.layer === 'church'
    ? { k: 'church', part: y < W.toScreen(e.x, 2.05, e.z - .1)[1] ? 'roof' : 'wall' }
    : e.layer === 'hall'
    ? { k: 'hall', part: hallPart(x, y) }
    : e.pid && !e.going
    ? { k: 'any', id: e.pid }
    : null;
}
export function aimAt(x, y) {
  const e = hit(x, y, (e) => !!aimOf(e, y, x));
  if (e) return aimOf(e, y, x);
  const g = W.toGround(x, y);
  if (!g || Math.hypot(...g) > LAND[S.land] * 3) return W.cloudAt(x, y) ? { k: 'any', id: 'cloud' } : null;
  if (onThrone(x, y, g)) return null;
  const k = gk(...g), l = W.inland(...g);
  if (S.paths[k] && l < .87) return { k: 'any', id: 'path:' + k, at: g };
  if (l > 1.01) return W.cloudAt(x, y) ? { k: 'any', id: 'cloud' } : { k: 'any', id: 'sea', at: g };
  return l > .88 ? { k: 'any', id: 'sand', at: g } : null;
}
const PART = { church: { roof: '지붕', wall: '벽돌' }, hall: { roof: '지붕', wall: '벽', board: '게시판' } };
const isB = (a) => /^(church|hall)$/.test(a.k);
export function tintCard(a) {
  ui.aim = a;
  const at = $('#card .dyes')?.scrollLeft || 0, cur = hueOf(a), own = DYE.filter((c) => S.dyes[c] > 0 && c !== cur);
  let img, name, sub = '', top1 = '', bt = '';
  if (a.k === 'item') {
    const i = a.i;
    ui.sel = i;
    img = i.t === 'flower' ? th.flower(i.c) : i.t.startsWith('big') ? th.big(i.t.slice(4), i.d) : th.deco(i.t, i.d);
    name = nameOf(i);
    sub = DECO[i.t]?.ref || '';
    bt = (canSit(i) ? btn('앉기', 'sit') : '') + (i.t === 'flower' ? '' : btn('돌리기', 'spin', '', 'lite') + btn('보관', 'stow', '', 'lite')) + (canRefund(i) ? btn('환불', 'refund', '', 'lite') : '');
  }
  if (a.k === 'tree') {
    img = th.wood(a.i, S.tdye[a.i]);
    name = FRUIT[TREES[a.i][0]][0] + '나무';
    sub = '글을 쓰면 열매가 다시 열려요';
  }
  if (a.k === 'must') {
    img = th.tree(100);
    name = '겨자씨 나무';
    sub = S.tree >= 100 ? '새들이 깃든 큰 나무예요' : S.treeUntil ? `<span class="rs">${lefts(S.treeUntil)} 뒤에 자라요</span>` : `${S.tree / 5}/${MUSTN}`;
    top1 = S.tree < 100 ? dots(S.tree / 5, MUSTN) : '';
    if (mustDry()) bt = btn('물 주기', 'mustwater', '', '', priceOf('water', 'tree'));
  }
  if (isB(a)) {
    a.part ??= 'wall';
    img = a.k === 'hall' ? th.hall(S.hue, S.paint.board) : th.church(S.hue);
    name = a.k === 'hall' ? '교육관' : '예배당';
    top1 = `<div class="seg">${
      Object.entries(PART[a.k]).map(([k, l]) => `<button data-a="part" data-v="${k}" class="${k === a.part ? 'on' : ''}">${l}</button>`).join('')
    }</div>`;
  }
  if (a.k === 'any') [img, name, sub = ''] = about(a.id);
  const orig = cur && !(a.k === 'item' && a.i.t === 'flower') ? `<button data-a="tint" data-v=""><i class="orig"></i>원래 색</button>` : '';
  card(
    top(img, name, sub || (!/^(sand|sea|cloud|folk)/.test(a.id) ? '길게 누르면 옮길 수 있어요' : own.length ? '물들일 색을 고르세요' : '숲의 생물을 만나거나 낚시하면 염료를 얻어요'), a.k === 'must' ? top1 : '') + (isB(a) ? top1 : '')
      + (own.length || orig
        ? `<div class="dyes">${orig}${
          own.map((c) => `<button data-a="tint" data-v="${c}"><img src="${th.dye(c)}" alt="">${FLOWERS[c][0]}<em>${S.dyes[c]}</em></button>`).join('')
        }</div>`
        : '')
      + (bt ? `<div class="btns">${bt}</div>` : ''),
    'tint',
  );
  if (at && $('#card .dyes')) $('#card .dyes').scrollLeft = at;
}
const hueSea = () => {
  world.tint = { sand: hex(S.paint.sand), sea: hex(S.paint.sea), cloud: hex(S.paint.cloud) };
};
export function paint(a, c) {
  if (c) {
    if (!(S.dyes[c] > 0) || hueOf(a) === c) return false;
    S.dyes[c]--;
  }
  let e;
  if (a.k === 'item') {
    a.i.t === 'flower' ? a.i.c = c : c ? a.i.d = c : delete a.i.d;
    drop(ents.find((e) => e.item === a.i));
    e = drawItem(a.i);
  }
  if (a.k === 'church') {
    c ? S.hue[a.part] = c : delete S.hue[a.part];
    drawChurch();
    e = churchE();
  }
  if (a.k === 'hall') {
    const [o, k] = a.part === 'board' ? [S.paint, 'board'] : [S.hue, 'e' + a.part];
    c ? o[k] = c : delete o[k];
    drawBoard();
    e = boardE();
  }
  if (a.k === 'tree' || a.k === 'must') {
    const k = a.k === 'must' ? 'm' : a.i;
    c ? S.tdye[k] = c : delete S.tdye[k];
    drawTrees();
    e = ents.find((e) => a.k === 'must' ? e.layer === 'must' : e.layer === 'tree' && e.i === a.i);
  }
  if (a.k === 'any') {
    const id = a.id;
    for (const i of linked(id)) c ? S.paint[i] = c : delete S.paint[i];
    ({
      rock: drawRocks,
      wood: drawWoods,
      plot() {
        const e = entOf(a);
        e.wet = -1;
        wetness(e);
      },
      fence: drawFences,
      path: W.paint,
      folk() {
        const e = entOf(a);
        scene.remove(e.o);
        e.o = K.person(folkLook(e.k));
        scene.add(e.o);
      },
      sand: W.paint,
      sea: W.island,
      cloud: W.tintClouds,
    })[id.match(/^[a-z]+/)[0]](hueSea());
    e = entOf(a);
    if (!e) {
      const g = a.at ?? [me.x, me.z + .5];
      e = { x: g[0], z: g[1], flat: 1 };
    }
  }
  poke(e, 8);
  W.burst(e.x, a.k === 'item' || e.flat || e.tiny && e.layer !== 'woods' ? .7 : 1.6, e.z + .3, {
    n: 22,
    c: [c ? FLOWERS[c][1] : '#ffffff', '#fff'],
    up: 3,
    sp: 1.8,
    size: .09,
  });
  me.pour = .4;
  snd.dye();
  if (S.step === 3 && a.k === 'item' && a.i.t === 'flower') S.step = 4;
  if (c && a.i?.t === 'flower') {
    const neu = !S.book.flower[c];
    S.book.flower[c] = (S.book.flower[c] || 0) + 1;
    if (neu) {
      S.fresh.push(c);
      snd.yay();
      toast(`${FLOWERS[c][0]} 꽃이 도감에 들어왔어요`, th.flower(c));
    }
  }
  draw();
  save();
  return true;
}
// 염료를 먼저 고르면 여러 개를 이어서 물들인다
export const dyeBar = () =>
  card(
    `<div class="top"><img class="hero" src="${th.dye(ui.brush)}" alt=""><div class="tt"><b>${FLOWERS[ui.brush][0]} 염료 ${
      S.dyes[ui.brush] || 0
    }병</b><small>무엇이든 누르면 물들어요</small></div></div><div class="btns">${btn('다 했어요', 'undye')}</div>`,
    'dye',
  );
export function dyeTap(x, y) {
  const a = aimAt(x, y);
  if (!a) return;
  if (!paint(a, ui.brush)) return toast('이미 같은 색이에요');
  S.dyes[ui.brush] > 0 ? dyeBar() : A.undye();
}
