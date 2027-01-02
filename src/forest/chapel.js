import { FULL, HOUR } from '../../shared/forest.js';
import { critLive, spawnCrit, spawnShells } from './creatures.js';
import { churchE, drawTrees, mustDry, wetness } from './forest.js';
import { host } from './host.js';
import { coin, HEART, svg } from './html.js';
import { CROPS, DYE } from './models.js';
import { ents, spotOf } from './scene.js';
import { snd } from './sound.js';
import { away, D, MUSTH, now, S, SOON } from './state.js';
import { net, save } from './sync.js';
import { th } from './thumbs.js';
import { draw, sheet, stall, toast } from './ui.js';
import { goTo, me, open } from './walk.js';
import * as W from './world.js';

// ── 예배당: 묵상과 감사일기를 쓰러 가는 곳. 날마다 그 첫 글이 단비가 된다 ──
const RAIN = svg('<path d="M12 3.500c3 4.300 6.500 7.600 6.500 11.200a6.500 6.500 0 0 1-13 0C5.500 11.100 9 7.800 12 3.500z"/>', 19, 2.3);
const doorTo = () => { // 문 옆에 선다
  const [x, z] = spotOf('church');
  goTo(x - .55, z + 1.38, .12, () => me.a = .35);
};
function ring() {
  const e = churchE();
  e.ring = 2.4;
  snd.bell();
  W.burst(e.x + .8, 1.75, e.z + .5, { n: 14, c: ['#ffe9a3', '#fff', '#ffd66b'], up: 1.6, sp: 1, size: .06, g: 1, life: 1.4 });
}
export function churchTap() {
  ring();
  if (away) return toast(`${away.name}님 숲의 예배당 종이 울려요`, th.church(D.hue));
  doorTo();
  churchSheet();
}
// 사랑이톡의 글 종류: 그림, 이름, 설명, 색, 표시
const PAPER = {
  morning: ['bible', '묵상 쓰기', '말씀에서 마음에 남은 것', '#48694f', '<path d="M12 4v16M7 9h10"/>'],
  thanks: ['diary', '감사일기', '오늘 감사한 일', '#8c3a34', HEART],
};
function churchSheet() {
  sheet(
    'church',
    stall(
      '예배당',
      `<div class="scs">${
        Object.entries(PAPER).map(([v, [i, l, s, c, p]]) =>
          `<button class="sc" data-a="paper" data-v="${v}"><i style="--k:${c}">${svg(p, 19, 2.6)}</i><img src="${
            th.icon(i)
          }" alt=""><span class="tx"><b>${l}</b><small>${s}</small>${
            net.reward[v] ? `<span class="gd">쓰기 ${coin}${net.reward[v]}</span>` : '<span class="gd done">오늘 썼어요</span>'
          }</span></button>`
        ).join('')
      }</div><p class="rainy">${RAIN}하루 첫 글마다 단비가 내려 숲이 ${SOON}시간 빨리 자라요</p>`,
      { hue: 'church' },
    ),
    'fit',
  );
}

// 새로 쓴 글이 있으면 단비를 내린다. 메달 안내처럼 숲을 가린 것이 닫힌 뒤에 내리도록 loop.js가 때를 보아 부른다
let cloudy = false;
export const rainSoon = () => {
  cloudy = S.step > 0 && net.rain.total > S.wrote;
};
export function rainFall() {
  if (!cloudy || host.covered()) return;
  cloudy = false;
  W.shower();
  snd.rain();
  setTimeout(rain, 1500);
}
// 자라던 것은 바로 자라고, 마른 것은 물을 거저 받는다
function rain() {
  const n = net.rain.total - S.wrote;
  if (n <= 0) return;
  S.wrote = net.rain.total;
  S.rains += n;
  S.step = Math.max(S.step, 3);
  let up = 0, wet = 0;
  for (let i = 0; i < Math.min(n, 6); i++) {
    S.plots.forEach((p) => {
      if (!p || p.s >= FULL) return;
      if (p.until) p.until -= SOON * HOUR, up = 1;
      else p.until = now() + CROPS[p.k].rest * HOUR, wet = 1;
    });
    if (S.treeUntil) S.treeUntil -= SOON * HOUR;
    else if (mustDry()) S.treeUntil = now() + MUSTH * HOUR;
  }
  S.trees = S.trees.map((k, i) => k || now() < (S.picked[i] || 0) + 12 * HOUR ? k : 3);
  S.shells = [0, 0];
  save();
  if (away) return;
  drawTrees();
  ents.forEach((e) => e.layer === 'plot' && wetness(e));
  spawnShells();
  if (S.step === 3) firstDye();
  draw();
  toast(up ? n > 1 ? `단비가 ${n}번 내려 작물이 쑥쑥 자라요` : `단비가 내려 작물이 ${SOON}시간 빨리 자라요` : wet ? '단비가 밭을 적셨어요' : '단비가 내렸어요', th.can());
}
// 꽃을 물들여 볼 차례인데 염료가 없으면, 염료를 주는 노란나비가 곁으로 온다
export function firstDye() {
  if (DYE.some((c) => c !== 'white' && S.dyes[c] > 0) || critLive().some((e) => e.k === 'yellowfly')) return;
  spawnCrit('yellowfly', open(me.x + 1.5, me.z + 1));
}
