import { getItem, isSticker, itemLabel, MAX_CARDS, RULES } from '../shared/shop.js';
import { bonusAt, readStreak, STREAK_KINDS } from '../shared/streak.js';
import { need } from './fail.js';

export const TODAY = "(now() at time zone 'Asia/Seoul')::date";

// 같은 사람의 달란트와 보관함을 동시에 바꾸지 못하게 줄을 세운다
export const lock = (q, user) => q.one('select talent from users where id = $1 for update', [user]);

// day는 어느 날의 몫인지. 없으면 오늘이다
const record = async (q, user, amount, note, rule = null, day = null) => {
  await q.run('update users set talent = talent + $2 where id = $1', [user, amount]);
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

// 다른 사람 글에 누른 좋아요와 붙인 스티커의 몫. 받은 만큼을 likes나 post_stickers의 paid에 적어 두고, 되돌릴 때 그만큼 뺀다
export async function react(q, user, rule) {
  const { name, amount } = RULES[rule];
  await record(q, user, amount, name, rule);
  return amount;
}
// 내역에서 받은 것과 함께 묶이도록 빠지는 것도 같은 rule로 적는다
export const unreact = (q, user, rule, paid, note) => paid > 0 && record(q, user, -paid, note, rule);
export const STICKER_BACK = '붙인 스티커가 돌아옴';

// 연속 기록은 글이 아니라 달란트를 받은 날로 세어, 나중에 글을 지워도 끊기지 않는다.
// day를 주면 그날까지의 연속 기록이다
const daysOf = (q, user, kind, day) => q.one(`select t.today, array(select distinct day::text from ledger where user_id = $1 and rule = $2 and day <= t.today) as days
    from (select coalesce($3::date, ${TODAY}) as today) t`, [user, kind, day]);
export async function streakOf(q, user, kind, day = null) {
  const { today, days } = await daysOf(q, user, kind, day);
  return readStreak(days, today);
}

// 묵상이나 감사일기로 달란트를 받은 뒤에 부른다. 이 글로 그 종류의 날수가 늘었을 때만, 그래서 종류마다 하루에 한 번만 연속 보너스를 준다. 주말 글에는 주지 않는다.
// day는 글의 날짜다. 그날을 뺀 기록과 견주므로, 글을 지우고 다시 써도 처음과 같은 보너스를 준다
export async function payStreak(q, user, kind, day) {
  const { today, days } = await daysOf(q, user, kind, day);
  const { count, weekend } = readStreak(days, today);
  const grew = count > readStreak(days.filter((d) => d !== today), today).count;
  const bonus = grew && !weekend ? bonusAt(count) : 0;
  if (bonus) await record(q, user, bonus, `${STREAK_KINDS[kind]} ${count}일 연속 보너스`, 'streak', day);
  return { count, grew, bonus };
}

// 묵상이나 감사일기를 지운 뒤에 부른다. 같은 날짜에 쓴 다른 글이 남아 있으면 그 글이 받은 것으로 넘기고, 없으면 도로 뺀다
export async function takeBack(q, { author_id, kind, day, paid }) {
  await lock(q, author_id);
  const moved = await q.run(`update posts set paid = $4 where id = (
    select id from posts where author_id = $1 and kind = $2 and day = $3 order by id limit 1)`, [author_id, kind, day, paid]);
  if (!moved) await record(q, author_id, -paid, `${STREAK_KINDS[kind]} 글 삭제`, kind, day);
}

export const store = (q, user, items) => q.run(
  `insert into inventory (user_id, item, qty) select $1, i, count(*) from unnest($2::text[]) i group by i
   on conflict (user_id, item) do update set qty = inventory.qty + excluded.qty`, [user, items]);

export const take = (q, user, item) => q.run('update inventory set qty = qty - 1 where user_id = $1 and item = $2 and qty > 0', [user, item]);

// 가진 만큼만 쓰고, 남은 달란트를 돌려준다
export async function spend(q, user, amount, note, rule) {
  const { talent } = await lock(q, user);
  need(talent >= amount, 'poor');
  await record(q, user, -amount, note, rule);
  return talent - amount;
}

export async function buy(q, user, id) {
  const item = getItem(id);
  need(item && !item.retired);
  await spend(q, user, item.price, `${itemLabel(item)} 구매`);
  await store(q, user, [id]);
}

const attached = (post) => [...(post.sticker ? [post.sticker] : []), ...post.cards];

// 글에 붙어 있던 것을 보관함으로 돌려놓고, 새로 고른 것 가운데 가진 것만 붙인다
export async function dress(q, user, old, { sticker, cards }) {
  await lock(q, user);
  if (old) await store(q, user, attached(old));
  const wanted = (Array.isArray(cards) ? cards : []).filter((c) => getItem(c) && !isSticker(c)).slice(0, MAX_CARDS);
  const kept = [];
  for (const c of wanted) if (await take(q, user, c)) kept.push(c);
  return { sticker: isSticker(sticker) && await take(q, user, sticker) ? sticker : null, cards: kept };
}

// 글을 지우기 전에 붙어 있던 것을 붙인 사람에게 돌려주고, 붙여서 받은 달란트는 도로 뺀다
export async function refund(q, where, params) {
  await q.run(`select 1 from posts p where ${where} order by p.id for update`, params); // 그사이 새 스티커가 붙지 않게
  await q.run(`insert into inventory (user_id, item, qty)
    select author_id, i, count(*) from (
      select p.author_id, unnest(p.cards || case when p.sticker is null then '{}'::text[] else array[p.sticker] end) as i from posts p where ${where}
      union all select k.user_id, k.item from post_stickers k join posts p on p.id = k.post_id where ${where}
    ) x group by author_id, i order by author_id, i
    on conflict (user_id, item) do update set qty = inventory.qty + excluded.qty`, params);
  // 내역에서 횟수를 셀 수 있게 스티커마다 한 줄씩 적는다
  const paid = await q.rows(`select k.user_id, k.paid from post_stickers k join posts p on p.id = k.post_id
    where (${where}) and k.paid > 0 order by k.user_id, k.id`, params);
  for (const x of paid) await unreact(q, x.user_id, 'sticker', x.paid, STICKER_BACK);
}
