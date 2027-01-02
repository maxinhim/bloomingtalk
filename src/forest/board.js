import { KING } from '../../shared/fish.js';
import { MSG_MAX, NOTE_MAX, PRAY_MAX, STICKERS } from '../../shared/forest.js';
import * as H from './church.js';
import { $, $$ } from './dom.js';
import { fishPic } from './files.js';
import { boardE, drawBoard } from './forest.js';
import { host } from './host.js';
import { btn, coin, esc, HEART, PENCIL, svg } from './html.js';
import * as K from './models.js';
import { CRIT, rnd, SHELLS } from './models.js';
import { poke, spotOf } from './scene.js';
import { snd } from './sound.js';
import { away, S } from './state.js';
import { kingOf, net, save } from './sync.js';
import { th } from './thumbs.js';
import { ui } from './ui-state.js';
import { card, closeCard, draw, sheet, stall, toast } from './ui.js';
import { goTo, me } from './walk.js';
import * as W from './world.js';

// ── 게시판: 주인의 한마디와 손님의 포스트잇 ──
const HAND = ['또박또박', '동글동글', '흘려 쓴'];
const HRT = 'data:image/svg+xml;utf8,'
  + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 208 208"><defs><radialGradient id="a" cx=".33" cy=".26" r=".9"><stop offset="0" stop-color="#ffb0be"/><stop offset=".45" stop-color="#ff7189"/><stop offset="1" stop-color="#e94565"/></radialGradient></defs><path d="M104 186C56 150 19 119 19 77a45 45 0 0 1 85-21 45 45 0 0 1 85 21c0 42-37 73-85 109z" fill="url(#a)" stroke="#fff" stroke-width="15" stroke-linejoin="round" paint-order="stroke"/><ellipse cx="65" cy="67" rx="18" ry="11" transform="rotate(-38 65 67)" fill="#fff" opacity=".62"/></svg>',
  );
const stk = (k) =>
  k === 'heart'
    ? HRT
    : k === 'tulip'
    ? W.thumb('st-t', () => K.flower('pink'), { cut: 1 })
    : k === 'berry'
    ? W.thumb('st-b', () => K.fruit('berry', 1), { cut: 1 })
    : k === 'pinkshell'
    ? W.thumb('st-s', () => K.shell(SHELLS[k][1]), { cut: 1, up: .9 })
    : th.crit(k);
const by = ({ name, look }) => `<span class="by"><img src="${th.me(look)}" alt="">${name}</span>`;
const mine = () => ({ name: '나', look: S.look });
export const notesOf = () => away ? away.notes : net.notes;
const noteH = (n, i, neu) =>
  `<button class="note h${n.f} ${neu ? 'fresh' : ''}" style="--p:${H.NOTE[n.p % 6]};--r:${
    [-1.8, 1.5, 1.1, -1.3, -.8, 1.9][i % 6]
  }deg" data-a="open" data-v="${n.id}"><span class="tx">${esc(n.t)}</span>${n.s ? `<img class="stk" src="${stk(n.s)}" alt="">` : ''}${by(n.by === 'me' ? mine() : n)}${
    n.x && !away ? '<em>새 글</em>' : ''
  }${n.h ? '<span class="lv hearts"><i class="on"></i></span>' : ''}</button>`;
export function boardTap() {
  snd.tap();
  poke(boardE(), 2);
  const [x, z] = spotOf('hall');
  goTo(x - .92, z + 1.12, .12, () => me.a = .35);
  boardSheet();
}
// 내가 적어 걸어 두는 두 장: 숲에 온 분들께 하는 한마디와 기도제목
const LETTERS = {
  me: { max: MSG_MAX, title: '숲에 온 분들께', empty: '숲에 온 사람들에게 하고 싶은 말을 적어 보세요', first: '한마디 쓰기', eg: '어서 오세요! 천천히 둘러보세요' },
  pray: { max: PRAY_MAX, title: '기도제목', empty: '함께 기도하고 싶은 제목을 적어 보세요', first: '기도제목 쓰기', eg: '놀러 온 이웃도 함께 볼 수 있어요' },
};
const isLetter = (k) => Object.hasOwn(LETTERS, k);
function letterH(k, neu) {
  const m = away ? away[k === 'me' ? 'msg' : 'pray'] : S.board[k], o = LETTERS[k];
  if (!m && away) return '';
  return `${k === 'pray' ? '<h3>기도제목</h3>' : ''}<div class="letter ${k === 'pray' ? 'pray' : ''} h${m?.f ?? 0} ${
    neu === k ? 'fresh' : ''
  }"><i class="pin"></i><span class="tx ${m ? '' : 'none'}">${m ? esc(m.t) : o.empty}</span><div class="by">${
    away ? '' : `<button class="ed" data-a="write" data-v="${k}">${svg(PENCIL, 18)}${m ? '고치기' : o.first}</button>`
  }${k === 'me' ? by(away ?? mine()) : ''}</div></div>`;
}
// ── 금주의 낚시 왕: 모든 숲의 게시판에 똑같이 걸린다 ──
let king = null; // 마지막으로 받은 순위
const row = (r) =>
  `<li class="p${r.place} ${r.id === host.me.id ? 'my' : ''}"><i>${r.place}</i><img class="fc" src="${th.me(r.look)}" alt=""><b>${r.name}<small>${CRIT[r.fish]?.name ?? '물고기'}</small></b>${
    fishPic(r.fish) ? `<img class="fs" src="${fishPic(r.fish)}" alt="">` : ''
  }<strong>${r.cm.toFixed(1)}<small>cm</small></strong></li>`;
const kingH = () =>
  `<div class="top3"><b>금주의 낚시 왕</b><small>토요일 밤 10시 마감. 가장 큰 물고기로 겨뤄요</small><span>${
    KING.map((n, i) => `<em class="p${i + 1}">${i + 1}등 ${coin}${n}</em>`).join('')
  }</span></div>${
    !king
      ? '<p class="none">순위를 불러오고 있어요</p>'
      : king.fail
      ? '<p class="none">순위를 불러오지 못했어요</p>'
      : king.top.length
      ? `<ol>${king.top.map(row).join('')}</ol>`
      : '<p class="none">아직 낚은 사람이 없어요. 바다를 눌러 첫 번째로 낚아 보세요</p>'
  }${king?.last?.length ? `<p class="past"><b>지난주</b>${king.last.map((r) => `<span>${r.place}등 ${r.name} ${r.cm.toFixed(1)}cm</span>`).join('')}</p>` : ''}`;
function kingLoad() {
  const show = () => {
    const el = $('#sheet .king');
    if (el) el.innerHTML = kingH();
  };
  kingOf().then((r) => king = r, () => king ??= { fail: 1 }).then(() => {
    show();
    if (king.fail) king = null;
  });
}
export function boardSheet(neu) {
  const ns = notesOf();
  sheet(
    'board',
    stall(
      away ? away.name + '님의 게시판' : '내 게시판',
      `<div class="body cork"><div class="king">${kingH()}</div>${letterH('me', neu)}${letterH('pray', neu)}<h3>방명록 <span>${ns.length ? ns.length + '장' : ''}</span></h3>${
        ns.length
          ? `<div class="notes">${[0, 1].map((q) => `<div>${ns.map((n, i) => i % 2 === q ? noteH(n, i, n.id === neu) : '').join('')}</div>`).join('')}</div>`
          : `<div class="blank"><img src="${stk('dove')}" alt="">${away ? '첫 포스트잇을 붙여 주세요' : '이웃이 놀러 오면 여기에 포스트잇이 붙어요'}</div>`
      }</div>${away ? `<div class="foot">${btn('포스트잇 쓰기', 'write', 'guest')}</div>` : ''}`,
      { hue: away ? '' : 'hall' },
    ),
    'mid2',
  );
  kingLoad();
  if (isLetter(neu)) $('#sheet .fresh')?.scrollIntoView({ block: 'nearest' });
}
// 내 게시판을 닫으면 새 글 표시를 지운다
export function seenNotes() {
  const fresh = net.notes.filter((n) => n.x);
  if (away || !fresh.length) return;
  fresh.forEach((n) => delete n.x);
  host.api.readForestNotes(Math.max(...fresh.map((n) => n.id))).catch(() => {});
  drawBoard();
  draw();
}

// 쓰다 만 글은 이 휴대폰에 적어 둔다. id는 누구의 게시판에 붙일 글인지(me와 pray는 내 한마디와 기도제목)
const DRAFT = () => 'forest-draft-' + host.me.id;
const draft = () => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT()));
  } catch {
    return null;
  }
};
const keep = (pen) => {
  try {
    pen ? localStorage.setItem(DRAFT(), JSON.stringify(pen)) : localStorage.removeItem(DRAFT());
  } catch {}
};
export function writeSheet(kind) {
  const own = isLetter(kind), o = LETTERS[kind];
  if (own === !!away) return;
  const id = own ? kind : away.id, old = draft(), m = own ? S.board[kind] : null, max = own ? o.max : NOTE_MAX;
  ui.pen = old?.id === id ? old : { id, t: m?.t ?? '', p: own ? 0 : Math.floor(rnd(6)), f: m?.f ?? 0, s: '' };
  ui.tool = own ? '글씨' : '종이';
  sheet(
    'write',
    stall(
      own ? o.title : '포스트잇 쓰기',
      `<div class="body cork desk"><div class="big ${own ? 'letter' : 'note'} h${ui.pen.f}" style="--p:${H.NOTE[ui.pen.p]}">${
        own ? '<i class="pin"></i>' : ''
      }<textarea class="tx" maxlength="${max}" placeholder="${own ? o.eg : '따뜻한 한마디를 남겨 보세요'}" aria-label="내용">${
        esc(ui.pen.t)
      }</textarea><img class="stk" alt="" hidden><div class="by"><img src="${th.me(S.look)}" alt="">나<span class="cnt2"></span></div></div></div><div class="tools">${
        own ? '' : `<div class="seg">${['종이', '글씨', '스티커'].map((t) => `<button data-a="tool" data-v="${t}">${t}</button>`).join('')}</div>`
      }<div class="opts"></div>${btn(own ? '게시판에 걸기' : '게시판에 붙이기', 'stick')}</div>`,
      { back: 'board' },
    ),
    'fit',
  );
  const t = $('#sheet textarea');
  t.addEventListener('input', () => {
    ui.pen.t = t.value;
    keep(ui.pen);
    count();
  });
  t.addEventListener('keydown', (e) => e.stopPropagation());
  penDraw();
}
const count = () => {
  const a = $('#sheet textarea');
  a.style.height = 'auto';
  a.style.height = a.scrollHeight + 'px';
  const n = [...ui.pen.t].length, max = LETTERS[ui.pen.id]?.max ?? NOTE_MAX, off = isLetter(ui.pen.id) && S.board[ui.pen.id] && !ui.pen.t.trim();
  $('#sheet .cnt2').textContent = n > max * .6 ? `${n}/${max}` : '';
  // 걸어 둔 글을 모두 지우면 게시판에서 뗄 수 있다
  const b = $('#sheet [data-a=stick]');
  b.textContent = off ? '게시판에서 떼기' : isLetter(ui.pen.id) ? '게시판에 걸기' : '게시판에 붙이기';
  b.classList.toggle('off', !off && !ui.pen.t.trim());
};
export function penSet(k, v) {
  ui.pen[k] = v;
  if (ui.pen.t.trim()) keep(ui.pen);
  penDraw();
}
export function penDraw() {
  const b = $('#sheet .big'), s = $('#sheet .big>.stk');
  b.className = b.className.replace(/ h\d/, ' h' + ui.pen.f);
  b.style.setProperty('--p', H.NOTE[ui.pen.p]);
  s.hidden = !ui.pen.s;
  if (ui.pen.s) s.src = stk(ui.pen.s);
  $$('#sheet .seg button').forEach((x) => x.classList.toggle('on', x.dataset.v === ui.tool));
  const o = $('#sheet .opts'), y = o.scrollLeft;
  o.innerHTML = ui.tool === '종이'
    ? H.NOTE.map((c, i) => `<button class="sheetp ${i === ui.pen.p ? 'on' : ''}" style="--p:${c}" data-a="pen" data-v="p:${i}" aria-label="종이 ${i + 1}"></button>`)
      .join('')
    : ui.tool === '글씨'
    ? HAND.map((h, i) => `<button class="hd h${i} ${i === ui.pen.f ? 'on' : ''}" data-a="pen" data-v="f:${i}">${h}</button>`).join('')
    : ['', ...STICKERS].map((k) =>
      `<button class="sk ${k === ui.pen.s ? 'on' : ''}" data-a="pen" data-v="s:${k}" aria-label="${k ? '스티커' : '없음'}">${
        k ? `<img src="${stk(k)}" alt="">` : '없음'
      }</button>`
    ).join('');
  o.scrollLeft = y;
  count();
}
let sending = false;
export async function stick() {
  const pen = ui.pen, t = pen.t.trim(), own = isLetter(pen.id), host1 = away, off = own && !t && S.board[pen.id];
  if (!t && !off) return snd.bonk(), toast('한 줄만 적어도 좋아요');
  if (sending) return;
  if (own) {
    S.board[pen.id] = t ? { t, f: pen.f } : null;
    save();
  } else {
    const b = $('#sheet [data-a=stick]');
    sending = true;
    b.classList.add('off');
    b.textContent = '붙이는 중';
    try {
      const { id } = await host.api.addForestNote({ id: pen.id, body: t, paper: pen.p, pen: pen.f, sticker: pen.s });
      host1.notes.unshift({ id, by: 'me', t, p: pen.p, f: pen.f, s: pen.s });
    } catch (e) {
      snd.bonk();
      toast(host.errorText(e));
      b.classList.remove('off');
      b.textContent = '게시판에 붙이기';
      return;
    } finally {
      sending = false;
    }
  }
  keep(null);
  ui.pen = null;
  if (away !== host1) return;
  snd.paper();
  if (ui.sheet === 'write') boardSheet(own ? pen.id : away.notes[0].id);
  drawBoard();
  poke(boardE(), 6);
  draw();
  setTimeout(() => toast(off ? '게시판에서 뗐어요' : own ? '게시판에 걸었어요' : `${host1.name}님의 게시판에 붙였어요`), 500);
}
export function noteCard(v) {
  const n = notesOf().find((n) => n.id === +v);
  if (!n) return;
  snd.paper();
  const me1 = n.by === 'me';
  card(
    `<div class="modal bare"><div class="note big h${n.f}" style="--p:${H.NOTE[n.p % 6]}"><span class="tx">${esc(n.t)}</span>${
      n.s ? `<img class="stk" src="${stk(n.s)}" alt="">` : ''
    }${by(me1 ? mine() : n)}</div><div class="btns">${
      away ? btn('닫기', 'close', '', 'lite') : n.h ? btn('마음을 전했어요', 'close', '', 'lite') : btn(svg(HEART, 22) + '고마워요', 'thank', n.id)
    }${!away || me1 || host.me.is_owner ? btn('떼기', 'peel', n.id, 'lite sq') : ''}</div></div>`,
    'note',
  );
}
export function thank(v) {
  const n = net.notes.find((n) => n.id === +v);
  if (!n) return;
  n.h = true;
  snd.yay();
  closeCard();
  boardSheet();
  host.api.thankForestNote(n.id).then(() => toast(`${n.name}님에게 고마운 마음을 전했어요`, stk('heart')), (e) => {
    n.h = false;
    toast(host.errorText(e));
  });
}
// 뗀 포스트잇은 되돌리기 단추가 사라진 뒤에 정말로 지운다
const peeled = new Map();
const dropNote = (id) => {
  clearTimeout(peeled.get(id));
  peeled.delete(id);
  host.api.deleteForestNote(id).catch(() => {});
};
export const dropPeeled = () => [...peeled.keys()].forEach(dropNote);
export function peel(v) {
  const L = notesOf(), i = L.findIndex((n) => n.id === +v), where = away;
  if (i < 0) return;
  const [n] = L.splice(i, 1);
  const show = (id) => {
    if (away !== where) return;
    drawBoard();
    if (ui.sheet === 'board') boardSheet(id);
    draw();
  };
  snd.paper();
  closeCard();
  show();
  peeled.set(n.id, setTimeout(dropNote, 5500, n.id));
  toast('포스트잇을 뗐어요', null, () => {
    clearTimeout(peeled.get(n.id));
    peeled.delete(n.id);
    L.splice(i, 0, n);
    snd.paper();
    show(n.id);
  });
}
// 숲을 열었을 때 새로 붙은 포스트잇이 있으면 게시판이 흔들리며 알린다
export function boardNews() {
  const fresh = net.notes.filter((n) => n.x);
  if (!fresh.length) return;
  const e = boardE(), n = fresh[0];
  poke(e, 9);
  W.burst(e.x, 1.4, e.z + .3, { n: 18, c: [H.NOTE[n.p % 6], '#fff', '#ffe27a'], up: 2.6 });
  snd.paper();
  toast(fresh.length > 1 ? `새 포스트잇이 ${fresh.length}장 붙었어요` : `<b>${n.name}님</b>이 포스트잇을 붙였어요`, th.me(n.look));
}
