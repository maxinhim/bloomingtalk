import { KING, SIZES, sizeOf } from '../shared/fish.js';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { enter } from './forest.js';
import { notify } from './push.js';
import { prize } from './wallet.js';

// 금주의 낚시 왕. 토요일 밤 10시(한국 시간)에 마감하고 1~3등에게 달란트를 준다. 그 주에 낚은 가장 큰 물고기로 겨루고, 크기가 같으면 먼저 낚은 사람이 앞선다

// 그 주를 마감하는 토요일. 두 시간을 더하면 토요일 밤 10시가 일요일 0시가 된다
const DAY = "((clock_timestamp() at time zone 'Asia/Seoul') + interval '2 hours')::date";
const WEEK = `(${DAY} + (6 - extract(dow from ${DAY})::int))`;
export const FISH_DUE = `exists (select 1 from fish_catches where place is null and week < ${WEEK})`;
const GAP = 15; // 한 사람이 이보다 자주(초) 낚을 수는 없다
// 마감과 낚시가 겹쳐도 이미 마감한 주에 적히지 않게 줄을 세운다
const LINE = "hashtext('fish_king')";

// 크기는 서버가 정해, 화면을 고쳐도 마음대로 적을 수 없게 한다
export async function catchFish({ fish, zone }, u) {
  await enter(u);
  need(typeof fish === 'string' && /^[a-z]{2,20}$/.test(fish) && Number.isInteger(zone) && Object.hasOwn(SIZES, zone));
  const cm = sizeOf(zone);
  return tx(async (q) => {
    await q.run(`select pg_advisory_xact_lock_shared(${LINE})`);
    const saved = await q.one(
      `insert into fish_catches as c (week, user_id, cm, fish) values (${WEEK}, $1, $2, $3)
      on conflict (week, user_id) do update set last_at = now(),
        at = case when excluded.cm > c.cm then now() else c.at end, fish = case when excluded.cm > c.cm then excluded.fish else c.fish end, cm = greatest(c.cm, excluded.cm)
        where c.last_at < now() - interval '${GAP} seconds'
      returning week::text, cm::float, at`,
      [u.id, cm, fish],
    );
    need(saved, 'invalid');
    const { place } = await q.one(
      `select count(*)::int + 1 as place from fish_catches c join users w on w.id = c.user_id and w.status = 'approved'
      where c.week = $1 and c.user_id <> $2 and (c.cm > $3 or c.cm = $3 and c.at < $4)`,
      [saved.week, u.id, saved.cm, saved.at],
    );
    return { cm, place, best: saved.cm };
  });
}

const RANK = `select c.user_id as id, w.name, c.cm::float, c.fish, row_number() over (order by c.cm desc, c.at)::int as place
  from fish_catches c join users w on w.id = c.user_id and w.status = 'approved' where c.week = `;
// 게시판에 걸 순위: 이번 주 5등까지와 내 등수, 지난주 1~3등
export async function fishKing(_a, u) {
  await enter(u);
  const [top, last] = await Promise.all([
    db.rows(`select r.*, f.state->'look' as look from (${RANK} ${WEEK}) r left join forests f on f.user_id = r.id where r.place <= 5 or r.id = $1 order by r.place`, [u.id]),
    db.rows(`select w.name, c.cm::float, c.place from fish_catches c join users w on w.id = c.user_id and w.status = 'approved' where c.week = ${WEEK} - 7 and c.place between 1 and 3 order by c.place`),
  ]);
  return { top, last };
}

// 마감한 주의 등수를 정하고 상을 준다. 누가 앱을 쓰고 있으면 마감하자마자(rpc.js의 badges), 아무도 없으면 Vercel이 정해진 때에(api/cron.js) 부른다.
// 여러 번 불러도 한 번만 준다
export async function crownFish() {
  const won = await tx(async (q) => {
    await q.run(`select pg_advisory_xact_lock(${LINE})`);
    const done = await q.rows(
      `update fish_catches c set place = r.place from (
        select c.week, c.user_id, case when w.status = 'approved' then row_number() over (partition by c.week, w.status = 'approved' order by c.cm desc, c.at) else 0 end::int as place
        from fish_catches c join users w on w.id = c.user_id where c.place is null and c.week < ${WEEK}) r
      where c.week = r.week and c.user_id = r.user_id returning c.user_id, c.place, c.cm::float, c.week::text`,
    );
    const list = done.filter((d) => d.place >= 1 && d.place <= KING.length).sort((a, b) => a.user_id < b.user_id ? -1 : 1);
    for (const d of list) {
      d.amount = KING[d.place - 1];
      await prize(q, d.user_id, d.amount, `금주의 낚시 왕 ${d.place}등`, 'fish', d.week);
      await q.run("insert into notifications (user_id, actor_id, kind, item) values ($1, $1, 'fish_king', $2)", [d.user_id, `${d.place}등을 해서 ${d.amount}달란트를 받았어요`]);
    }
    return list;
  });
  for (const d of won) notify([d.user_id], { title: '금주의 낚시 왕', body: `${d.cm.toFixed(1)}cm로 ${d.place}등을 해서 ${d.amount}달란트를 받았어요`, tag: 'forest' });
  return won.length;
}
