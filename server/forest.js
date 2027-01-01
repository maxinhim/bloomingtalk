import { fieldNews, MSG_MAX, NOTE_MAX, PAPERS, PENS, PLOTS, PRAY_MAX, priceOf, SHOWN, STICKERS } from '../shared/forest.js';
import { RULES } from '../shared/talent.js';
import { nextBonus } from '../shared/streak.js';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { AFF, AFF_NAME } from './posts.js';
import { notify } from './push.js';
import { lock, react, spend, streakOf, TODAY } from './wallet.js';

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
// 이웃이 준 물 가운데 숲 주인이 아직 받지 않은 것
const helpsOf = (owner) =>
  db.rows(
    `select h.id, h.plot, h.crop, a.name, (extract(epoch from h.created_at) * 1000)::bigint as at
  from forest_helps h join users a on a.id = h.user_id
  where h.owner_id = $1 and h.id > coalesce((select help from forests where user_id = $1), 0) order by h.id limit 60`,
    [owner],
  );

// 내 숲을 열 때 필요한 것 모두
export async function forest(_a, u) {
  const is_open = await enter(u);
  const [mine, { talent }, notes, helps, wrote, rain, streaks, sale] = await Promise.all([
    db.one('select state, rev from forests where user_id = $1', [u.id]),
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
  ]);
  // 오늘 쓰면 받을 달란트. 이미 받았으면 0이다
  const reward = Object.fromEntries(RAINS.map((rule, i) => [rule, wrote.find((w) => w.rule === rule)?.n > 0 ? 0 : RULES[rule].amount + nextBonus(streaks[i])]));
  return { now: Date.now(), state: mine?.state ?? null, rev: mine?.rev ?? 0, talent, notes, helps, rain, reward, is_open, sale: sale ?? null };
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

// 숲의 모습을 저장하고, 그사이 산 것의 값을 한꺼번에 치른다.
// 한 창(tab)에서 보낸 것은 n이 큰 것이 나중 것이다. 다른 창에서 먼저 저장했으면 rev가 달라 저장하지 않는다.
// bills는 [번호, 종류, 이름]이고, 종류가 gain이면 받을 것이다. 답을 받지 못해 다시 보낸 것은 번호를 보고 두 번 치르지 않는다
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
  const old = await q.one('select rev, tab, n, bill from forests where user_id = $1', [u.id]);
  const same = old?.tab === tab;
  need(same || (old?.rev ?? 0) === rev, 'forest_moved', 409);
  const due = bills.filter(([no]) => Number.isSafeInteger(no) && (!same || no > old.bill));
  const gains = due.filter(([, kind]) => kind === 'gain').map(([, , rule]) => rule);
  need(gains.every((rule) => Object.hasOwn(GAINS, rule)));
  for (const rule of gains) talent += await gain(q, u.id, rule);
  const prices = due.filter(([, kind]) => kind !== 'gain').map(([, kind, key]) => priceOf(kind, String(key)));
  need(prices.every((p) => p > 0));
  const sum = prices.reduce((a, b) => a + b, 0);
  if (sum) talent = await spend(q, u.id, sum, '말씀의숲', 'forest');
  const bill = Math.max(same ? old.bill : 0, ...due.map(([no]) => no));
  if (same && n <= old.n) {
    await q.run('update forests set bill = $2 where user_id = $1', [u.id, bill]);
    return { rev: old.rev, talent };
  }
  const saved = await q.one(
    `insert into forests (user_id, state, tab, n, bill, help) values ($1, $2, $3, $4, $5, $6)
    on conflict (user_id) do update set state = excluded.state, tab = excluded.tab, n = excluded.n, bill = excluded.bill, help = greatest(forests.help, excluded.help),
      rev = forests.rev + 1, updated_at = now()
    returning rev`,
    [u.id, JSON.stringify(state), tab, n, bill, help],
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

// 다른 교인의 숲. 염료나 도감처럼 남에게 보이지 않는 것은 보내지 않는다
export async function visitForest(a, u) {
  const is_open = await enter(u);
  const [row, notes, helps, mine] = await Promise.all([
    db.one(`select w.id, w.name, f.state, f.rev ${NEIGHBOR} where f.user_id = $1`, [a.id]),
    notesOf(a.id),
    helpsOf(a.id),
    db.one(`select 1 from forest_helps where owner_id = $1 and user_id = $2 and day = ${TODAY}`, [a.id, u.id]),
  ]);
  need(row, 'gone', 404);
  if (is_open && row.id !== u.id) await knock(row.id, u).catch((e) => console.error('forest visit', e.message));
  return { id: row.id, name: row.name, rev: row.rev, state: Object.fromEntries(SHOWN.map((k) => [k, row.state[k]])), notes, helps, watered: !!mine };
}

// 지금 이 숲에 있다고 적고, 함께 있는 사람의 수를 돌려준다. room이 없으면 숲을 떠난 것이다
export async function forestHere({ room }, u) {
  if (!room) return void await db.run('delete from forest_here where user_id = $1', [u.id]);
  await enter(u);
  await db.run('insert into forest_here (user_id, owner_id) values ($1, $2) on conflict (user_id) do update set owner_id = excluded.owner_id, at = now()', [u.id, room]);
  return db.one(`select count(*) as others from forest_here where owner_id = $1 and user_id <> $2 and at > ${HERE}`, [room, u.id]);
}

// 숲이 있는 교인들. online은 지금 자기 숲에 있으면 home, 다른 숲에 놀러 가 있으면 out이다. 자기 숲에 있는 사람, 놀러 가 있는 사람, 같은 목장, 같은 공동체, 요즘 가꾼 사람 순서다
export async function forestPeople(_a, u) {
  await enter(u);
  return db.rows(
    `select u.id, u.name, ${AFF_NAME}, s.state->'look' as look, s.state->>'sky' as sky, s.state->'board'->'me'->>'t' as msg,
      c.id as com, c.name || case when c.is_dept then '' else ' 공동체' end as com_name, case when not (f.is_pastor or f.is_dept) then f.id end as farm, f.name as farm_name,
      case when h.owner_id = u.id then 'home' when h.owner_id is not null then 'out' end as online
    from forests s join users u on u.id = s.user_id and u.status = 'approved' ${AFF} left join forest_here h on h.user_id = u.id and h.at > ${HERE}
    where u.id <> $1 order by h.owner_id is null, h.owner_id <> u.id, coalesce(u.farm_id = $2, false) desc, coalesce(c.id = $3, false) desc, s.updated_at desc limit 1000`,
    [u.id, u.farm_id, u.community_id],
  );
}

// 물을 주면 달란트를 받는다. 이웃마다 하루에 한 번이다
export async function waterForest({ id: owner, plot, crop }, u) {
  await enter(u);
  need(within(plot, PLOTS) && priceOf('seed', String(crop)) && owner !== u.id);
  need(await db.one(`select 1 ${NEIGHBOR} where f.user_id = $1`, [owner]), 'gone', 404);
  return tx(async (q) => {
    const { talent } = await lock(q, u.id);
    need(
      await q.run('insert into forest_helps (owner_id, user_id, plot, crop) values ($1, $2, $3, $4) on conflict do nothing', [owner, u.id, plot, crop]),
      'forest_watered',
    );
    return { talent: talent + await react(q, u.id, 'water') };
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
