import { db } from './db.js';
import { need } from './fail.js';
import { AFF, AFF_NAME } from './posts.js';
import { notify } from './push.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };

// 물건 정보와 상대방(u). 글이 지워졌으면 post_id가 없고 적어 둔 제목만 남는다. $1은 나
const DEAL = `d.id, d.post_id, coalesce(p.title, d.title) as title, p.photo_id, p.share_status, p.place, u.id as other_id, u.name, u.avatar`;
const FROM = `deals d left join posts p on p.id = d.post_id join users u on u.id = case when d.giver_id = $1 then d.taker_id else d.giver_id end`;
const MINE = '$1 in (d.giver_id, d.taker_id)';

// 상대가 보냈는데 아직 읽지 않은 대화
const FRESH = `from deal_messages m join deals d on d.id = m.deal_id join users u on u.id = m.author_id
      left join posts p on p.id = d.post_id left join deal_reads r on r.deal_id = d.id and r.user_id = $1
    where ${MINE} and m.author_id <> $1 and m.id > coalesce(r.last_id, 0)`;
export const DEAL_UNREAD = `(select count(*) ${FRESH})`;
export const DEAL_NEWEST = `(select row_to_json(x) from (select m.id, m.deal_id, coalesce(p.title, d.title) as title, p.photo_id, u.name, left(m.body, 80) as body, m.created_at
      ${FRESH} order by m.id desc limit 1) x) as deal`;

// 메시지함에 보일 나눔 채팅. 아직 한마디도 하지 않은 방은 빼놓는다
export const dealRows = (me) => db.rows(`select ${DEAL}, l.body, l.author_id = $1 as mine, l.created_at,
    (select count(*) from deal_messages m where m.deal_id = d.id and m.author_id <> $1
      and m.id > coalesce((select last_id from deal_reads r where r.deal_id = d.id and r.user_id = $1), 0)) as unread
  from ${FROM} join lateral (select body, author_id, created_at from deal_messages m where m.deal_id = d.id order by m.id desc limit 1) l on true
  where ${MINE}`, [me.id]);

// 나눔 글에서 채팅을 시작한다. 같은 물건으로 이미 만든 방이 있으면 그 방을 돌려준다
export async function openDeal(a, me) {
  const post = await db.one(`select p.id, p.title, p.author_id from posts p join users u on u.id = p.author_id
    where p.id = $1 and p.kind = 'share' and p.author_id <> $2 and u.status = 'approved'`, [id(a.post), me.id]);
  need(post, 'gone', 404);
  await db.run('insert into deals (post_id, title, giver_id, taker_id) values ($1, $2, $3, $4) on conflict do nothing', [post.id, post.title, post.author_id, me.id]);
  return db.one(`select id, not exists (select 1 from deal_messages where deal_id = deals.id) as fresh
    from deals where post_id = $1 and taker_id = $2`, [post.id, me.id]);
}

export const deal = (a, me) => db.one(`select ${DEAL}, u.status = 'approved' as active, ${AFF_NAME} from ${FROM} ${AFF} where d.id = $2 and ${MINE}`, [me.id, id(a.id)]);

// 두 사람만 볼 수 있다. after 뒤에 온 대화, 없으면 최근 100개, before가 있으면 그 앞의 100개
export async function dealChat({ id: dealId, after, before }, me) {
  dealId = id(dealId);
  const rows = await db.rows(`select m.id, m.body, m.created_at, m.author_id = $1 as mine, m.author_id
    from deal_messages m join deals d on d.id = m.deal_id where d.id = $2 and ${MINE}
      and ${after ? 'm.id > $3 order by m.id limit 200' : 'm.id < $3 order by m.id desc limit 100'}`,
  [me.id, dealId, after ? id(after) : before ? id(before) : Number.MAX_SAFE_INTEGER]);
  if (!after) rows.reverse();
  if (rows.length && !before) {
    await db.run(`insert into deal_reads values ($1, $2, $3) on conflict (deal_id, user_id)
      do update set last_id = excluded.last_id where deal_reads.last_id < excluded.last_id`, [dealId, me.id, rows.at(-1).id]);
  }
  return rows;
}

export async function sayDeal(a, me) {
  const body = text(a.body);
  const d = await deal(a, me);
  need(d?.active, 'gone', 404);
  await db.run('insert into deal_messages (deal_id, author_id, body) values ($1, $2, $3)', [d.id, me.id, body]);
  notify([d.other_id], { title: `${me.name} · ${d.title}`, body, tag: `deal-${d.id}`, icon: d.photo_id && `/api/photo?id=${d.photo_id}` });
}
