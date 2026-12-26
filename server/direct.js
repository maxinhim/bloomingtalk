import { db } from './db.js';
import { DEAL_NEWEST, DEAL_UNREAD, dealRows } from './deals.js';
import { need } from './fail.js';
import { AFF, AFF_NAME } from './posts.js';
import { notify } from './push.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };

// 받은 사람이 아직 읽지 않은 대화의 수. $1은 나, $2는 내 모임들
export const UNREAD = `(select count(*) from messages m left join reads r on r.group_id = m.group_id and r.user_id = $1
    where m.group_id = any($2::bigint[]) and m.author_id <> $1 and m.id > coalesce(r.last_id, 0))
  + (select count(*) from directs d left join direct_reads r on r.user_id = $1 and r.other_id = d.from_id
    where d.to_id = $1 and d.id > coalesce(r.last_id, 0))
  + ${DEAL_UNREAD}`;

const NAME = "case when g.type = 'farm' then pc.name || ' ' || g.name when g.type = 'community' and not g.is_dept then g.name || ' 공동체' else g.name end";

// 아직 읽지 않은 대화 가운데 가장 나중 것. 종 아래에 미리 보여준다
export const NEWEST = `(select row_to_json(x) from (select m.id, m.group_id, ${NAME} as name, u.name as author, left(m.body, 80) as body, m.created_at
      from messages m join users u on u.id = m.author_id join groups g on g.id = m.group_id left join groups pc on pc.id = g.parent_id
        left join reads r on r.group_id = m.group_id and r.user_id = $1
      where m.group_id = any($2::bigint[]) and m.author_id <> $1 and m.id > coalesce(r.last_id, 0) order by m.id desc limit 1) x) as room,
    (select row_to_json(x) from (select d.id, d.from_id, u.name, u.avatar, left(d.body, 80) as body, d.created_at
      from directs d join users u on u.id = d.from_id left join direct_reads r on r.user_id = $1 and r.other_id = d.from_id
      where d.to_id = $1 and d.id > coalesce(r.last_id, 0) order by d.id desc limit 1) x) as direct,
    ${DEAL_NEWEST}`;

// 메시지함: 내 모임의 단체 채팅, 1:1 채팅, 나눔 채팅
export async function inbox(_a, me) {
  const [rooms, people, deals] = await Promise.all([
    db.rows(`select g.id, ${NAME} as name,
        l.body, l.author, l.author_id = $1 as mine, l.created_at,
        (select count(*) from messages m where m.group_id = g.id and m.author_id <> $1
          and m.id > coalesce((select last_id from reads r where r.group_id = g.id and r.user_id = $1), 0)) as unread
      from groups g left join groups pc on pc.id = g.parent_id left join lateral (
        select m.body, m.author_id, m.created_at, u.name as author from messages m join users u on u.id = m.author_id
        where m.group_id = g.id order by m.id desc limit 1) l on true
      where g.id = any($2::bigint[])`, [me.id, me.groups]),
    db.rows(`select u.id, u.name, u.avatar, l.body, l.from_id = $1 as mine, l.created_at,
        (select count(*) from directs d where d.to_id = $1 and d.from_id = u.id
          and d.id > coalesce((select last_id from direct_reads r where r.user_id = $1 and r.other_id = u.id), 0)) as unread
      from (select distinct on (other) * from (
        select d.*, case when d.from_id = $1 then d.to_id else d.from_id end as other from directs d where $1 in (d.from_id, d.to_id)) x
        order by other, id desc) l
      join users u on u.id = l.other`, [me.id]),
    dealRows(me),
  ]);
  return { rooms, people, deals };
}

export async function person(a) {
  return db.one(`select u.id, u.name, u.avatar, u.status = 'approved' as active, ${AFF_NAME} from users u ${AFF} where u.id = $1`, [a.id]);
}

// 두 사람만 볼 수 있다. after 뒤에 온 대화, 없으면 최근 100개, before가 있으면 그 앞의 100개
export async function direct({ id: other, after, before }, me) {
  const rows = await db.rows(`select id, body, created_at, from_id = $1 as mine, from_id as author_id from directs
    where least(from_id, to_id) = least($1::uuid, $2::uuid) and greatest(from_id, to_id) = greatest($1::uuid, $2::uuid)
      and ${after ? 'id > $3 order by id limit 200' : 'id < $3 order by id desc limit 100'}`,
  [me.id, other, after ? id(after) : before ? id(before) : Number.MAX_SAFE_INTEGER]);
  if (!after) rows.reverse();
  if (rows.length && !before) {
    await db.run(`insert into direct_reads values ($1, $2, $3) on conflict (user_id, other_id)
      do update set last_id = excluded.last_id where direct_reads.last_id < excluded.last_id`, [me.id, other, rows.at(-1).id]);
  }
  return rows;
}

export async function sayDirect(a, me) {
  const body = text(a.body);
  need(a.id !== me.id && await db.one("select 1 from users where id = $1 and status = 'approved'", [a.id]), 'gone', 404);
  await db.run('insert into directs (from_id, to_id, body) values ($1, $2, $3)', [me.id, a.id, body]);
  notify([a.id], { title: me.name, body, tag: `dm-${me.id}` });
}
