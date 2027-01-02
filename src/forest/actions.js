import { priceOf } from '../../shared/forest.js';
import { boardSheet, boardTap, noteCard, peel, penDraw, penSet, stick, thank, writeSheet } from './board.js';
import { bookSheet, seeCard } from './book.js';
import { unlift } from './carry.js';
import { churchTap } from './chapel.js';
import { $, app, cardEl } from './dom.js';
import { hideSale, iam, lookSheet, LT, mine, otherSex, setSex, wornNow } from './dress.js';
import { dyeBar, paint, tapAny, tintCard } from './dye.js';
import { baitCard, cast, unfish } from './fish.js';
import { addDye, folkTap, give, guestE } from './folk.js';
import { boardE, churchE, drawAll, drawGrass, drawItem, drawPlots, makeRoom, plotEnt, setSky } from './forest.js';
import { goal } from './goal.js';
import { host } from './host.js';
import { emote, emotes } from './live.js';
import * as P from './look.js';
import { FLOWERS } from './models.js';
import { door, nearIn, nearMore, nearSheet, setCard, travel } from './near.js';
import * as play from './play.js';
import { brushBar, draftMove, dropIt, placing, undraft } from './place.js';
import { harvest, water, waterCard } from './plots.js';
import { refund, refundSheet, refundSure } from './refund.js';
import { drop, ents, poke, spotOf } from './scene.js';
import { bagSheet, decoSheet, pic } from './shop.js';
import { snd, sound } from './sound.js';
import { away, gaveToday, S, today } from './state.js';
import { net, save } from './sync.js';
import { hex, th } from './thumbs.js';
import { approach } from './touch.js';
import { endTour, tour } from './tour.js';
import { mustPour } from './trees.js';
import { ui } from './ui-state.js';
import { bagHop, cardAt, closeCard, closeSheet, draw, pay, toast, view } from './ui.js';
import { clearSpot, drawMe, goTo, me } from './walk.js';
import * as W from './world.js';

// ── 버튼 ──
export const A = {
  back() {
    if (ui.mode === 'tour') return endTour();
    if (ui.mode === 'put') return undraft();
    if (ui.mode === 'lift') return unlift();
    if (ui.mode === 'brush') return A.unbrush();
    if (ui.mode === 'dye') return A.undye();
    if (ui.mode === 'fish') return unfish();
    if (ui.card && ui.card !== 'iam') return closeCard();
    if (ui.sheet === 'write') return boardSheet();
    if (ui.sheet === 'refund') return bagSheet();
    if (ui.sheet) return closeSheet();
    if (away && !host.visit) return travel(null);
    host.leave();
  },
  // 숲을 불러오지 못했을 때
  again() {
    location.reload();
  },
  // 설정의 설명 보기
  tour() {
    tour();
  },
  out() {
    host.leave();
  },
  sound(k) {
    sound.toggle(k);
    snd.pop();
    setCard();
  },
  conf() {
    if (ui.sheet) closeSheet();
    ui.card === 'set' ? closeCard() : setCard();
  },
  church() {
    if (!away && !ui.mode) churchTap();
  },
  // 사톡의 묵상과 감사일기 쓰기 화면으로 간다
  paper(k) {
    host.go('write-' + k);
  },
  board() {
    boardTap();
  },
  write(k) {
    const own = k === 'me' || k === 'pray';
    if (own === !!away) return;
    snd.tap();
    writeSheet(own ? k : 'guest');
  },
  tool(t) {
    ui.tool = t;
    snd.tap();
    penDraw();
  },
  pen(v) {
    const [k, x] = v.split(':');
    snd.tap();
    penSet(k, k === 's' ? x : +x);
  },
  stick,
  open: noteCard,
  see: seeCard,
  btab(g) {
    ui.book = g;
    snd.tap();
    bookSheet();
  },
  undo() {
    const f = ui.undo;
    ui.undo = null;
    f?.();
  },
  thank,
  peel,
  hint() {
    const g = goal();
    if (!g) return;
    if (g[2]) return g[2]();
    const e = g[1]?.();
    if (e) approach(e);
  },
  close() {
    if (ui.card && ui.sheet) return closeCard();
    closeCard();
    if (ui.sheet) closeSheet();
  },
  hidesale: hideSale,
  plant(k) {
    const free = S.step === 0 && k === 'potato';
    if (!free && !pay(['seed', k])) return;
    const i = ui.sel;
    S.plots[i] = { k, s: 0 };
    plotEnt(i);
    poke(ents.find((e) => e.layer === 'plot' && e.i === i), 8);
    snd.pop();
    if (S.step === 0) S.step = 1;
    ui.sel = i;
    waterCard(i);
    draw();
    save();
  },
  pick(i) {
    harvest(+i);
  },
  give,
  wear(h) {
    S.look.on.hat = h;
    drawMe();
    closeCard();
    me.wave = 1.5;
    save();
  },
  put(k) {
    placing({ t: k, stock: 1 });
  },
  buy(k) {
    if (net.talent < priceOf('deco', k)) return pay(['deco', k]);
    placing({ t: k });
  },
  seed() {
    placing({ t: 'flower', c: 'white' });
  },
  water,
  mustwater: mustPour,
  part(k) {
    snd.tap();
    tintCard({ k: ui.aim.k, part: k });
  },
  dye(c) {
    closeSheet();
    ui.mode = 'dye';
    ui.brush = c;
    dyeBar();
    view();
  },
  undye() {
    ui.mode = null;
    ui.brush = null;
    closeCard();
    view();
    draw();
  },
  // 낚시(fish.js)
  baits: baitCard,
  cast,
  unfish,
  ask(k) {
    const e = ents.find((e) => e.layer === 'folk' && e.k === k);
    folkTap(e);
  },
  gopost() {
    closeCard();
    A.church();
  },
  turn() {
    ui.draft.r = (ui.draft.r + 1) % 4;
    draftMove(ui.draft.x, ui.draft.z);
    snd.tap();
  },
  drop: dropIt,
  undraft,
  spin() {
    const i = ui.sel;
    i.r = ((i.r || 0) + 1) % 4;
    drop(ents.find((e) => e.item === i));
    poke(drawItem(i), 5);
    snd.tap();
    save();
  },
  stow() {
    const i = ui.sel;
    S.items = S.items.filter((x) => x !== i);
    drop(ents.find((e) => e.item === i));
    S.stock[i.t] = (S.stock[i.t] || 0) + 1;
    closeCard();
    snd.pop();
    drawGrass();
    toast('소지품에 넣어 두었어요', pic(i.t));
    setTimeout(bagHop, 60);
    save();
    draw();
  },
  hue(id) {
    closeSheet();
    if (!/^(church|hall)$/.test(id)) return tapAny(id);
    snd.tap();
    poke(id === 'hall' ? boardE() : churchE(), 2);
    tintCard({ k: id, part: ui.aim?.k === id ? ui.aim.part : 'wall' });
  },
  tint(c) {
    const first = S.step === 3;
    if (!ui.aim || !paint(ui.aim, c || null)) return;
    first ? closeCard() : tintCard(ui.aim);
  },
  take(c) {
    S.gave = { day: today(), from: [...gaveToday(), away.id] };
    addDye(c);
    closeCard();
    snd.yay();
    toast(`${FLOWERS[c][0]} 염료를 얻었어요`);
    draw();
    save();
  },
  plot() {
    const n = S.plots.length, e0 = ents.find((e) => e.layer === 'next');
    if (!pay(['plot', n])) return;
    if (e0 && spotOf('plot' + n).join() !== [e0.x, e0.z].join()) S.spots['plot' + n] = [e0.x, e0.z];
    S.plots.push(null);
    closeCard();
    drawPlots();
    const e = ents.find((e) => e.layer === 'plot' && e.i === S.plots.length - 1);
    poke(e, 8);
    W.burst(e.x, .5, e.z, { n: 14 });
    snd.yay();
    if (ui.sheet) decoSheet();
    draw();
    save();
  },
  land() {
    if (!pay(['land', S.land + 1])) return;
    S.land++;
    makeRoom();
    closeSheet();
    drawAll();
    drawMe();
    snd.yay();
    toast('숲이 넓어졌어요');
    W.burst(me.x, 1.5, me.z, { n: 30, up: 4, sp: 3 });
    draw();
    save();
  },
  bag: bagSheet,
  refunds: refundSheet,
  refund: refundSure,
  refund2: refund,
  find(k) {
    const l = S.items.filter((i) => i.t === k).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)),
      e = ents.find((e) => e.item === l[0]);
    if (e) approach(e);
  },
  share(k) {
    const e = guestE();
    if (e && S.folk[e.k].q?.k === k) return approach(e);
    toast('인물이 찾으면 나누어 줄 수 있어요', th.crop(k));
  },
  dress(k) {
    if (otherSex(k)) return;
    const s = P.ITEMS[k].slot;
    ui.part = LT.의상.includes(s) ? '의상' : '소품';
    ui.sub[ui.part] = s;
    A.look();
    if (wornNow()[s] !== k) A.fit(k);
  },
  hang(k) {
    ui.tryon = null;
    S.sky = k;
    setSky();
    snd.dye();
    bagSheet();
    save();
  },
  deco() {
    decoSheet();
  },
  tab(t) {
    if (ui.tryon) {
      ui.tryon = null;
      setSky();
    }
    ui.tab = t;
    snd.tap();
    decoSheet();
  },
  look() {
    ui.fit = {};
    W.forget('v|m');
    W.forget('v|z');
    lookSheet();
    me.to = null;
    me.chase = null;
    const f = () => me.a = ui.sub[ui.part] === 'back' && ui.part === '소품' ? 2.5 : 0, [x, z] = clearSpot();
    if (Math.hypot(x - me.x, z - me.z) > .1) goTo(x, z, .08, f);
    else f();
  },
  book: bookSheet,
  near: nearSheet,
  nearMore,
  nearIn,
  door,
  iam,
  sky(k) {
    snd.tap();
    if (S.skies.includes(k)) {
      ui.tryon = null;
      S.sky = k;
      setSky();
      save();
    } else {
      ui.tryon = k;
      setSky();
    }
    decoSheet();
  },
  buysky(k) {
    if (!pay(['sky', k])) return;
    S.skies.push(k);
    S.sky = k;
    ui.tryon = null;
    snd.yay();
    decoSheet();
    save();
  },
  lt(t) {
    snd.tap();
    ui.part = t;
    A.lsub(ui.sub[t]);
  },
  lsub(v) {
    snd.tap();
    ui.sub[ui.part] = v;
    me.a = v === 'back' ? 2.5 : 0;
    $('#sheet .body').scrollTop = 0;
    lookSheet();
  },
  set(v) {
    const [k, i] = v.split(':');
    S.look[k] = +i;
    snd.tap();
    drawMe();
    lookSheet();
    save();
  },
  sex(v) {
    if (S.look.sex === v) return;
    snd.pop();
    setSex(v);
    drawMe();
    me.wave = 1;
    lookSheet();
    save();
  },
  fit(k) {
    const s = P.ITEMS[k].slot, L = S.look.on, on = wornNow();
    snd.tap();
    if (on[s] === k) {
      delete ui.fit[s];
      if (L[s] === k) delete L[s];
    } else if (mine(k)) {
      delete ui.fit[s];
      L[s] = k;
      if (s === 'set') {
        delete ui.fit.top;
        delete ui.fit.bot;
      }
      if (s === 'top' || s === 'bot') {
        delete ui.fit.set;
        delete L.set;
      }
    } else {
      ui.fit[s] = k;
      if (s === 'set') {
        delete ui.fit.top;
        delete ui.fit.bot;
      }
      if (s === 'top' || s === 'bot') delete ui.fit.set;
    }
    drawMe();
    if (s !== 'back') me.wave = mine(k) ? .6 : 0;
    lookSheet();
    save();
  },
  // 입어 본 것 하나만 벗는다
  unfit(s) {
    delete ui.fit[s];
    drawMe();
    lookSheet();
  },
  buywear() {
    const f = Object.entries(ui.fit);
    if (!f.length || !pay(...f.map(([, k]) => ['wear', k]))) return;
    for (const [s, k] of f) {
      S.wear.push(k);
      S.look.on[s] = k;
      if (s === 'top' || s === 'bot') delete S.look.on.set;
    }
    ui.fit = {};
    snd.yay();
    drawMe();
    me.wave = 1.5;
    W.burst(me.x, 1, me.z, { n: 22, c: ['#fff', '#ffe27a', '#ffb3c9'], up: 3 });
    lookSheet();
    save();
  },
  wdye(v) {
    const [k, c] = v.split(':');
    if (c) {
      if (!(S.dyes[c] > 0)) return;
      S.dyes[c]--;
      S.look.dye[k] = c;
    } else { delete S.look.dye[k]; }
    snd.dye();
    drawMe();
    W.burst(me.x, .7, me.z + .2, { n: 18, c: [c ? hex(c) : '#fff', '#fff'], up: 2.4, sp: 1.4, size: .08 });
    lookSheet();
    save();
  },
  kit(k) {
    if (priceOf('kit', k) && !S.kits.includes(k)) {
      if (!pay(['kit', k])) return;
      S.kits.push(k);
      save();
    }
    closeSheet();
    ui.mode = 'brush';
    ui.brush = ui.lastBrush = k;
    brushBar();
    view();
  },
  erase() {
    ui.brush = ui.brush === 'erase' ? ui.lastBrush : 'erase';
    brushBar();
  },
  unbrush() {
    ui.mode = null;
    ui.brush = null;
    closeCard();
    view();
    drawGrass();
    draw();
    save();
  },
  emotes,
  emo: emote,
  // 함께하기(play.js)
  hub: play.hubCard,
  emo1(k) {
    closeCard();
    emote(k);
  },
  invite: (w) => play.invite(w),
  beg: play.beg,
  beg1: play.begFor,
  beg2: play.begSend,
  yes: () => play.answer(true),
  no: () => play.answer(false),
  dance: () => play.dance(),
  sit: () => play.sitOn(ui.sel),
  fire: play.fireCard,
  feed: play.feed,
  throw: play.throwHand,
  decks: play.deckCard,
  topic: play.newTopic,
  vote: play.vote,
  quiz: play.newQuiz,
  endplay: play.endPlay,
  band: play.band,
  tool2: play.nextTool,
  gift: play.giftCard,
  gift1: play.giftSure,
  gift2: play.giftSend,
  visit: travel,
  leave() {
    travel(null);
  },
};
// 두 번 눌려 두 번 사는 일을 막는다
const ONCE = /^(cast|plot|land|thank|peel|stick|buysky|buywear|wdye|kit|give|pick|drop|take|tint|water|mustwater|visit|leave|paper|door|iam|invite|beg2|yes|feed|throw|gift2|refund2)$/;
let onceT = 0;
app.addEventListener('click', (e) => {
  if (e.target === cardEl && /^(got|note|see)$/.test(ui.card) && performance.now() - cardAt > 350) return snd.close(), closeCard();
  const b = e.target.closest('[data-a]');
  if (!b || (e.detail > 1 && performance.now() - cardAt < 450 && b.closest('#card'))) return;
  const a = b.dataset.a;
  if (ONCE.test(a)) {
    const n = performance.now();
    if (n - onceT < 550) return;
    onceT = n;
  }
  const r = b.closest('.tabs,.subs,.seg,.sw,.opts'), c0 = sound.count(), s0 = ui.sheet, k0 = ui.card;
  sound.row(r ? [...r.children].indexOf(b) : -1);
  A[a]?.(b.dataset.v);
  if (sound.count() === c0) ui.sheet && ui.sheet !== s0 || ui.card && !k0 ? snd.open() : s0 && !ui.sheet || k0 && !ui.card ? snd.close() : snd.tap();
  sound.row(-1);
});
app.addEventListener('contextmenu', (e) => e.preventDefault());
