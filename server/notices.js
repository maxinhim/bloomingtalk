import { db } from './db.js';
import { need } from './fail.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');

const LAST = 'from notices order by updated_at desc limit 1';
// 아직 보지 않은 새 광고가 있는지. 글자만 고친 것은 새 광고로 치지 않는다
export const NEW = `coalesce((select posted_at ${LAST}) > notice_seen, false)`;

// 광고를 주면서 본 것으로 적는다. fresh는 이 사람이 처음 보는 광고인지다
export const notice = (_a, u) => db.one(`with n as (select id, week, items, posted_at ${LAST}),
    s as (update users set notice_seen = n.posted_at from n where users.id = $1 and notice_seen < n.posted_at returning 1)
  select id, week, items, exists (select 1 from s) as fresh from n`, [u.id]);

// id가 있으면 그 광고를 고치고, 없으면 새 주보로 올린다. 같은 날짜로 다시 올리면 바뀐다
export function saveNotice(a) {
  need(/^\d{4}-\d\d-\d\d$/.test(a.week) && Array.isArray(a.items));
  const items = a.items.map((x) => ({ title: text(x?.title), body: text(x?.body) })).filter((x) => x.title || x.body);
  need(items.length && items.every((x) => x.title && x.title.length <= 60 && x.body.length <= 1000));
  if (a.id) {
    need(Number.isSafeInteger(a.id));
    return db.one('update notices set week = $2, items = $3, updated_at = now() where id = $1 returning id', [a.id, a.week, JSON.stringify(items)]);
  }
  return db.one(`insert into notices (week, items) values ($1, $2)
    on conflict (week) do update set items = excluded.items, updated_at = now(), posted_at = now() returning id`, [a.week, JSON.stringify(items)]);
}
