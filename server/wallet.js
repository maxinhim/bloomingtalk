import { getItem, isSticker, itemLabel, MAX_CARDS, RULES } from '../shared/shop.js';
import { need } from './fail.js';

const TODAY = "(created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date";

// 같은 사람의 달란트와 보관함을 동시에 바꾸지 못하게 줄을 세운다
export const lock = (q, user) => q.one('select talent from users where id = $1 for update', [user]);

const record = async (q, user, amount, note, rule = null) => {
  await q.run('update users set talent = talent + $2 where id = $1', [user, amount]);
  await q.run('insert into ledger (user_id, amount, note, rule) values ($1, $2, $3, $4)', [user, amount, note, rule]);
};

export async function earn(q, user, rule) {
  const r = RULES[rule];
  if (!r) return 0;
  await lock(q, user);
  const { n } = await q.one(`select count(*) as n from ledger where user_id = $1 and rule = $2 and ${TODAY}`, [user, rule]);
  if (n >= r.daily) return 0;
  await record(q, user, r.amount, r.name, rule);
  return r.amount;
}

export const store = (q, user, items) => q.run(
  `insert into inventory (user_id, item, qty) select $1, i, count(*) from unnest($2::text[]) i group by i
   on conflict (user_id, item) do update set qty = inventory.qty + excluded.qty`, [user, items]);

export const take = (q, user, item) => q.run('update inventory set qty = qty - 1 where user_id = $1 and item = $2 and qty > 0', [user, item]);

export async function buy(q, user, id) {
  const item = getItem(id);
  need(item);
  const { talent } = await lock(q, user);
  need(talent >= item.price, 'poor');
  await record(q, user, -item.price, `${itemLabel(item)} 구매`);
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

// 글을 지우기 전에 붙어 있던 것을 붙인 사람에게 돌려준다
export const refund = (q, where, params) => q.run(
  `insert into inventory (user_id, item, qty)
   select author_id, i, count(*) from (
     select p.author_id, unnest(p.cards || case when p.sticker is null then '{}'::text[] else array[p.sticker] end) as i from posts p where ${where}
     union all select k.user_id, k.item from post_stickers k join posts p on p.id = k.post_id where ${where}
   ) x group by author_id, i order by author_id, i
   on conflict (user_id, item) do update set qty = inventory.qty + excluded.qty`, params);
