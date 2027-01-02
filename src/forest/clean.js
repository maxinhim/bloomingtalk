import { FULL, HOUR, MSG_MAX, PENS, PLOTS, PRAY_MAX, priceOf } from '../../shared/forest.js';
import * as P from './look.js';
import { BAITS, CRIT, CROPS, DECO, FLOWERS, FOLK, SHELLS, TOPS } from './models.js';
import { fresh, FRUIT, now } from './state.js';
import { PATHS, SKIES } from './world.js';

// 저장된 숲에서 아는 것만 골라 담는다. 이웃의 숲도 여기를 거친 것만 화면에 그린다

const has = Object.hasOwn;
const num = (v, min, max) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 0;
const int = (v, min, max) => Math.round(num(v, min, max));
const time = (v) => num(v, 0, 1e14);
const obj = (v) => v && typeof v === 'object' ? v : {};
const list = (v, ok) => Array.isArray(v) ? v.filter(ok) : [];
// 이름이 key에 맞고 값이 val을 통과한 것만 남긴다
const map = (v, key, val) => Object.fromEntries(Object.entries(obj(v)).filter(([k]) => key(k)).map(([k, x]) => [k, val(x)]).filter(([, x]) => x));
const color = (c) => has(FLOWERS, c) ? c : null;
const count = (n) => int(n, 0, 99999);
const isFruit = (k) => has(CROPS, k) || has(FRUIT, k);
export const isDeco = (t) => typeof t === 'string' && (has(DECO, t) || t.startsWith('big:') && has(CROPS, t.slice(4)));
// 물고기 크기를 모두 1~100cm로 맞추기 전에 100cm보다 크게 적힌 기록은, 그때 그 물고기의 가장 큰 크기를 100cm로 보고 줄인다
const OLD = { whale: 1500, shark: 450, dolphin: 350, sunfish: 330, tuna: 300, moray: 200, ray: 180, turtle: 120, octopus: 120, salmon: 110 };
const cmNow = (k, n) => n <= 100 ? n : Math.min(100, Math.round(n / (OLD[k] ?? 100) * 1000) / 10);
const isCell = (k) => /^-?\d{1,2},-?\d{1,2}$/.test(k);
const isPaint = (k) => /^((rock|wood|plot)\d{1,2}|sand|sea|cloud|board|(path|fence):-?\d{1,2},-?\d{1,2})$/.test(k) || k.startsWith('folk:') && has(FOLK, k.slice(5));

const isSpot = (k) => /^(church|hall|must|fire|tree[0-3]|plot[0-7]|(rock|wood)\d{1,2})$/.test(k);

const PARTS = {
  skin: P.SKIN,
  hair: P.HAIRS,
  hc: P.HAIRC,
  eye: P.EYES,
  ec: P.EYEC,
  brow: P.BROWS,
  mouth: P.MOUTHS,
  beard: P.BEARDS,
  blush: P.BLUSH,
  lip: P.LIPS,
  shade: P.SHADE,
  lash: P.LASH,
  dot: P.DOTS,
  top: TOPS,
};
export function cleanLook(v) {
  const l = P.norm({ ...obj(v), on: obj(v?.on), dye: obj(v?.dye) }), o = { sex: l.sex === 'm' ? 'm' : 'f' };
  for (const k in PARTS) o[k] = int(l[k], 0, PARTS[k].length - 1);
  o.on = map(l.on, (s) => has(P.SLOTS, s), (k) => has(P.ITEMS, k) && k);
  for (const s in o.on) if (P.ITEMS[o.on[s]].slot !== s) delete o.on[s];
  o.dye = map(l.dye, (k) => has(P.ITEMS, k), color);
  return P.norm(o);
}

function cleanPlots(v) {
  const L = list(v, () => true).slice(0, PLOTS).map((p) =>
    has(CROPS, p?.k)
      ? {
        k: p.k,
        s: int(p.s, 0, FULL),
        ...(p.until > 0 && p.s < FULL && { until: Math.min(time(p.until), now() + CROPS[p.k].rest * HOUR) }),
        ...(p.f > 0 && !(p.until > 0) && p.s < FULL && { f: int(p.f, 1, 99) }),
        ...(Number.isInteger(p.g) && { g: p.g }),
      }
      : null
  );
  while (L.length < 2) L.push(null);
  // 네 칸이 모두 있을 때만 하나로 합쳐진 것으로 본다. g는 그 가운데 첫 칸의 번호다
  L.forEach((p) => {
    if (p?.g !== undefined && !(L[p.g]?.g === p.g && L.filter((q) => q?.g === p.g && q.k === p.k && q.s === FULL).length === 4)) delete p.g;
  });
  return L;
}

const letter = (m, max) => typeof m?.t === 'string' && m.t.trim() ? { t: [...m.t].slice(0, max).join(''), f: int(m.f, 0, PENS - 1) } : null;

export function clean(v) {
  const q = obj(v), o = fresh(), g = obj(q.guest), b = obj(q.book), board = obj(q.board);
  return {
    ...o,
    guide: int(q.guide, 0, 3),
    step: int(q.step, 0, 7),
    plots: cleanPlots(q.plots),
    trees: o.trees.map((n, i) => q.trees ? int(q.trees[i], 0, 3) : n),
    picked: list(q.picked, () => true).slice(0, 4).map(time),
    tree: int(q.tree, 0, 100),
    treeUntil: time(q.treeUntil),
    land: int(q.land, 0, 3),
    box: map(q.box, isFruit, count),
    dyes: map(q.dyes, (k) => has(FLOWERS, k), count),
    baits: map(q.baits, (k) => has(BAITS, k), count),
    stock: map(q.stock, isDeco, count),
    items: list(q.items, (i) => i?.t === 'flower' ? color(i.c) : isDeco(i?.t)).slice(0, 600).map((i, id) => ({
      id,
      t: i.t,
      x: num(i.x, -12, 12),
      z: num(i.z, -12, 12),
      r: int(i.r, 0, 3),
      ...(i.t === 'flower' ? { c: i.c } : color(i.d) && { d: i.d }),
    })),
    paths: map(q.paths, isCell, (t) => has(PATHS, t) && t),
    fences: map(q.fences, isCell, () => 1),
    kits: list(q.kits, (k) => priceOf('kit', k)),
    sky: has(SKIES, q.sky) ? q.sky : 'spring',
    skies: ['spring', ...new Set(list(q.skies, (k) => k !== 'spring' && has(SKIES, k)))],
    hue: map(q.hue, (k) => /^e?(roof|wall)$/.test(k), color),
    tdye: map(q.tdye, (k) => /^[0-3m]$/.test(k), color),
    paint: map(q.paint, isPaint, color),
    spots: map(q.spots, isSpot, (v) => Array.isArray(v) && [num(v[0], -12, 12), num(v[1], -12, 12)]),
    look: cleanLook(q.look),
    alt: map(q.alt, (k) => /^[fm]$/.test(k), (l) => obj(l)),
    wear: [...new Set(list(q.wear, (k) => has(P.ITEMS, k)))],
    guest: { k: has(FOLK, g.k) ? g.k : null, ...(g.until > 0 && { until: time(g.until) }), ...(g.done > 0 && { done: time(g.done) }) },
    folk: map(
      q.folk,
      (k) => has(FOLK, k),
      (f) => ({
        h: int(f?.h, 0, 5),
        q: isFruit(f?.q?.k) ? { k: f.q.k, n: int(f.q.n, 1, 9) } : null,
        ...(f?.met && { met: 1 }),
        ...(f?.full && { full: 1 }),
        ...(f?.at > 0 && { at: time(f.at) }),
      }),
    ),
    live: [...new Set(list(q.live, (k) => has(CRIT, k)))].slice(0, 5),
    critAt: time(q.critAt),
    seaAt: time(q.seaAt),
    shells: o.shells.map((_, i) => time(q.shells?.[i])),
    balAt: time(q.balAt),
    book: {
      crop: map(b.crop, isFruit, count),
      flower: map(b.flower, (k) => has(FLOWERS, k), count),
      bug: map(b.bug, (k) => has(CRIT, k), count),
      size: Object.fromEntries(Object.entries(map(b.size, (k) => has(CRIT, k) && CRIT[k].sea, (n) => num(n, 0, 9999))).map(([k, n]) => [k, cmNow(k, n)])),
      shell: map(b.shell, (k) => has(SHELLS, k), count),
    },
    fresh: list(q.fresh, (k) => typeof k === 'string').slice(0, 200),
    rains: count(q.rains),
    wrote: count(q.wrote),
    help: num(q.help, 0, Number.MAX_SAFE_INTEGER),
    gift: num(q.gift, 0, Number.MAX_SAFE_INTEGER),
    gave: { day: String(q.gave?.day ?? ''), from: list(q.gave?.from, (x) => typeof x === 'string') },
    board: { me: letter(board.me, MSG_MAX), pray: letter(board.pray, PRAY_MAX) },
  };
}
