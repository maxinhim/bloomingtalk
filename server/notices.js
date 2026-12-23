import { db } from './db.js';
import { need } from './fail.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');

export const notice = () => db.one('select id, week, items from notices order by updated_at desc limit 1');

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
    on conflict (week) do update set items = excluded.items, updated_at = now() returning id`, [a.week, JSON.stringify(items)]);
}
