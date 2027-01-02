import { tags } from './dom.js';
import { D } from './state.js';

// ── 장면에 선 것들 ──
export let ents = [];
export let scene;
export const LAND = [6.4, 7.4, 8.5, 9.6];
// 예배당, 교육관, 겨자씨 나무, 열매나무, 밭이 처음에 서 있는 자리
export const HOME = [-2.4, -3.7];
export const BOX = [-.46, -3.6];
export const MUST = [2.5, -4];
export const TREES = [['apple', -4.5, -.7], ['tangerine', 4.5, 1.8], ['pear', -4, 3], ['peaches', 5.1, -2.9]];
export const Z = { item: .72, tree: .7, plot: .72, church: .8 }; // 사람은 그대로 두고 둘레의 것들만 작게
export const SCALE = .56;
export const SEAT = .69;
export const SAFE = .95; // 보좌의 크기와 반지름, 사람이 다닐 수 있는 가장 가까운 거리
export const PIT = .88; // 밭 한 칸의 크기
export const pxz = (i) => [1.9 + Math.floor(i / 2) * PIT, i % 2 ? -.55 : -.55 - PIT];
// 지금 서 있는 자리. 주인이 옮긴 것은 spots에 적혀 있다
export const spotOf = (id) => D.spots[id] ?? { church: HOME, hall: BOX, must: MUST }[id] ?? (id.startsWith('tree') ? TREES[id.slice(4)].slice(1) : pxz(+id.slice(4)));
export const add = (e) => {
  e.o.position.set(e.x, e.y ?? 0, e.z);
  if (e.sc) e.o.scale.setScalar(e.sc);
  e.sq = 0;
  e.sv = 0;
  scene.add(e.o);
  ents.push(e);
  return e;
};
export const drop = (e) => {
  scene.remove(e.o);
  e.o.traverse((m) => m.geometry?.dispose());
  ents = ents.filter((x) => x !== e);
  e.tag?.remove();
  e.dead = 1;
};
export const clear = (k) => ents.filter((e) => e.layer === k).forEach(drop);
export const poke = (e, v = 5) => {
  e.sv = -v;
};
export function label(e, html, y) {
  e.tag?.remove();
  if (!html) {
    e.tag = null;
    return;
  }
  e.tag = document.createElement('div');
  e.tag.className = 'tag';
  e.tag.innerHTML = html;
  e.ty = y;
  tags.append(e.tag);
}
export const setScene = (v) => {
  scene = v;
};
