import { $ } from './dom.js';
import { hello } from './dress.js';
import { drawAll } from './forest.js';
import { host } from './host.js';
import { esc, NEXTI, svg, X } from './html.js';
import { snd, sound } from './sound.js';
import { away, S, show } from './state.js';
import { neighbors, net, visit } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, closeCard, closeSheet, draw, sheet, stall, toast } from './ui.js';
import { drawMe, fr, me } from './walk.js';
import { SKIES } from './world.js';

// ── 이웃 ──
const PAGE = 20;
let people = null;
let shown = PAGE;
const AGAIN = 20000; // 열어 둔 동안 온라인 표시를 새로 받는 간격
let timer;
export function nearSheet() {
  shown = PAGE;
  nearDraw();
  nearLoad();
}
function nearAgain() {
  clearTimeout(timer);
  timer = setTimeout(() => ui.sheet === 'near' && (document.hidden ? nearAgain() : nearLoad()), AGAIN);
}
function nearLoad() {
  nearAgain();
  neighbors().then((l) => {
    people = l;
    if (ui.sheet === 'near') nearDraw();
  }, (e) => {
    if (ui.sheet === 'near' && !people) $('#sheet .wait').textContent = host.errorText(e);
  });
}
export function nearMore() {
  shown += PAGE;
  nearDraw();
}
function nearDraw() {
  const nw = net.notes.filter((n) => n.x).length, ns = net.notes.length;
  const mine = `<button class="sc nb bd" data-a="board"><img src="${th.board(S.paint.board, 3)}" alt=""><span class="tx"><b>내 게시판${
    nw ? `<em class="nw">새 글 ${nw}</em>` : ''
  }</b><small>${ns ? `포스트잇 ${ns}장` : '방문한 사람에게 한마디 쓰기'}</small></span>${svg(NEXTI, 20, 2.8)}</button>`;
  const list = people?.slice(0, shown).map((f, i) => {
    const s = SKIES[f.sky] ?? SKIES.spring;
    return `<button class="sc nb" style="--i:${
      Math.min(i, 8) + 1
    }" data-a="visit" data-v="${f.id}"><span class="win" style="--a:${s.top};--b:${s.low};--g:${s.grass}"><img src="${
      th.half(f.look)
    }" alt=""></span><span class="tx"><b>${f.name}${f.online ? '<em class="on">온라인</em>' : ''}</b><small class="msg">${
      f.online === 'out' ? '다른 숲에 놀러 가 있어요' : f.msg ? esc(f.msg) : '숲을 가꾸고 있어요'
    }</small><span class="gd">놀러 가기</span></span></button>`;
  }).join('');
  const rest = !people
    ? '<p class="note1 wait">이웃을 찾는 중이에요</p>'
    : !people.length
    ? `<div class="blank"><img src="${th.crit('dove')}" alt="">아직 숲을 연 이웃이 없어요</div>`
    : people.length > shown
    ? '<button class="btn lite" data-a="nearMore">더 보기</button>'
    : '';
  sheet('near', stall('이웃 숲', `<div class="body scs">${mine}${list ?? ''}${rest}</div>`), 'mid');
}

export function setCard(sure) {
  const sw = (k, l) => `<button data-a="sound" data-v="${k}" class="${sound.on[k] ? 'on' : ''}">${l}<i>${sound.on[k] ? '켜짐' : '꺼짐'}</i></button>`;
  card(
    `<div class="top"><div class="tt"><b>설정</b></div>${X}</div><div class="setl">${sw('music', '배경 음악')}${sw('fx', '효과음')}${
      away ? '' : `<button data-a="tour">설명 보기${svg(NEXTI, 20, 2.8)}</button>`
    }${
      host.me.is_owner
        ? `<button data-a="door" data-v="${sure ? 1 : ''}" class="${net.is_open ? 'on' : ''}">${
          sure ? net.is_open ? '한 번 더 누르면 닫혀요' : '한 번 더 누르면 열려요' : '모든 교인에게 열기'
        }<i>${net.is_open ? '열림' : '나만'}</i></button>`
        : ''
    }</div><p class="cred">음악 PeriTune (CC BY 4.0)</p>`,
    'set',
  );
}
// 대표 관리자만 쓴다. 잘못 누르지 않게 두 번 눌러야 바뀐다
export async function door(sure) {
  if (!sure) return setCard(true);
  const on = !net.is_open;
  try {
    await host.api.openForest(on);
    net.is_open = on;
    toast(on ? '모든 교인에게 열었어요. 일주일 동안 안내 창이 떠요' : '이제 대표 관리자만 들어올 수 있어요');
  } catch (e) {
    toast(host.errorText(e));
  }
  if (ui.card === 'set') setCard();
}

// id가 없으면 내 숲으로 돌아온다
export async function travel(id) {
  closeCard();
  closeSheet();
  snd.pop();
  $('#load p').textContent = id ? '이웃 숲으로 가는 중' : '내 숲으로 가는 중';
  $('#load').classList.remove('gone');
  const wait = new Promise((ok) => setTimeout(ok, 420));
  try {
    const [o, who] = id ? await visit(id) : [S, null];
    await wait;
    host.visit = null; // 이제부터 뒤로 가기는 내 숲으로 돌아오는 일이다
    show(o, who);
    arrive();
  } catch (e) {
    toast(host.errorText(e));
  }
  $('#load').classList.add('gone');
}
function arrive() {
  Object.assign(me, { x: -.3, z: 2.6, a: 0, to: null, chase: null });
  drawAll();
  drawMe();
  draw();
  if (fr) Object.assign(fr, { wave: 3, a: 0 });
  if (!away && !S.step) setTimeout(hello, 900);
}
