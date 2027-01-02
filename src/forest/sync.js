import { lasts, priceOf, STICKERS } from '../../shared/forest.js';
import { RULES } from '../../shared/talent.js';
import { clean, cleanLook, isDeco } from './clean.js';
import { host } from './host.js';
import { BAITS } from './models.js';
import { fresh, growAll, receive, S, setClock, setS } from './state.js';

// ── 서버에서 불러오고 저장하는 일 ──

// 서버가 맡은 것: 달란트, 달란트를 내고 산 것의 수(paid), 내 게시판의 포스트잇, 오늘 글을 쓰면 받을 달란트, 지금까지 단비가 된 글의 수
export const net = { talent: 0, notes: [], reward: {}, rain: { total: 0, today: 0 }, is_open: false, helps: [], sale: null, gifts: [], fire: null, paid: {} };
// 함께 있는 사람이 있으면 가꾼 것을 바로 저장한다. 보는 사람은 저장된 숲을 받아 간다(live.js)
export const quick = { on: false };

const plain = (t) => String(t).replace(/[<>&"'`]/g, '');
const noteOf = (n) => ({
  id: n.id,
  by: n.by === host.me.id ? 'me' : n.by,
  name: plain(n.name),
  look: cleanLook(n.look),
  t: n.body,
  p: n.paper,
  f: n.pen,
  s: STICKERS.includes(n.sticker) ? n.sticker : '',
  h: n.thanked,
  x: !n.is_read,
});

const tab = Date.now().toString(36) + Math.random().toString(36).slice(2);
let loaded = false;
export let rev = 0;
let n = 0; // 이 창에서 몇 번째 저장인지
let heard = 0; // 답을 받은 것 가운데 가장 나중 것
let bills = []; // 아직 치르지 않은 것 [번호, 종류, 이름]. 종류가 gain이면 받을 것, refund면 환불할 것이다
let bill = 0;
let dirty = false;
let since = 0; // 저장하지 않은 것이 생긴 때
let timer;
let failing = false;
let sending; // 보내고 있는 저장
let hold = false; // 선물을 주는 동안
let tell = () => {}; // 달란트가 바뀌었거나 저장에 문제가 있을 때 화면에 알린다
export const onNews = (fn) => {
  tell = fn;
};
const cost = (kind, key) => kind === 'gain' ? -RULES[key].amount : kind === 'refund' ? -priceOf(...key.split(':')) : priceOf(kind, key);
// 산 것의 수에 아직 치르지 않은 것을 더한다
const tally = (paid, list) => {
  for (const [, kind, key] of list) {
    if (kind === 'refund') paid[key]--;
    else if (kind !== 'gain' && lasts(kind, key)) paid[`${kind}:${key}`] = (paid[`${kind}:${key}`] || 0) + 1;
  }
  return paid;
};
const owed = () => bills.reduce((sum, [, kind, key]) => sum + cost(kind, key), 0);

// 숲을 불러온다. 보던 숲을 서버에 있는 것으로 바꾸었으면 true다. 그대로 두고 소식만 받으려면 force를 주지 않는다
export async function load(force) {
  const r = await host.api.getForest();
  setClock(r.now);
  const other = force || !loaded || r.rev !== rev;
  if (other) {
    loaded = true;
    rev = r.rev;
    bills = [];
    dirty = false;
    // 오늘 쓴 글은 단비로 받을 수 있게 남겨 둔다
    setS(r.state ? clean(r.state) : { ...fresh(), wrote: r.rain.total - r.rain.today });
  }
  Object.assign(net, { talent: r.talent - owed(), notes: r.notes.map(noteOf), reward: r.reward, rain: r.rain, is_open: r.is_open, sale: r.sale, fire: r.fire, paid: tally(r.paid, bills) });
  net.gifts.push(...await takeGifts(r.gifts));
  // 이웃이 준 비료를 받는다
  net.helps = r.helps.filter((h) => h.id > S.help).map((h) => ({ ...h, name: plain(h.name) }));
  if (net.helps.length) {
    receive(S, net.helps);
    S.help = net.helps.at(-1).id;
    save();
  }
  return other;
}

export async function visit(id) {
  const r = await host.api.visitForest(id), o = clean(r.state);
  receive(o, r.helps);
  growAll(o);
  return [o, { id: r.id, rev: r.rev, name: plain(r.name), look: o.look, msg: o.board.me, pray: o.board.pray, notes: r.notes.map(noteOf), waters: r.waters, total: r.total, watered: r.watered, fire: r.fire }];
}

const hereOf = (p) => ({ id: p.id, online: p.online, host: p.host, hostName: plain(p.host_name ?? '') });
// 지금 숲에 있는 이웃만 받는다
export const online = async () => (await host.api.forestOnline()).map(hereOf);
export async function neighbors() {
  return (await host.api.forestPeople()).map((p) => ({
    ...hereOf(p), name: plain(p.name), look: cleanLook(p.look), sky: p.sky, msg: p.msg,
    aff: plain(p.aff ?? ''), com: p.com, comName: plain(p.com_name ?? ''), farm: p.farm, farmName: plain(p.farm_name ?? ''),
  }));
}

// 산 것을 적어 두었다가 저장할 때 한꺼번에 치른다
export function charge(kind, key) {
  bills.push([++bill, kind, String(key)]);
  tally(net.paid, bills.slice(-1));
  net.talent -= cost(kind, key);
}
// 숲에서 받는 달란트(crop, balloon)도 함께 적어 둔다. 받은 수를 돌려준다
export function gain(rule) {
  charge('gain', rule);
  return RULES[rule].amount;
}
// 이웃에게 비료를 주고 달란트를 받는다
export async function waterFor(id, plot, crop) {
  const r = await host.api.waterForest({ id, plot, crop });
  net.talent = r.talent - owed();
  return RULES.water.amount;
}

// 선물 가운데 미끼는 'bait:이름'으로 적혀 있다. 미끼가 아니면 undefined다
export const baitIn = (item) => item.startsWith('bait:') && Object.hasOwn(BAITS, item.slice(5)) ? item.slice(5) : undefined;
// 이웃이 선물한 소품과 미끼를 넣고, 새로 받은 것을 돌려준다
export async function takeGifts(list) {
  list = (list ?? await host.api.forestGifts(S.gift)).filter((g) => g.id > S.gift);
  if (!list.length) return [];
  const got = list.filter((g) => isDeco(g.item) || baitIn(g.item));
  for (const { item } of got) {
    const [o, k] = baitIn(item) ? [S.baits, baitIn(item)] : [S.stock, item];
    o[k] = (o[k] || 0) + 1;
  }
  S.gift = list.at(-1).id;
  save();
  return got.map((g) => ({ ...g, name: plain(g.name) }));
}
// 소지품의 소품 하나를 이웃에게 준다. 서버는 저장된 숲에서 빼므로, 먼저 저장하고 답이 올 때까지 다른 저장을 미룬다
export async function giveItem(id, item) {
  await sending;
  await push();
  hold = true;
  try {
    const r = await host.api.giveForestItem({ id, item });
    rev = r.rev;
    net.paid = tally(r.paid, bills);
    S.stock[item]--;
  } finally {
    hold = false;
  }
  save();
}
// 이웃에게 미끼를 사 준다
export async function buyBait(id, bait) {
  const r = await host.api.buyForestBait({ id, bait });
  net.talent = r.talent - owed();
}
// 낚은 물고기의 크기를 서버에서 받는다. { cm, place: 이번 주 등수, best: 이번 주 내 최고 크기 }
export const catchFish = (fish, zone) => host.api.catchFish({ fish, zone });
// 금주의 낚시 왕 순위
export async function kingOf() {
  const r = await host.api.fishKing(), nice = (x) => ({ ...x, name: plain(x.name) });
  return { top: r.top.map((x) => ({ ...nice(x), look: cleanLook(x.look) })), last: r.last.map(nice) };
}
// 모닥불에 달란트를 보태고, 모닥불이 어떻게 되었는지 돌려준다
export async function feedFire(id) {
  const r = await host.api.feedForestFire(id);
  net.talent = r.talent - owed();
  return r.fire;
}

// 손을 멈추면 5초 뒤에, 계속 가꾸는 동안에도 30초마다 저장한다. 함께 있는 사람이 있으면 0.4초와 1.5초다. 화면을 떠날 때는 바로 저장한다(touch.js)
export function save() {
  if (host.view) return; // 상점의 미리보기는 아무것도 바꾸지 않는다
  if (!dirty) since = Date.now();
  dirty = true;
  clearTimeout(timer);
  const [rest, most] = quick.on ? [400, 1500] : [5000, 30000];
  timer = setTimeout(push, Math.max(0, Math.min(rest, since + most - Date.now())));
}

export async function push() {
  clearTimeout(timer);
  if (!dirty) return;
  if (hold) return void (timer = setTimeout(push, 200));
  dirty = false;
  await (sending = store());
}
async function store() {
  const no = ++n, last = bill;
  try {
    const r = await host.api.saveForest({ tab, n: no, rev, help: S.help, state: S, bills });
    if (no < heard) return;
    heard = no;
    rev = r.rev;
    bills = bills.filter(([i]) => i > last);
    net.talent = r.talent - owed();
    tell(failing ? 'back' : '');
    failing = false;
  } catch (e) {
    // 다른 기기에서 먼저 저장했거나 달란트가 모자라면 서버에 있는 숲으로 되돌린다
    if (e.code && !/^(server|db_limit|no_db|signed_out)$/.test(e.code)) return tell(e.code);
    dirty = true;
    timer = setTimeout(push, 10000);
    if (!failing) tell('offline');
    failing = true;
  }
}
