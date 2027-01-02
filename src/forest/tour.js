import { $, app } from './dom.js';
import { boardE, churchE } from './forest.js';
import { btn } from './html.js';
import { clamp } from './models.js';
import { ents, poke } from './scene.js';
import { snd } from './sound.js';
import { ui } from './ui-state.js';
import { closeCard, closeSheet, draw, still, view } from './ui.js';
import { goTo, me, open } from './walk.js';
import * as W from './world.js';

// ── 설명 보기: 한 번에 한 곳만 비추고 손글씨로 짧게 알려 준다 ──
// 설명하는 동안 카메라가 보는 곳. 예배당과 밭이 함께 보이는 곳이고, 비출 것을 멀리 옮겨 두었으면 그쪽으로 따라간다
const eyes = (e) => e ? { x: clamp(.2, e.x - 2.7, e.x + 2.7), z: clamp(.9, e.z, e.z + 4.9) } : { x: .2, z: .9 };
// 서 있는 것이 화면에서 차지하는 네모 [왼쪽, 위, 오른쪽, 아래]
const boxOf = (L) => {
  const p = L.flatMap((e) =>
    (e.box ?? [[-.42, .42, 0, .3, .42], [-.42, .42, 0, .1, -.42]]).flatMap(([a, b, c, d, z]) => [W.toScreen(e.x + a, d, e.z + z), W.toScreen(e.x + b, c, e.z + z)])
  );
  return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))];
};
const rectOf = (s, top = 0) => {
  const r = $(s).getBoundingClientRect(), o = app.getBoundingClientRect();
  return [r.left - o.left, r.top - o.top - top, r.right - o.left, r.bottom - o.top];
};
const plots = () => ents.filter((e) => e.layer === 'plot');
// 비출 곳, 말 두 줄(<b>는 노란 글씨), 비출 때 하는 일
const STEPS = [
  { say: '<b>땅을 눌러</b> 보세요<br>누른 곳으로 걸어가요', walk: 1 },
  { e: () => plots()[0], at: () => boxOf(plots()), say: '밭에 <b>씨앗을 심고</b><br>물을 주면 무럭무럭 자라요', on: () => plots().forEach((e) => poke(e, 6)) },
  { e: () => churchE(), at: () => boxOf([churchE()]), say: '예배당에서 <b>글을 쓰면</b><br>달란트를 받고 단비가 내려요', on: () => (churchE().ring = 2.4, snd.bell()) },
  { e: () => boardE(), at: () => boxOf([boardE()]), say: '교육관 게시판에는<br><b>인사말과 기도제목</b>을 적어요', on: () => poke(boardE(), 3) },
  { e: () => churchE(), at: () => boxOf([churchE()]), say: '건물도 나무도 <b>길게 누르면</b><br>원하는 자리로 옮길 수 있어요', on: () => poke(churchE(), 4) },
  { at: () => rectOf('#dock'), say: '달란트로 숲과 나를 꾸미고<br><b>이웃 숲</b>에도 놀러 가요' },
  { at: () => rectOf('#hint', 4), say: '무엇을 할지 궁금할 때는<br><b>여기</b>를 눌러 보세요', ok: () => $('#hint').innerHTML },
];
const PAD = 12;
const HAND =
  '<svg class="hand" viewBox="0 0 64 72" width="66"><path d="M23 40V12a6 6 0 0 1 12 0v20l13 3.500c4.500 1.200 7 5 6.300 9.600L52 59c-1 6-5.500 10-11.500 10H32c-4.500 0-8-2-10.500-5.500L10 47c-2-3-1.500-6 1-7.800 2.500-1.700 5.500-1.200 7.500 1z" fill="#fff" stroke="#2c3034" stroke-width="3" stroke-linejoin="round"/><path d="M35 32v9M43 34.500V43" fill="none" stroke="#2c3034" stroke-width="2.600" stroke-linecap="round"/></svg>';

let el = null; // 떠 있는 설명
let done; // 끝나면 할 일
let list = [];
let n = 0;
let hole; // 지금 비추는 네모
let turned = 0; // 이 차례가 시작된 때
let spot; // 걸어가 볼 자리
let drawn = '';
const step = () => list[n];

export function tour(then) {
  closeCard();
  closeSheet();
  stopTour();
  ui.mode = 'tour';
  app.classList.add('touring');
  view();
  draw();
  done = then;
  list = STEPS.filter((s) => !s.ok || s.ok());
  el = document.createElement('div');
  el.id = 'tour';
  el.innerHTML =
    `<i class="hole"></i><svg class="ink"><path class="ring" pathLength="1"/><path class="arr" pathLength="1"/><path class="tip" pathLength="1"/></svg>${HAND}<div class="word"></div><button class="skip">건너뛰기</button>`;
  el.addEventListener('click', tap);
  app.append(el);
  hole = null;
  turn(0);
}
// 말없이 치운다
export function stopTour() {
  if (!el) return;
  el.remove();
  el = null;
  app.classList.remove('touring');
  ui.eyes = null;
  ui.mode = null;
  view();
}
export function endTour() {
  const f = done;
  stopTour();
  draw();
  f?.();
}
function turn(i) {
  n = i;
  turned = performance.now();
  drawn = '';
  const s = step(), last = n === list.length - 1;
  el.classList.remove('on');
  el.classList.toggle('walk', !!s.walk);
  el.querySelector('.word').innerHTML = `<p>${s.say}</p><div class="foot2"><span class="pips" role="img" aria-label="${list.length}장 가운데 ${n + 1}장">${
    list.map((_, j) => `<i class="${j === n ? 'on' : ''}"></i>`).join('')
  }</span>${s.walk ? '' : btn(last ? '시작하기' : '다음', 'x')}</div>`;
  el.querySelector('.skip').hidden = last;
  if (s.walk) {
    const { x, z } = open(me.x > .4 ? me.x - 1.7 : me.x + 1.7, me.z + .5);
    spot = [x, z];
    ui.eyes = null;
  } else { ui.eyes = eyes(s.e?.()); }
  s.on?.();
}
function next() {
  if (n + 1 >= list.length) return snd.yay(), endTour();
  snd.tap();
  turn(n + 1);
}
function tap(e) {
  e.stopPropagation();
  if (e.target.closest('.skip')) return snd.close(), endTour();
  if (performance.now() - turned < 350) return;
  const s = step();
  if (!s.walk) return next();
  if (s.gone) return;
  s.gone = 1;
  const r = app.getBoundingClientRect(), g = W.toGround(e.clientX - r.left, e.clientY - r.top), [x, z] = g && W.inland(...g) < 1.4 ? g : spot, was = el;
  spot = [x, z];
  snd.pop();
  W.burst(x, .1, z, { n: 14 });
  el.classList.add('gone');
  goTo(x, z, .08);
  setTimeout(() => {
    s.gone = 0;
    if (el !== was) return;
    el.classList.remove('gone');
    next();
  }, 1300);
}

// 손으로 그린 듯한 동그란 네모. 끝이 처음을 살짝 지나친다
const ring = ([a, b, c, d]) => {
  const r = Math.min(26, (c - a) / 2, (d - b) / 2);
  return `M${a + r * 1.3} ${b - 2}Q${(a + c) / 2} ${b - 5} ${c - r} ${b + 1}Q${c + 3} ${b} ${c + 2} ${b + r}Q${c - 2} ${(b + d) / 2} ${c + 1} ${d - r}Q${c + 1} ${
    d + 3
  } ${c - r} ${d + 1}Q${(a + c) / 2} ${d + 5} ${a + r} ${d + 1}Q${a - 3} ${d + 1} ${a - 1} ${d - r}Q${a + 3} ${(b + d) / 2} ${a - 2} ${b + r}Q${a - 1} ${b + 1} ${
    a + r * 1.7
  } ${b - 4}`;
};
// loop.js가 그릴 때마다 부른다. 비추는 곳이 부드럽게 옮겨 가고, 멈추면 분필로 그린 듯 테두리와 화살표가 그려진다
export function tourStep(dt) {
  if (!el) return;
  const s = step(), w = app.clientWidth, h = app.clientHeight, word = el.querySelector('.word');
  if (s.walk) {
    const [x, y] = W.toScreen(spot[0], 0, spot[1]);
    el.querySelector('.hand').style.transform = `translate(${x - 22}px,${y - 6}px)`;
    word.style.top = Math.max(110, y - word.offsetHeight - 74) + 'px';
    hole = [x - 40, y - 26, x + 40, y + 26];
    return;
  }
  const [a, b, c, d] = s.at(), to = [Math.max(6, a - PAD), Math.max(6, b - PAD), Math.min(w - 6, c + PAD), Math.min(h - 6, d + PAD)], k = still ? 1 : Math.min(1, dt * 8);
  hole = hole?.map((v, i) => v + (to[i] - v) * k) ?? to;
  Object.assign(el.querySelector('.hole').style, { left: hole[0] + 'px', top: hole[1] + 'px', width: hole[2] - hole[0] + 'px', height: hole[3] - hole[1] + 'px' });
  // 말은 비춘 곳의 아래에, 자리가 없으면 위에 적는다
  const under = h - to[3] > to[1], tall = word.offsetHeight, gap = 66, top = under ? Math.min(to[3] + gap, h - tall - 18) : Math.max(70, to[1] - gap - tall);
  word.style.top = top + 'px';
  if (performance.now() - turned < 250 || hole.some((v, i) => Math.abs(v - to[i]) > 1.2)) return;
  const key = to.map((v) => Math.round(v / 2)).join() + top;
  if (key === drawn) return;
  drawn = key;
  // 글에서 비춘 곳으로 휘어지는 화살표
  const mx = (to[0] + to[2]) / 2,
    x1 = w / 2 + (mx < w / 2 ? 34 : -34),
    y1 = under ? top - 4 : top + tall + 4,
    x2 = Math.min(w - 40, Math.max(40, mx)),
    y2 = under ? to[3] + 9 : to[1] - 9;
  const qx = x1 + (x2 - x1) * .15 + (mx < w / 2 ? 16 : -16),
    qy = y2 + (y1 - y2) * .3,
    t = Math.atan2(y2 - qy, x2 - qx),
    f = (u) => `${x2 - Math.cos(t + u) * 13} ${y2 - Math.sin(t + u) * 13}`;
  el.querySelector('.ring').setAttribute('d', ring(to));
  el.querySelector('.arr').setAttribute('d', `M${x1} ${y1}Q${qx} ${qy} ${x2} ${y2}`);
  el.querySelector('.tip').setAttribute('d', `M${f(.6)}L${x2} ${y2}L${f(-.6)}`);
  el.classList.add('on');
}
