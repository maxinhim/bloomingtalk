import { fedUp, fieldNews, FIRE, lasts, MSG_MAX, NOTE_MAX, PAPERS, PENS, PLOTS, PRAY_MAX, priceOf, SHOWN, STICKERS } from '../shared/forest.js';
import { RULES } from '../shared/talent.js';
import { nextBonus } from '../shared/streak.js';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { AFF, AFF_NAME } from './posts.js';
import { notify } from './push.js';
import { lock, react, refund, spend, streakOf, TODAY } from './wallet.js';

// 말씀의숲. 숲을 어떻게 가꾸는지는 화면이 정해 통째로 보내고, 서버는 달란트와 다른 사람이 남긴 것(포스트잇, 물)을 맡는다

const STATE_MAX = 60000; // 숲 하나의 크기(글자 수). 가득 꾸며도 2만 자쯤이다
const HERE = "now() - interval '45 seconds'"; // 이 뒤로 숲에 있다고 적은 사람은 지금 숲에 있다
const RAINS = ['morning', 'thanks']; // 이 글을 쓰면 단비가 내린다
const NEIGHBOR = "from forests f join users w on w.id = f.user_id and w.status = 'approved'";

// 모든 교인에게 열기 전에는 대표 관리자만 들어온다
export async function enter(u) {
  const { is_open } = await db.one('select is_open from forest_settings');
  need(is_open || u.is_owner, 'forest_closed', 403);
  return is_open;
}
const within = (v, max) => Number.isInteger(v) && v >= 0 && v < max;
const id = (v) => {
  need(Number.isSafeInteger(v) && v > 0);
  return v;
};

// 게시판의 포스트잇을 새것부터. look은 쓴 사람이 자기 숲에서 꾸민 모습이다
const notesOf = (owner) =>
  db.rows(
    `select n.id, n.author_id as by, a.name, f.state->'look' as look, n.body, n.paper, n.pen, n.sticker, n.thanked, n.is_read
  from forest_notes n join users a on a.id = n.author_id left join forests f on f.user_id = n.author_id
  where n.owner_id = $1 order by n.id desc limit 40`,
    [owner],
  );
// 이웃이 준 비료 가운데 숲 주인이 아직 받지 않은 것
const helpsOf = (owner) =>
  db.rows(
    `select h.id, h.plot, h.crop, a.name, (extract(epoch from h.created_at) * 1000)::bigint as at
  from forest_helps h join users a on a.id = h.user_id
  where h.owner_id = $1 and h.id > coalesce((select help from forests where user_id = $1), 0) order by h.id limit 60`,
    [owner],
  );

const GIFTS = `select g.id, g.item, a.name from forest_gifts g join users a on a.id = g.user_id
  where g.owner_id = $1 and g.id > $2 order by g.id limit 50`;
// 이웃이 선물한 소품 가운데 아직 받지 않은 것. after는 마지막으로 받은 번호다
export const forestGifts = ({ after }, u) => {
  need(Number.isSafeInteger(after) && after >= 0);
  return db.rows(GIFTS, [u.id, after]);
};
// 모닥불에 모인 달란트와, 타고 있으면 꺼지는 때
const FIRE_NOW = "paid, case when until > now() then (extract(epoch from until) * 1000)::bigint else 0 end as until";
const fireOf = async (owner) => await db.one(`select ${FIRE_NOW} from forest_fires where owner_id = $1`, [owner]) ?? { paid: 0, until: 0 };

// 내 숲을 열 때 필요한 것 모두
export async function forest(_a, u) {
  const is_open = await enter(u);
  const [mine, { talent }, notes, helps, wrote, rain, streaks, sale, gifts, fire] = await Promise.all([
    db.one('select state, rev, paid from forests where user_id = $1', [u.id]),
    db.one('select talent from users where id = $1', [u.id]),
    notesOf(u.id),
    helpsOf(u.id),
    db.rows(`select rule, sum(sign(amount))::int as n from ledger where user_id = $1 and rule = any($2) and day = ${TODAY} group by rule`, [u.id, RAINS]),
    // 날마다 그 종류의 첫 글이 단비가 된다. 글을 지웠다가 다시 써도 한 번으로 센다
    db.one(
      `select count(*)::int as total, (count(*) filter (where day = ${TODAY}))::int as today
      from (select distinct rule, day from ledger where user_id = $1 and rule = any($2) and amount > 0) x`,
      [u.id, RAINS],
    ),
    Promise.all(RAINS.map((rule) => streakOf(db, u.id, rule))),
    // 값이 내렸다고 알리는 동안에만 있다. back은 전에 산 것의 차액으로 돌려받은 달란트
    db.one(
      `select coalesce((select sum(amount) from ledger where user_id = $1 and note = '말씀의숲 차액 환불'), 0)::int as back from forest_settings where sale_until > now()`,
      [u.id],
    ),
    db.rows(GIFTS.replace('$2', `coalesce((select (state->>'gift')::bigint from forests where user_id = $1), 0)`), [u.id]),
    fireOf(u.id),
  ]);
  // 오늘 쓰면 받을 달란트. 이미 받았으면 0이다
  const reward = Object.fromEntries(RAINS.map((rule, i) => [rule, wrote.find((w) => w.rule === rule)?.n > 0 ? 0 : RULES[rule].amount + nextBonus(streaks[i])]));
  return { now: Date.now(), state: mine?.state ?? null, rev: mine?.rev ?? 0, talent, notes, helps, rain, reward, is_open, sale: sale ?? null, gifts, fire, paid: mine?.paid ?? {} };
}

// 숲에서 받는 달란트. 화면이 적어 보낸 것이라 나올 수 있는 만큼만 준다.
// 풍선은 20시간마다 오고, 부탁은 한 사람에 하나씩이며 들어주면 12시간 뒤에 다음 사람이 온다
const GAINS = {
  balloon: "select count(*) = 0 as ok from ledger where user_id = $1 and rule = 'balloon' and created_at > now() - interval '19 hours'",
  crop: `select count(*) < 7 as ok from ledger where user_id = $1 and rule = 'crop' and day = ${TODAY}`, // 성경 인물은 일곱이다
};
async function gain(q, user, rule) {
  const { ok } = await q.one(GAINS[rule], [user]);
  return ok ? react(q, user, rule) : 0;
}

// 달란트를 내고 산 것의 수(paid)를 세어 두고, 그만큼만 지금 값으로 환불한다. 선물로 받은 것은 세지 않는다
const count = (paid, key, n) => {
  const had = Object.hasOwn(paid, key) ? paid[key] : 0;
  need(had + n >= 0, 'forest_no_refund');
  if (had + n) paid[key] = had + n;
  else delete paid[key];
};
function settle(paid, bills) {
  let sum = 0, back = 0;
  for (const [, kind, name] of bills) {
    const key = String(name), price = kind === 'refund' ? priceOf(...key.split(':')) : priceOf(kind, key);
    need(price > 0);
    if (kind === 'refund') back += price;
    else sum += price;
    if (kind === 'refund') count(paid, key, -1);
    else if (lasts(kind, key)) count(paid, `${kind}:${key}`, 1);
  }
  return { sum, back };
}

// 숲의 모습을 저장하고, 그사이 산 것의 값을 한꺼번에 치른다.
// 한 창(tab)에서 보낸 것은 n이 큰 것이 나중 것이다. 다른 창에서 먼저 저장했으면 rev가 달라 저장하지 않는다.
// bills는 [번호, 종류, 이름]이고, 종류가 gain이면 받을 것, refund면 환불할 것('종류:이름')이다. 답을 받지 못해 다시 보낸 것은 번호를 보고 두 번 치르지 않는다
export const saveForest = ({ tab, n, rev, help, state, bills }, u) => tx(async (q) => {
  need(typeof tab === 'string' && Number.isSafeInteger(n) && Number.isSafeInteger(rev) && Number.isSafeInteger(help) && Array.isArray(bills) && bills.length <= 500);
  need(state && typeof state === 'object' && !Array.isArray(state) && Array.isArray(state.plots) && JSON.stringify(state).length <= STATE_MAX, 'forest_full');
  for (const [k, max] of [['me', MSG_MAX], ['pray', PRAY_MAX]]) {
    const m = state.board?.[k];
    need(!m || (typeof m.t === 'string' && [...m.t].length <= max));
  }
  const { is_open } = await q.one('select is_open from forest_settings');
  need(is_open || u.is_owner, 'forest_closed', 403);

  let { talent } = await lock(q, u.id);
  const old = await q.one('select rev, tab, n, bill, paid from forests where user_id = $1', [u.id]);
  const same = old?.tab === tab;
  need(same || (old?.rev ?? 0) === rev, 'forest_moved', 409);
  const due = bills.filter(([no]) => Number.isSafeInteger(no) && (!same || no > old.bill));
  const gains = due.filter(([, kind]) => kind === 'gain').map(([, , rule]) => rule);
  need(gains.every((rule) => Object.hasOwn(GAINS, rule)));
  for (const rule of gains) talent += await gain(q, u.id, rule);
  const paid = old?.paid ?? {}, { sum, back } = settle(paid, due.filter(([, kind]) => kind !== 'gain'));
  if (back) await refund(q, u.id, back, '말씀의숲 환불', 'forest'), talent += back;
  if (sum) talent = await spend(q, u.id, sum, '말씀의숲', 'forest');
  const bill = Math.max(same ? old.bill : 0, ...due.map(([no]) => no));
  if (same && n <= old.n) {
    await q.run('update forests set bill = $2, paid = $3 where user_id = $1', [u.id, bill, paid]);
    return { rev: old.rev, talent };
  }
  const saved = await q.one(
    `insert into forests (user_id, state, tab, n, bill, help, paid) values ($1, $2, $3, $4, $5, $6, $7)
    on conflict (user_id) do update set state = excluded.state, tab = excluded.tab, n = excluded.n, bill = excluded.bill, paid = excluded.paid, help = greatest(forests.help, excluded.help),
      rev = forests.rev + 1, updated_at = now()
    returning rev`,
    [u.id, JSON.stringify(state), tab, n, bill, help, paid],
  );
  return { rev: saved.rev, talent };
});

// 놀러 왔다고 숲 주인에게 알린다. 여러 번 드나들어도 한 사람이 하루에 한 번만 알린다
async function knock(owner, u) {
  const first = await db.run(
    `insert into notifications (user_id, actor_id, kind) select $1, $2, 'forest_visit' where not exists (
      select 1 from notifications where user_id = $1 and actor_id = $2 and kind = 'forest_visit' and (created_at at time zone 'Asia/Seoul')::date = ${TODAY})`,
    [owner, u.id],
  );
  if (first) notify([owner], { title: '말씀의숲', body: `${u.name}님이 내 숲에 놀러 왔어요`, tag: 'forest' });
}

// 오늘 이 숲에 비료를 준 횟수(waters)와 모든 숲에 준 횟수(total)
const fedOf = (q, owner, user) =>
  q.one(`select count(*) filter (where owner_id = $1) as waters, count(*) as total from forest_helps where user_id = $2 and day = ${TODAY}`, [owner, user]);

// 다른 교인의 숲. 염료나 도감처럼 남에게 보이지 않는 것은 보내지 않는다
export async function visitForest(a, u) {
  const is_open = await enter(u);
  const [row, notes, helps, fed, fire] = await Promise.all([
    db.one(`select w.id, w.name, f.state, f.rev ${NEIGHBOR} where f.user_id = $1`, [a.id]),
    notesOf(a.id),
    helpsOf(a.id),
    fedOf(db, a.id, u.id),
    fireOf(a.id),
  ]);
  need(row, 'gone', 404);
  if (is_open && row.id !== u.id) await knock(row.id, u).catch((e) => console.error('forest visit', e.message));
  return { id: row.id, name: row.name, rev: row.rev, state: Object.fromEntries(SHOWN.map((k) => [k, row.state[k]])), notes, helps, ...fed, watered: fedUp(fed.waters, fed.total), fire };
}

// 지금 이 숲에 있다고 적고, 함께 있는 사람의 수(others)와 어느 숲에든 있는 다른 사람의 수(near)를 돌려준다. room이 없으면 숲을 떠난 것이다
export async function forestHere({ room }, u) {
  if (!room) return void await db.run('delete from forest_here where user_id = $1', [u.id]);
  await enter(u);
  await db.run('insert into forest_here (user_id, owner_id) values ($1, $2) on conflict (user_id) do update set owner_id = excluded.owner_id, at = now()', [u.id, room]);
  return db.one(`select count(*) filter (where owner_id = $1) as others, count(*) as near from forest_here where user_id <> $2 and at > ${HERE}`, [room, u.id]);
}
// 실시간으로 이어진 사람들([사람, 숲 주인])이 숲에 있다고 한꺼번에 적고, 지금 숲에 있는 모든 사람의 수를 돌려준다
export async function stay(list) {
  await db.run(
    `insert into forest_here (user_id, owner_id) select distinct on (u.id) u.id, w.id from unnest($1::uuid[], $2::uuid[]) x(u, w) join users u on u.id = x.u join users w on w.id = x.w
    on conflict (user_id) do update set owner_id = excluded.owner_id, at = now()`,
    [list.map(([u]) => u), list.map(([, w]) => w)],
  );
  return (await db.one(`select count(*) as n from forest_here where at > ${HERE}`)).n;
}

// 숲이 있는 교인들. online은 지금 자기 숲에 있으면 home, 다른 숲에 놀러 가 있으면 out이고, 그때 host는 그 숲의 주인이다. 자기 숲에 있는 사람, 놀러 가 있는 사람, 같은 목장, 같은 공동체, 요즘 가꾼 사람 순서다
export async function forestPeople(_a, u) {
  await enter(u);
  return db.rows(
    `select u.id, u.name, ${AFF_NAME}, s.state->'look' as look, s.state->>'sky' as sky, s.state->'board'->'me'->>'t' as msg,
      c.id as com, c.name || case when c.is_dept then '' else ' 공동체' end as com_name, case when not (f.is_pastor or f.is_dept) then f.id end as farm, f.name as farm_name,
      case when h.owner_id = u.id then 'home' when h.owner_id is not null then 'out' end as online,
      case when h.owner_id <> u.id then h.owner_id end as host, case when h.owner_id <> u.id then w.name end as host_name
    from forests s join users u on u.id = s.user_id and u.status = 'approved' ${AFF} left join forest_here h on h.user_id = u.id and h.at > ${HERE} left join users w on w.id = h.owner_id
    where u.id <> $1 order by h.owner_id is null, h.owner_id <> u.id, coalesce(u.farm_id = $2, false) desc, coalesce(c.id = $3, false) desc, s.updated_at desc limit 1000`,
    [u.id, u.farm_id, u.community_id],
  );
}

// 지금 숲에 있는 이웃만. 이웃 목록을 열어 둔 동안 온라인 표시를 새로 하려고 자주 묻는 것이라 가볍게 보낸다
export async function forestOnline(_a, u) {
  await enter(u);
  return db.rows(
    `select h.user_id as id, case when h.owner_id = h.user_id then 'home' else 'out' end as online,
      case when h.owner_id <> h.user_id then h.owner_id end as host, case when h.owner_id <> h.user_id then w.name end as host_name
    from forest_here h join forests s on s.user_id = h.user_id join users u on u.id = h.user_id and u.status = 'approved' left join users w on w.id = h.owner_id
    where h.at > ${HERE} and h.user_id <> $1`,
    [u.id],
  );
}

// 비료를 주면 달란트를 받는다. 이웃마다 하루에 WATERS번, 모두 더해 WATERS_ALL번까지다
export async function waterForest({ id: owner, plot, crop }, u) {
  await enter(u);
  need(within(plot, PLOTS) && priceOf('seed', String(crop)) && owner !== u.id);
  need(await db.one(`select 1 ${NEIGHBOR} where f.user_id = $1`, [owner]), 'gone', 404);
  return tx(async (q) => {
    const { talent } = await lock(q, u.id);
    const { waters, total } = await fedOf(q, owner, u.id), full = fedUp(waters, total);
    need(!full, full);
    await q.run('insert into forest_helps (owner_id, user_id, plot, crop) values ($1, $2, $3, $4)', [owner, u.id, plot, crop]);
    return { talent: talent + await react(q, u.id, 'water') };
  });
}

// 모닥불에 달란트를 보탠다. 누가 보태든 다 모이면 불이 붙는다
export async function feedForestFire({ id: owner }, u) {
  await enter(u);
  need(await db.one(`select 1 ${NEIGHBOR} where f.user_id = $1`, [owner]), 'gone', 404);
  return tx(async (q) => {
    await q.run('insert into forest_fires (owner_id) values ($1) on conflict do nothing', [owner]);
    const { until } = await q.one(`select ${FIRE_NOW} from forest_fires where owner_id = $1 for update`, [owner]);
    need(!until, 'forest_lit');
    const talent = await spend(q, u.id, FIRE.step, '말씀의숲 모닥불', 'forest');
    const fire = await q.one(
      `update forest_fires set paid = case when paid + $2::int >= $3::int then 0 else paid + $2::int end,
        until = case when paid + $2::int >= $3::int then now() + $4::int * interval '1 millisecond' end where owner_id = $1 returning ${FIRE_NOW}`,
      [owner, FIRE.step, FIRE.goal, FIRE.time],
    );
    return { fire, talent };
  });
}

// 소지품에 넣어 둔 소품 하나를 이웃에게 준다. 보낸 사람의 저장된 숲에서 빼고, 받는 사람은 숲을 열 때 받는다.
// 산 것이 남은 것보다 많으면 산 것을 준 것이라 환불할 수 없게 된다
export async function giveForestItem({ id: to, item }, u) {
  await enter(u);
  need(typeof item === 'string' && item.length <= 30 && to !== u.id);
  need(await db.one(`select 1 ${NEIGHBOR} where f.user_id = $1`, [to]), 'gone', 404);
  const left = await tx(async (q) => {
    const mine = await q.one("select paid, state->'items' as items, state->'stock'->$2::text as n from forests where user_id = $1 for update", [u.id, item]);
    need(mine?.n > 0, 'forest_no_item');
    const key = `deco:${item}`, { paid } = mine, over = (paid[key] ?? 0) - (mine.n - 1 + (mine.items ?? []).filter((i) => i.t === item).length);
    if (over > 0) count(paid, key, -over);
    const next = await q.one(
      `update forests set state = jsonb_set(state, array['stock', $2::text], to_jsonb($3::int)), paid = $4, rev = rev + 1, tab = 'gift', updated_at = now() where user_id = $1 returning rev`,
      [u.id, item, mine.n - 1, paid],
    );
    await q.run('insert into forest_gifts (owner_id, user_id, item) values ($1, $2, $3)', [to, u.id, item]);
    await q.run("insert into notifications (user_id, actor_id, kind) values ($1, $2, 'forest_gift')", [to, u.id]);
    return { rev: next.rev, paid };
  });
  notify([to], { title: '말씀의숲', body: `${u.name}님이 소품을 선물했어요`, tag: 'forest' });
  return left;
}

// 이웃이 부탁한 미끼를 내 달란트로 사 준다. 받는 사람은 소품 선물과 같은 길(forest_gifts)로 받는다
export async function buyForestBait({ id: to, bait }, u) {
  await enter(u);
  const price = priceOf('bait', String(bait));
  need(price > 0 && to !== u.id);
  need(await db.one(`select 1 ${NEIGHBOR} where f.user_id = $1`, [to]), 'gone', 404);
  return tx(async (q) => {
    const talent = await spend(q, u.id, price, '말씀의숲 미끼 선물', 'forest');
    await q.run('insert into forest_gifts (owner_id, user_id, item) values ($1, $2, $3)', [to, u.id, `bait:${bait}`]);
    return { talent };
  });
}

export async function addForestNote(a, u) {
  await enter(u);
  const body = typeof a.body === 'string' ? a.body.trim() : '';
  need(body && [...body].length <= NOTE_MAX && within(a.paper, PAPERS) && within(a.pen, PENS) && (!a.sticker || STICKERS.includes(a.sticker)) && a.id !== u.id);
  need(await db.one(`select 1 ${NEIGHBOR} where f.user_id = $1`, [a.id]), 'gone', 404);
  const note = await tx(async (q) => {
    const made = await q.one('insert into forest_notes (owner_id, author_id, body, paper, pen, sticker) values ($1, $2, $3, $4, $5, $6) returning id', [
      a.id,
      u.id,
      body,
      a.paper,
      a.pen,
      a.sticker || null,
    ]);
    await q.run("insert into notifications (user_id, actor_id, kind) values ($1, $2, 'forest_note')", [a.id, u.id]);
    return made;
  });
  notify([a.id], { title: `${u.name}님의 방명록`, body, tag: 'forest' });
  return note;
}

// 내 게시판을 보았다고 적는다. last보다 나중에 붙은 것은 아직 보지 않은 것이다
export const readForestNotes = async ({ last }, u) => {
  await db.run('update forest_notes set is_read = true where owner_id = $1 and not is_read and id <= $2', [u.id, id(last)]);
};

export const thankForestNote = (a, u) => tx(async (q) => {
  const note = await q.one('update forest_notes set thanked = true where id = $1 and owner_id = $2 and not thanked returning author_id', [id(a.id), u.id]);
  if (note) await q.run("insert into notifications (user_id, actor_id, kind) values ($1, $2, 'forest_thanks')", [note.author_id, u.id]);
});

// 게시판 주인과 쓴 사람이 뗄 수 있고, 대표 관리자도 문제가 있는 글을 뗄 수 있다
export const deleteForestNote = async (a, u) => {
  await db.run('delete from forest_notes where id = $1 and ($2 in (owner_id, author_id) or $3)', [id(a.id), u.id, u.is_owner]);
};

// 내 페이지의 말씀의숲 카드에 적을 소식. 아직 들어갈 수 없으면 null이라 카드가 보이지 않는다
export async function forestDoor(_a, u) {
  const { is_open, plots, notes } = await db.one(
    `select is_open, (select state->'plots' from forests where user_id = $1) as plots,
    (select count(*) from forest_notes where owner_id = $1 and not is_read) as notes from forest_settings`,
    [u.id],
  );
  if (!is_open && !u.is_owner) return null;
  return plots ? { ...fieldNews(plots, Date.now()), notes } : { fresh: true };
}

// 열면 그때부터 일주일 동안 새로 생겼다는 안내 창이 뜬다(src/ForestNews.jsx)
export const openForest = async ({ on }) => {
  await db.run("update forest_settings set is_open = $1, news_until = case when $1 then now() + interval '7 days' end where is_open <> $1", [on === true]);
};
