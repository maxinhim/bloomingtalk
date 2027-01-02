import { FULL, HOUR } from '../../shared/forest.js';
import * as P from './look.js';
import { CROPS } from './models.js';
import { GR } from './world.js';

// 물을 주고 나면 시간이 흘러 한 단계 자라고, 그 뒤에 다시 줄 수 있다. 세 번이면 열매가 익는다
export const LOOK = [0, 6, 13, 20]; // 단계마다 보이는 작물의 모습
export const MUSTN = 20; // 겨자씨 나무가 다 자라기까지 주는 물
export const MUSTH = 24; // 그 물 한 번에 걸리는 시간
export const SOON = 4; // 단비나 비료가 앞당겨 주는 시간
export const FRUIT = {
  apple: ['사과', '#e8423f', 'red'],
  tangerine: ['귤', '#ff9a2b', 'orange'],
  pear: ['배', '#e3b965', 'yellow'],
  peaches: ['복숭아', '#ffb3a6', 'peach'],
};
export const SHDYE = { pinkshell: 'pink', goldshell: 'peach', blueshell: 'sky' };
export const ITEM = (k) => CROPS[k]?.name ?? FRUIT[k][0];
export const josa = (w, a, b) => w + ((w.charCodeAt(w.length - 1) - 44032) % 28 ? a : b);
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

// 휴대폰의 시계가 틀려도 숲의 시간은 서버를 따른다
let skew = 0;
export const setClock = (server) => {
  skew = server - Date.now();
};
export const now = () => Date.now() + skew;
export const today = () => new Date(now() + 9 * HOUR).toISOString().slice(0, 10); // 한국 날짜

// ── 저장되는 것 ──
const flower = (x) => ({ t: 'flower', x: x * GR, z: 3 * GR, r: 0, c: 'white' });
export const fresh = () => ({
  v: 1,
  guide: 0, // 처음 온 사람이 할 일: 0 여자와 남자 고르기, 1 외형 꾸미기, 2 설명 보기. 3이면 모두 마쳤다
  step: 0, // 처음 온 사람에게 하나씩 알려 주는 차례. 7이면 모두 해 본 것이다
  plots: [null, null], // 밭: 작물 k, 자란 단계 s, 한 단계 자라는 때 until, 마른 동안 받은 비료 f, 네 칸이 합쳐졌으면 첫 칸의 번호 g
  trees: [3, 3, 3, 3], // 나무마다 달린 열매
  picked: [], // 그 열매를 딴 때
  tree: 0, // 겨자씨 나무가 자란 만큼(100이면 다 자람)
  treeUntil: 0,
  land: 0,
  box: {}, // 거둔 열매
  dyes: {},
  baits: {}, // 이웃이 사 준 미끼
  stock: {}, // 놓지 않고 가진 소품
  items: [flower(-2), flower(-1)].map((o, i) => ({ ...o, id: i })), // 숲에 놓은 꽃과 소품
  paths: {},
  fences: {},
  kits: [], // 산 길과 울타리
  sky: 'spring',
  skies: ['spring'],
  hue: {}, // 예배당과 교육관에 물들인 색
  tdye: {}, // 나무에 물들인 색
  paint: {}, // 그 밖에 물들인 것의 색
  spots: {}, // 처음 자리에서 옮긴 것의 자리 [x, z]
  look: P.norm({}),
  alt: {}, // 여자와 남자 가운데 지금 고르지 않은 쪽의 모습
  wear: [], // 산 옷
  guest: { k: 'ruth' }, // 숲에 와 있는 인물
  folk: { ruth: { h: 0, q: { k: 'potato', n: 3 } } }, // 만난 인물의 마음과 부탁
  live: [], // 숲에 와 있는 생물
  critAt: 0, // 다음 생물이 오는 때
  seaAt: 0,
  shells: [0, 0], // 조개 두 자리에 다시 조개가 놓이는 때
  balAt: 0, // 다음 풍선이 오는 때
  book: { crop: {}, flower: { white: 1 }, bug: {}, shell: {}, size: {} }, // 도감. size는 물고기마다 내가 낚은 가장 큰 크기(cm)
  fresh: [], // 도감에서 아직 보지 않은 것
  rains: 0, // 이 숲에 내린 단비
  wrote: 0, // 지금까지 단비로 받은 글
  help: 0, // 지금까지 받은 이웃의 비료
  gift: 0, // 지금까지 받은 이웃의 선물
  gave: { day: '', from: [] }, // 오늘 염료를 나눠 준 이웃
  board: { me: null, pray: null }, // 내 게시판의 한마디와 기도제목
});

// S는 내 숲, D는 지금 보고 있는 숲이다. 이웃 숲에 가 있으면 away에 그 이웃이 담긴다
export let S = fresh();
export let D = S;
export let away = null;
export const setS = (v) => {
  S = v;
};
export const show = (state, who) => {
  D = state;
  away = who;
};

// 오늘 염료를 나눠 준 이웃들
export const gaveToday = () => S.gave.day === today() ? S.gave.from : [];

// 때가 된 만큼 자란 모습으로 바꾼다
const grown = (p, t) => {
  if (!p?.until || t < p.until) return;
  p.s++;
  delete p.until;
};
export const growAll = (o) => o.plots.forEach((p) => grown(p, now()));
// 물을 받아 자라기 시작한다. 마른 동안 받은 비료만큼 빨리 자란다
export function sprout(p, at = now()) {
  p.until = at + Math.max(0, CROPS[p.k].rest - (p.f || 0) * SOON) * HOUR;
  delete p.f;
}
// 비료를 받으면 자라던 것은 바로 빨라지고, 마른 것은 다음에 물을 받을 때 빨라진다
export const enrich = (p) => p.until ? p.until -= SOON * HOUR : p.f = (p.f || 0) + 1;
// 이웃이 준 비료를 준 때의 순서대로 받는다
export function receive(o, helps) {
  for (const h of helps) {
    const p = o.plots[h.plot];
    if (!p || p.k !== h.crop || p.s >= FULL) continue;
    if (p.s + 1 < FULL) grown(p, h.at);
    enrich(p);
  }
}
