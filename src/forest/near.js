import { $, sheetEl } from './dom.js';
import { hello } from './dress.js';
import { drawAll } from './forest.js';
import { host } from './host.js';
import { esc, FIND, NEXTI, svg, X } from './html.js';
import { snd, sound } from './sound.js';
import { away, S, show } from './state.js';
import { neighbors, net, online, visit } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, closeCard, closeSheet, draw, paintH, sheet, stall, toast } from './ui.js';
import { drawMe, fr, me } from './walk.js';
import { SKIES } from './world.js';

// ── 이웃 ──
const PAGE = 20;
let people = null;
let shown = PAGE;
const AGAIN = 20000; // 열어 둔 동안 온라인 표시를 새로 받는 간격
const FRESH = 300000; // 목록은 커서 이만큼 지났을 때만 통째로 다시 받는다
let since = 0;
let timer;
let word = ''; // 찾는 이름
let com = null; // 고른 공동체와 목장
let farm = null;
export function nearSheet() {
  shown = PAGE;
  word = '';
  com = farm = null;
  sheet(
    'near',
    stall(
      '이웃 숲',
      `<label class="find">${svg(FIND, 21, 2.6)}<input type="search" enterkeyhint="search" autocomplete="off" placeholder="이름으로 찾기" aria-label="이름으로 찾기"></label><div class="subs com"></div><div class="subs farm"></div><div class="body scs"></div>`,
    ),
    'tall',
  );
  const input = $('#sheet .find input');
  input.addEventListener('input', () => {
    word = input.value.replace(/\s/g, '');
    com = farm = null; // 이름은 모든 이웃에서 찾는다
    nearTop();
  });
  input.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && input.blur());
  nearDraw();
  nearLoad();
}
// 공동체와 목장 고르기. 'c12'는 공동체, 'f34'는 목장, 빈 값은 모두이다
export function nearIn(v) {
  const id = +v.slice(1);
  if (v[0] === 'f') { farm = id; com = people.find((p) => p.farm === id)?.com ?? null; }
  else { com = id || null; farm = null; }
  word = $('#sheet .find input').value = '';
  nearTop();
}
function nearTop() {
  shown = PAGE;
  sheetEl.classList.remove('first');
  nearDraw();
  $('#sheet .body').scrollTop = 0;
}
// 첫소리만 쳐도 찾고, 아직 받침을 치지 않은 마지막 글자도 찾는다
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const like = (c, q, last) => {
  if (c === q) return true;
  const n = c.charCodeAt(0) - 44032, m = q.charCodeAt(0) - 44032;
  if (n < 0 || n > 11171) return false;
  return CHO.includes(q) ? CHO[Math.floor(n / 588)] === q : last && m >= 0 && m % 28 === 0 && n - n % 28 === m;
};
const named = (name, q) => {
  const a = [...name.replace(/\s/g, '').toLowerCase()], b = [...q.toLowerCase()];
  return a.some((_, i) => i + b.length <= a.length && b.every((c, j) => like(a[i + j], c, j === b.length - 1)));
};
// 이웃이 있는 공동체나 목장만, 내가 속한 곳을 앞에 두고 보여 준다
const places = (list, id, name, mine) =>
  [...new Map(list.filter((p) => p[id]).map((p) => [p[id], p[name]]))].sort(([a], [b]) => (b === mine) - (a === mine) || a - b);
function subsDraw() {
  const { me } = host, own = me.is_pastor || me.is_dept ? null : me.farm_id, all = people ?? [];
  const chip = (v, l, on) => `<button data-a="nearIn" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${!!on}">${l}</button>`;
  const coms = places(all, 'com', 'comName', me.community_id), farms = com ? places(all.filter((p) => p.com === com), 'farm', 'farmName', own) : [];
  paintH(
    $('#sheet .subs.com'),
    coms.length
      ? chip('', '전체', !com) + (all.some((p) => p.farm && p.farm === own) ? chip('f' + own, '내 목장', farm && farm === own) : '')
        + coms.map(([id, l]) => chip('c' + id, l, id === com && !(farm && farm === own))).join('')
      : '',
  );
  paintH($('#sheet .subs.farm'), farms.length ? chip('c' + com, '모든 목장', !farm) + farms.map(([id, l]) => chip('f' + id, l, id === farm)).join('') : '');
}
function nearAgain() {
  clearTimeout(timer);
  timer = setTimeout(() => ui.sheet === 'near' && (document.hidden ? nearAgain() : nearLoad()), AGAIN);
}
// 서버(forestPeople)와 같은 순서: 자기 숲에 있는 사람, 놀러 가 있는 사람, 같은 목장, 같은 공동체, 나머지
const rank = (p) => p.online === 'home' ? 0 : p.online ? 1 : p.farm && p.farm === host.me.farm_id ? 2 : p.com && p.com === host.me.community_id ? 3 : 4;
async function load() {
  if (people && Date.now() - since < FRESH) {
    const here = new Map((await online()).map((p) => [p.id, p]));
    const list = people.map((p) => ({ ...p, online: null, host: null, hostName: '', ...here.get(p.id) }));
    // 목록에 없는 사람은 그사이 숲을 연 이웃이다
    if (list.filter((p) => p.online).length === here.size) return list.sort((a, b) => rank(a) - rank(b));
  }
  const list = await neighbors();
  since = Date.now();
  return list;
}
function nearLoad() {
  nearAgain();
  load().then((l) => {
    people = l;
    if (ui.sheet === 'near') nearDraw();
  }, (e) => {
    if (ui.sheet === 'near' && !people) $('#sheet .wait').textContent = host.errorText(e);
  });
}
export function nearMore() {
  shown += PAGE;
  sheetEl.classList.remove('first');
  nearDraw();
}
// 이름을 치는 동안에도 온라인 표시를 새로 받으므로, 찾는 칸은 두고 달라진 곳만 바꾼다
function nearDraw() {
  subsDraw();
  const all = people?.filter((p) => p.id !== away?.id && (word ? named(p.name, word) : farm ? p.farm === farm : !com || p.com === com));
  const nw = net.notes.filter((n) => n.x).length, ns = net.notes.length;
  const mine = `<button class="sc nb bd" data-a="board"><img src="${th.board(S.paint.board, 3)}" alt=""><span class="tx"><b>내 게시판${
    nw ? `<em class="nw">새 글 ${nw}</em>` : ''
  }</b><small>${ns ? `포스트잇 ${ns}장` : '방문한 사람에게 한마디 쓰기'}</small></span>${svg(NEXTI, 20, 2.8)}</button>`;
  const list = all?.slice(0, shown).map((f, i) => {
    const s = SKIES[f.sky] ?? SKIES.spring;
    return `<button class="sc nb" style="--i:${
      Math.min(i, 8) + 1
    }" data-a="visit" data-v="${f.id}"><span class="win" style="--a:${s.top};--b:${s.low};--g:${s.grass}"><img src="${
      th.half(f.look)
    }" alt=""></span><span class="tx"><b>${f.name}${f.online ? '<em class="on">온라인</em>' : ''}</b>${f.aff ? `<small class="aff">${f.aff}</small>` : ''}<small class="msg">${
      f.host ? f.host === host.me.id ? '내 숲에 놀러 와 있어요' : `${f.hostName}님의 숲에 놀러 가 있어요` : f.msg ? esc(f.msg) : '숲을 가꾸고 있어요'
    }</small><span class="gds"><span class="gd">놀러 가기</span>${
      f.host && f.host !== host.me.id && f.host !== away?.id ? `<span class="gd to" data-a="visit" data-v="${f.host}">따라가기</span>` : ''
    }</span></span></button>`;
  }).join('');
  const rest = !people
    ? '<p class="note1 wait">이웃을 찾는 중이에요</p>'
    : !people.length
    ? `<div class="blank"><img src="${th.crit('dove')}" alt="">아직 숲을 연 이웃이 없어요</div>`
    : !all.length
    ? `<div class="blank"><img src="${th.crit('dove')}" alt="">${word ? '그런 이름의 이웃이 없어요' : '이곳에는 숲을 연 이웃이 없어요'}</div>`
    : all.length > shown
    ? '<button class="btn lite" data-a="nearMore">더 보기</button>'
    : '';
  paintH($('#sheet .body'), `${word || com || away ? '' : mine}${list ?? ''}${rest}`);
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
