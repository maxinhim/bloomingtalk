import { RULES } from '../shared/talent.js';
import { bonusAt, readStreak, STREAK_KINDS, WEEKEND_KINDS } from '../shared/streak.js';
import { tx } from './db.js';
import { need } from './fail.js';
import { notify } from './push.js';

export const TODAY = "(now() at time zone 'Asia/Seoul')::date";

// 같은 사람의 달란트를 동시에 바꾸지 못하게 줄을 세운다
export const lock = (q, user) => q.one('select talent from users where id = $1 for update', [user]);

// day는 어느 날의 몫인지. 없으면 오늘이다
const record = async (q, user, amount, note, rule = null, day = null) => {
  await q.run('update users set talent = talent + $2, talent_at = case when $2 > 0 then now() else talent_at end where id = $1', [user, amount]);
  await q.run(`insert into ledger (user_id, amount, note, rule, day) values ($1, $2, $3, $4, coalesce($5::date, ${TODAY}))`, [user, amount, note, rule, day]);
};

// 글을 지워 도로 뺀 것은 받은 횟수에서 빠져, 같은 날짜로 다시 쓰면 다시 받는다
export async function earn(q, user, rule, day = null) {
  const r = RULES[rule];
  if (!r) return 0;
  await lock(q, user);
  const { n } = await q.one(`select coalesce(sum(sign(amount)), 0)::int as n from ledger where user_id = $1 and rule = $2 and day = coalesce($3::date, ${TODAY})`, [user, rule, day]);
  if (n >= r.daily) return 0;
  await record(q, user, r.amount, r.name, rule, day);
  return r.amount;
}

// 지난 날짜로 쓴 글이면 true. 그날 기록이 없으면 0개로 적어 연속 기록만 잇는다
export async function markLate(q, user, kind, day) {
  await lock(q, user);
  const { late, had } = await q.one(`select $3::date < ${TODAY} as late, exists (select 1 from ledger where user_id = $1 and rule = $2 and day = $3::date) as had`, [user, kind, day]);
  if (late && !had) await record(q, user, 0, `어제 ${STREAK_KINDS[kind]}`, kind, day);
  return late;
}

// 횟수를 부르는 쪽이 막는 것(좋아요, 숲에서 받는 것)의 몫. 좋아요는 받은 만큼을 likes의 paid에 적어 두고, 되돌릴 때 그만큼 뺀다
export async function react(q, user, rule) {
  const { name, amount } = RULES[rule];
  await record(q, user, amount, name, rule);
  return amount;
}
// 내역에서 받은 것과 함께 묶이도록 빠지는 것도 같은 rule로 적는다
export const unreact = (q, user, rule, paid, note) => paid > 0 && record(q, user, -paid, note, rule);

// 연속 기록은 글이 아니라 달란트를 받은 날로 세어, 나중에 글을 지워도 끊기지 않는다.
// day를 주면 그날까지의 연속 기록이다
const daysOf = (q, user, kind, day) => q.one(`select t.today, array(select distinct day::text from ledger where user_id = $1 and rule = $2 and day <= t.today) as days
    from (select coalesce($3::date, ${TODAY}) as today) t`, [user, kind, day]);
export async function streakOf(q, user, kind, day = null) {
  const { today, days } = await daysOf(q, user, kind, day);
  return readStreak(days, today, WEEKEND_KINDS.includes(kind));
}

// 묵상이나 감사일기로 달란트를 받은 뒤에 부른다. 이 글로 그 종류의 날수가 늘었을 때만, 그래서 종류마다 하루에 한 번만 연속 보너스를 준다. 묵상은 주말 글에 주지 않는다.
// day는 글의 날짜다. 그날을 뺀 기록과 견주므로, 글을 지우고 다시 써도 처음과 같은 보너스를 준다
export async function payStreak(q, user, kind, day) {
  const { today, days } = await daysOf(q, user, kind, day);
  const weekends = WEEKEND_KINDS.includes(kind);
  const { count, weekend } = readStreak(days, today, weekends);
  const grew = count > readStreak(days.filter((d) => d !== today), today, weekends).count;
  const bonus = grew && (!weekend || weekends) ? bonusAt(count) : 0;
  if (bonus) await record(q, user, bonus, `${STREAK_KINDS[kind]} ${count}일 연속 보너스`, 'streak', day);
  return { count, grew, bonus };
}

// 묵상이나 감사일기로 달란트를 받은 사람의 목장 식구와, 같은 공동체의 다른 목장 식구에게 달란트를 나눈다. 글을 지워도 나눈 것은 도로 빼지 않는다.
// 교육부서와 담당 교역자는 목장이 없어 모두 공동체의 몫을 받는다. 누가 썼는지는 알리지 않는다. 나만 보기 글도 나누기 때문이다.
// 여러 사람을 번호 순서로 잠가 동시에 올린 글끼리 서로 기다리지 않게 하려고, 글을 저장한 뒤 따로 한다
export async function shareTalent(me, kind, day) {
  if (!me.community_id) return;
  const got = await tx(async (q) => {
    if (!await q.run('insert into post_gifts (author_id, kind, day) values ($1, $2, $3) on conflict do nothing', [me.id, kind, day])) return [];
    const people = await q.rows(`select u.id, coalesce(u.farm_id = $3, false) as near from users u join groups f on f.id = u.farm_id
      where f.parent_id = $2 and u.status = 'approved' and u.id <> $1 order by u.id for no key update of u`, [me.id, me.community_id, me.own_farm]);
    for (const rule of ['farm', 'community']) {
      const ids = people.filter((p) => p.near === (rule === 'farm')).map((p) => p.id);
      if (!ids.length) continue;
      const { name, amount } = RULES[rule];
      await q.run('update users set talent = talent + $2, gift_new = gift_new + $2, talent_at = now() where id = any($1::uuid[])', [ids, amount]);
      await q.run(`insert into ledger (user_id, amount, note, rule, day) select x, $2, $3, $4, ${TODAY} from unnest($1::uuid[]) x
        on conflict (user_id, rule, day) where rule in ('farm', 'community') do update set amount = ledger.amount + excluded.amount, created_at = now()`, [ids, amount, name, rule]);
    }
    return q.rows(`select user_id, sum(amount)::int as total from ledger where user_id = any($1::uuid[]) and rule in ('farm', 'community') and day = ${TODAY} group by user_id`, [people.map((p) => p.id)]);
  });
  // 아직 보지 않은 알림이 있으면 소리 없이 숫자만 바뀐다(quiet)
  const totals = new Map(got.map((x) => [x.user_id, x.total]));
  if (totals.size) notify([...totals.keys()], (id) => ({ title: '달란트가 들어왔어요', body: `목장·공동체 식구들의 글로 오늘 ${totals.get(id)}달란트를 받았어요`, tag: 'shop', quiet: true }));
}

// 묵상이나 감사일기를 지운 뒤에 부른다. 같은 날짜에 쓴 다른 글이 남아 있으면 그 글이 받은 것으로 넘기고, 없으면 도로 뺀다
export async function takeBack(q, { author_id, kind, day, paid }) {
  await lock(q, author_id);
  const moved = await q.run(`update posts set paid = $4 where id = (
    select id from posts where author_id = $1 and kind = $2 and day = $3 order by id limit 1)`, [author_id, kind, day, paid]);
  if (!moved) await record(q, author_id, -paid, `${STREAK_KINDS[kind]} 글 삭제`, kind, day);
}

// 가진 만큼만 쓰고, 남은 달란트를 돌려준다
export async function spend(q, user, amount, note, rule) {
  const { talent } = await lock(q, user);
  need(talent >= amount, 'poor');
  await record(q, user, -amount, note, rule);
  return talent - amount;
}

// 대회에서 받는 상. day는 어느 날의 몫인지
export const prize = (q, user, amount, note, rule, day) => record(q, user, amount, note, rule, day);

// 쓴 것을 돌려준다. 쓸 때와 같은 rule로 적어 오늘 번 달란트에는 들지 않는다
export const refund = (q, user, amount, note, rule) => record(q, user, amount, note, rule);

// 예전에 팔던 스티커와 카드는 화면에 나오지 않지만 산 기록은 남겨 둔다. 글을 지우면 붙어 있던 것을 붙인 사람의 기록(inventory)으로 옮긴다
export async function keepItems(q, where, params) {
  await q.run(`select 1 from posts p where ${where} order by p.id for update`, params);
  await q.run(`insert into inventory (user_id, item, qty)
    select author_id, i, count(*) from (
      select p.author_id, unnest(p.cards || case when p.sticker is null then '{}'::text[] else array[p.sticker] end) as i from posts p where ${where}
      union all select k.user_id, k.item from post_stickers k join posts p on p.id = k.post_id where ${where}
    ) x group by author_id, i order by author_id, i
    on conflict (user_id, item) do update set qty = inventory.qty + excluded.qty`, params);
}
