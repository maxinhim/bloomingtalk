import { RULES } from '../../shared/talent.js';
import { priceOf } from '../../shared/forest.js';
import { A } from './actions.js';
import { greet } from './folk.js';
import { sheetEl, tags } from './dom.js';
import { btn, CROSS, svg } from './html.js';
import * as P from './look.js';
import { DYE, FLOWERS } from './models.js';
import { sws } from './shop.js';
import { away, S, today } from './state.js';
import { net, save } from './sync.js';
import { lazy, th } from './thumbs.js';
import { tour } from './tour.js';
import { ui } from './ui-state.js';
import { card, cell, closeCard, draw, got, own, pan, price, sheet, stall, tabsH, toast } from './ui.js';
import { drawMe, me } from './walk.js';
import * as W from './world.js';

export const LT = {
  생김새: ['얼굴', '머리', '눈', '입'],
  메이크업: ['볼', '입술', '눈', '꾸밈'],
  의상: ['set', 'top', 'bot', 'shoe'],
  소품: ['hat', 'glass', 'neck', 'ear', 'back', 'hand'],
};
export const mine = (k) => !priceOf('wear', k) || S.wear.includes(k);
// 입어 보는 것까지 더한 지금 모습
export function seenLook() {
  const on = { ...S.look.on };
  if (ui.fit.set) {
    delete on.top;
    delete on.bot;
  }
  if (ui.fit.top || ui.fit.bot) delete on.set;
  return { ...S.look, on: { ...on, ...ui.fit } };
}
export const wornNow = () => P.wearing(seenLook());
// 눈, 눈썹, 입은 그 자리만 크게 보여 주어 모양 차이가 바로 보인다
const ZOOM = { mouth: [.105, .196, .084], eye: [.1, .34, .155], lash: [.1, .35, .155], brow: [.1, .4, .15], beard: [.1, .13, .17] };
const zoomed = (l, k) => {
  const [x, y, h] = ZOOM[k];
  return lazy('v|z' + k + JSON.stringify(l), () => {
    const o = P.me(l, k);
    o.scale.setScalar(1);
    o.rotation.y = .32;
    return o;
  }, { box: [x - h, y - h, .26, x + h, y + h, .34], up: .02 });
};
// ids: 보여 줄 번호만 (머리 모양은 남녀가 다르다)
const faces = (list, key, ids = list.map((_, i) => i)) =>
  `<div class="pick">${
    ids.map((i, n) => {
      const l = { ...S.look, on: {}, [key]: i };
      return cell(ZOOM[key] ? zoomed(l, key) : th.me(l), list[i], '', 'set', key + ':' + i, (S.look[key] === i ? 'on' : '') + (ZOOM[key] ? ' zo' : ''), Math.min(n, 8));
    }).join('')
  }</div>`;
const free = '<span>언제나 무료</span>';
const SXN = { f: '여자', m: '남자' };
const NOUN = { shoe: '신발', hat: '모자', neck: '소품' };
// 남자 옷이나 여자 옷이 먼저, 함께 입는 옷은 그 아래
function wearList(s, on) {
  const x = S.look.sex,
    own1 = P.itemsOf(s, x),
    all = P.itemsOf(s, ''),
    grid = (L) =>
      `<div class="pick">${
        L.map((q, n) => {
          const cost = priceOf('wear', q);
          return cell(
            th.wear(q),
            P.ITEMS[q].name,
            mine(q) ? own(on[s] === q ? '입는 중' : cost ? '가진 것' : '기본') : price(cost),
            'fit',
            q,
            on[s] === q ? 'on' : '',
            Math.min(n, 8),
          );
        }).join('')
      }</div>`;
  return own1.length && all.length ? `<h3>${SXN[x]} ${NOUN[s] || '옷'}</h3>${grid(own1)}<h3>남녀 공용</h3>${grid(all)}` : grid(own1.length ? own1 : all);
}
function lookBody() {
  const l = S.look, s = ui.sub[ui.part];
  if (ui.part === '생김새') {
    return s === '얼굴'
      ? `<h3>피부색${free}</h3>${sws(P.SKIN, l.skin, 'skin')}<h3>눈썹${free}</h3>${faces(P.BROWS, 'brow')}`
      : s === '머리'
      ? `<h3>머리 색${free}</h3>${sws(P.HAIRC, l.hc, 'hc')}<h3>${SXN[l.sex]} 머리${free}</h3>${faces(P.HAIRS, 'hair', P.HAIRSOF[l.sex])}`
      : s === '눈'
      ? `<h3>눈 모양${free}</h3>${faces(P.EYES, 'eye')}<h3>눈동자 색${free}</h3>${sws(P.EYEC, l.ec, 'ec')}`
      : `<h3>입 모양${free}</h3>${faces(P.MOUTHS, 'mouth')}${l.sex === 'm' ? `<h3>수염${free}</h3>${faces(P.BEARDS, 'beard')}` : ''}`;
  }
  if (ui.part === '메이크업') {
    return s === '볼'
      ? `<h3>볼터치${free}</h3>${sws(P.BLUSH, l.blush, 'blush')}`
      : s === '입술'
      ? `<h3>입술 색${free}</h3>${sws(P.LIPS, l.lip, 'lip')}`
      : s === '눈'
      ? `<h3>눈 화장${free}</h3>${sws(P.SHADE, l.shade, 'shade')}<h3>속눈썹${free}</h3>${faces(P.LASH, 'lash')}`
      : `<h3>얼굴 꾸미기${free}</h3>${faces(P.DOTS, 'dot')}`;
  }
  const on = wornNow(), k = on[s], d = k && mine(k) && !(s === 'set' && ui.fit.set), dy = d ? DYE.filter((c) => S.dyes[c] > 0 && c !== l.dye[k]) : [];
  return (d && (dy.length || l.dye[k])
    ? `<div class="dyes in">${l.dye[k] ? `<button data-a="wdye" data-v="${k}:"><i class="orig"></i>원래 색</button>` : ''}${
      dy.map((c) => `<button data-a="wdye" data-v="${k}:${c}"><img src="${th.dye(c)}" alt="">${FLOWERS[c][0]}<em>${S.dyes[c]}</em></button>`).join('')
    }</div>`
    : '') + wearList(s, on);
}
// 여자와 남자는 머리, 얼굴, 옷을 따로 기억한다. 바꾸었다가 돌아와도 그대로다
const OWN = ['hair', 'eye', 'brow', 'mouth', 'beard', 'blush', 'lip', 'shade', 'lash', 'dot', 'on'];
const SEXH = { f: { hair: 1, blush: 1, lash: 1 }, m: { hair: 0, blush: 0, lash: 0 } };
const asSex = (v) => v === S.look.sex ? S.look : { ...S.look, ...Object.fromEntries(OWN.map((k) => [k, k === 'on' ? {} : 0])), ...SEXH[v], ...S.alt[v], sex: v };
export function setSex(v) {
  S.alt[S.look.sex] = Object.fromEntries(OWN.map((k) => [k, S.look[k]]));
  S.look = asSex(v);
  ui.fit = {};
  if (!subsOf(ui.part).includes(ui.sub[ui.part])) ui.sub[ui.part] = subsOf(ui.part)[0];
}
// 처음 온 사람은 내 모습을 고르고 꾸민 다음, 설명을 보고 숲을 시작한다. 도중에 나가면 하던 데부터 다시 한다
const iamCard = () =>
  card(
    `<div class="modal"><b class="tt2">내 모습을 골라 주세요</b><div class="pick two">${
      ['f', 'm'].map((v) => `<button class="it" data-a="iam" data-v="${v}"><img class="th" src="${th.half(asSex(v))}" alt="">${SXN[v]}</button>`).join('')
    }</div><small>언제든지 바꾸고 꾸밀 수 있어요</small></div>`,
    'iam',
  );
const HIDE = 'forestnews3'; // 오늘 하루 보지 않기를 누른 날
// 글을 쓰면 받는 달란트가 늘고, 연속 기록을 세는 법이 바뀌고, 꾸미기 값이 내렸다고 알리는 창. 서버가 정한 동안 숲을 열 때마다 띄운다. 처음 온 사람에게는 띄우지 않는다
export function saleCard() {
  if (!net.sale || !S.step || ui.card || ui.sheet || ui.mode || localStorage.getItem(HIDE) === today()) return;
  got(
    th.deco('fountain'),
    '달란트 소식 세 가지',
    '',
    [['글 쓰러 가기', 'church'], ['꾸미러 가기', 'deco', , 1], ['오늘 하루 보지 않기', 'hidesale', , 1], ['취소', 'close', , 1]],
    `<ul class="two-news"><li><img src="${th.icon('bible')}" alt=""><span><b>글 쓰기 10 → ${RULES.morning.amount}달란트</b>묵상과 감사일기 각각 하루 첫 글에 받아요.</span></li><li><img src="${th.icon('diary')}" alt=""><span><b>감사일기, 주말도 연속!</b>묵상은 월~금만 연속으로 세요. 둘 다 주말에 쉬어도 이어져요. 놓친 평일 하루는 그 주 토요일에만 채울 수 있어요.</span></li><li><img src="${
      th.deco('bench')
    }" alt=""><span><b>꾸미기 값은 3분의 1로</b>소품과 의상 값이 크게 내렸어요.${net.sale.back ? ` 차액 ${net.sale.back}달란트도 돌려드렸어요.` : ''}</span></li></ul>`,
  );
}
export const hideSale = () => {
  localStorage.setItem(HIDE, today());
  closeCard();
};
export function hello() {
  if (S.step || S.guide > 2) return greet();
  [iamCard, dressUp, firstTour][S.guide]();
}
const upTo = (n) => {
  S.guide = n;
  save();
};
function dressUp() {
  ui.first = true;
  ui.part = '생김새';
  ui.sub.생김새 = '머리';
  A.look();
}
// 외형을 꾸미던 판을 닫으면 설명으로 이어진다 (ui.js)
export function dressed() {
  ui.first = false;
  upTo(2);
  setTimeout(() => !away && !ui.card && !ui.sheet && firstTour(), 450);
}
const firstTour = () =>
  tour(() => {
    upTo(3);
    greet();
  });
export function iam(v) {
  if (v !== S.look.sex) setSex(v);
  drawMe();
  closeCard();
  draw();
  me.wave = 1.5;
  upTo(1);
  dressUp();
}
// 입어 본 것마다 그 옆에 빨간 X를 띄운다. 누르면 그것만 벗는다. [오른쪽(1)인지 왼쪽(-1)인지, 높이]
const SIDE = { hat: [1, 1.3], glass: [-1, .95], ear: [1, .88], neck: [-1, .66], set: [1, .5], top: [1, .5], back: [-1, .4], hand: [1, .28], bot: [-1, .2], shoe: [-1, .06] };
let offs = null, offK = '';
export function fitTags() {
  const ks = ui.sheet === 'look' ? Object.keys(SIDE).filter((s) => ui.fit[s]) : [], k = ks.map((s) => ui.fit[s]).join();
  if (k !== offK) {
    offK = k;
    offs ??= tags.parentNode.insertBefore(Object.assign(document.createElement('div'), { id: 'offs' }), tags.nextSibling);
    offs.innerHTML = ks.map((s) => `<button data-a="unfit" data-v="${s}" aria-label="${P.ITEMS[ui.fit[s]].name} 빼기"><i>${svg(CROSS, 17, 3.4)}</i></button>`).join('');
  }
  if (!k) return;
  // 같은 쪽에서는 겹치지 않게 밀고, 오른쪽은 여자·남자 단추 위에서, 왼쪽은 판 위에서 멈춘다
  const gap = innerHeight > 700 ? 36 : 30, u = W.unit();
  for (const side of [1, -1]) {
    const row = ks.filter((s) => SIDE[s][0] === side), at = row.map((s) => W.toScreen(me.x, SIDE[s][1], me.z)), end = sheetEl.offsetTop - (side > 0 ? 82 : 20);
    for (let i = 1; i < row.length; i++) at[i][1] = Math.max(at[i][1], at[i - 1][1] + gap);
    row.forEach((s, i) => {
      const y = Math.min(at[i][1], end - (row.length - 1 - i) * gap);
      offs.children[ks.indexOf(s)].style.transform = `translate(${(at[i][0] + side * u * .52).toFixed(1)}px,${y.toFixed(1)}px)`;
    });
  }
}
const subsOf = (t) => LT[t].filter((s) => t !== '소품' || P.itemsOf(s, S.look.sex).length + P.itemsOf(s, '').length);
export const otherSex = (k) => {
  const x = P.ITEMS[k].sex;
  if (!x || x === S.look.sex) return 0;
  toast(`${SXN[x]} ${NOUN[P.ITEMS[k].slot] || '옷'}이에요. 내 모습을 ${SXN[x]}로 바꾸면 ${/shoe/.test(P.ITEMS[k].slot) ? '신을' : '쓸'} 수 있어요`);
  return 1;
};
export function lookSheet() {
  const f = Object.values(ui.fit),
    sum = f.reduce((a, k) => a + priceOf('wear', k), 0),
    nm = (k) => P.SLOTS[k] ?? k,
    sx = `<div class="sexs">${['f', 'm'].map((v) => `<button data-a="sex" data-v="${v}" class="${v === S.look.sex ? 'on' : ''}">${SXN[v]}</button>`).join('')}</div>`;
  sheet(
    'look',
    stall(
      '내 모습',
      pan(lookBody(), {
        tabs: tabsH(Object.keys(LT).map((t) => [t, t]), ui.part, 'lt'),
        subs: `<div class="subs">${
          subsOf(ui.part).map((t) => `<button data-a="lsub" data-v="${t}" class="${t === ui.sub[ui.part] ? 'on' : ''}">${nm(t)}</button>`).join('')
        }</div>`,
      }) + `${
        f.length || ui.first
          ? `<div class="foot btns">${
            f.length ? btn(f.length > 1 ? `${f.length}가지 사기` : '사기', 'buywear', '', '', sum) : ''
          }${ui.first ? btn('다 꾸몄어요', 'close', '', f.length ? 'lite' : '') : ''}</div>`
          : ''
      }`,
      { pill: sx },
    ),
    'mid',
    ui.part + ui.sub[ui.part],
  );
}
