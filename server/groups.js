import { db, tx } from './db.js';
import { need } from './fail.js';
import { purgePhotos } from './photo.js';
import { AFF, AFF_NAME, dropPosts } from './posts.js';
import { placeUser, setFarm, startReading } from './auth.js';
import { notify } from './push.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };

// 공동체와 목장 -------------------------------------------------------------

export async function org() {
  const rows = await db.rows("select id, type, parent_id, name, leader, is_pastor, is_dept, is_old from groups where type <> 'club' order by is_pastor, seq nulls last, id");
  return rows.filter((g) => g.type === 'community').map(({ id: cid, name, is_dept }) => ({
    id: cid, name, is_dept, farms: rows.filter((f) => f.parent_id === cid).map((f) => ({ id: f.id, name: f.name, leader: f.leader, is_pastor: f.is_pastor, is_old: f.is_old })),
  }));
}

// 공동체에는 '담당 교역자'가 늘 함께 있다
async function addCommunity(q, name) {
  const c = await q.one("insert into groups (type, name) values ('community', $1) returning id", [name]);
  await q.run("insert into groups (type, parent_id, name, is_pastor) values ('farm', $1, '담당 교역자', true)", [c.id]);
  return c;
}

const DEPTS = ['영아부', '유치부', '초등1부', '초등2부', '청소년부'];
// 교육부서에는 목장이 없고, 교인과 교역자의 자리만 있다 (db/010_departments.sql)
async function addDept(q, name) {
  const { id: did } = await q.one("insert into groups (type, name, is_dept) values ('community', $1, true) returning id", [name]);
  await q.run("insert into groups (type, parent_id, name, is_pastor, is_dept) values ('farm', $1, '교인', false, true), ('farm', $1, '담당 교역자', true, true)", [did]);
}

export async function saveOrg(a) {
  const name = text(a.name);
  const leader = a.community ? text(a.leader) : '';
  if (a.id) {
    need(await db.run("update groups set name = $2, leader = $3 where id = $1 and type <> 'club' and not is_pastor and not (type = 'farm' and is_dept)", [id(a.id), name, leader]), 'gone', 404);
    return { id: a.id };
  }
  if (!a.community) return tx((q) => addCommunity(q, name));
  const parent = await db.one("select id from groups where id = $1 and type = 'community' and not is_dept", [id(a.community)]);
  need(parent, 'gone', 404);
  return db.one("insert into groups (type, parent_id, name, leader) values ('farm', $1, $2, $3) returning id", [parent.id, name, leader]);
}

const dropGroup = async (q, gid) => {
  const gone = await dropPosts(q, 'p.group_id in (select id from groups where id = $1 or parent_id = $1)', [gid]);
  // 이 모임에만 공개한 묵상과 일기는 지우지 않고 나만 보기로 남긴다
  await q.run('update posts set is_private = true, audience_id = null where audience_id in (select id from groups where id = $1 or parent_id = $1)', [gid]);
  await q.run('delete from groups where id = $1', [gid]);
  return gone;
};

export async function deleteOrg(a, me) {
  const gone = await tx(async (q) => {
    const gid = id(a.id);
    need(await q.one("select 1 from groups where id = $1 and type <> 'club' and not is_pastor and not (type = 'farm' and is_dept) for update", [gid]), 'gone', 404);
    need(!await q.one('select 1 from users where farm_id in (select id from groups where id = $1 or parent_id = $1) limit 1', [gid]), 'has_members', 409);
    // 모임을 지우면 그 안의 글도 지워지므로, 글이 있으면 대표 관리자만 지울 수 있다
    need(me.is_owner || !await q.one(`with g as (select id from groups where id = $1 or parent_id = $1)
      select 1 from posts where group_id in (select id from g) union all select 1 from messages where group_id in (select id from g) limit 1`, [gid]), 'has_posts', 403);
    return dropGroup(q, gid);
  });
  await purgePhotos(gone);
}

// 비어 있을 때 편성과 설교를 파일로 한 번에 넣는다
export const importData = (a) => tx(async (q) => {
  need(Array.isArray(a.org) && a.org.length && a.org.length <= 100);
  await q.run("select pg_advisory_xact_lock(hashtext('import'))");
  need(!await q.one("select 1 from groups where type = 'community' limit 1"), 'has_org', 409);
  for (const c of a.org) {
    need(Array.isArray(c.farms) && c.farms.length <= 100);
    const { id: cid } = await addCommunity(q, text(c.name));
    for (const f of c.farms) await q.run("insert into groups (type, parent_id, name, leader) values ('farm', $1, $2, $3)", [cid, text(f.name), text(f.leader)]);
  }
  for (const name of DEPTS) if (!a.org.some((c) => text(c.name) === name)) await addDept(q, name);
  for (const s of Array.isArray(a.sermons) ? a.sermons.slice(0, 100) : []) {
    await q.run(`insert into sermons (preached_on, title, subtitle, passage, scripture, summary) values ($1, $2, $3, $4, $5, $6)
      on conflict (preached_on) do nothing`, [text(s.preached_on), ...['title', 'subtitle', 'passage', 'scripture', 'summary'].map((k) => text(s[k]))]);
  }
});

// 새해 목장 명단을 파일로 넣는다. a.org는 [{ name, was(지금 이름이 다르면), leaders }]이고, 목장 이름은 리더 이름이 된다.
// 같은 공동체에 같은 리더의 목장이 있으면 이름만 바꿔 교인과 대화를 잇고, 명단에서 빠진 목장은 지우지 않고 고를 수 없게만 한다.
// a.check면 바꾸지 않고 몇 개가 달라지는지만 알려준다
export const newFarms = (a) => tx(async (q) => {
  need(Number.isSafeInteger(a.year) && Array.isArray(a.org) && a.org.length && a.org.length <= 100);
  await q.run("select pg_advisory_xact_lock(hashtext('import'))");
  const rows = await q.rows("select id, type, parent_id, name, leader, is_old from groups where type <> 'club' and not is_dept and not is_pastor for update");
  const count = { kept: 0, added: 0, old: 0 };
  const used = new Set();
  for (const c of a.org) {
    const name = text(c.name);
    const leaders = Array.isArray(c.leaders) ? c.leaders.map(text) : [];
    need(name && leaders.length && leaders.length <= 100 && leaders.every(Boolean) && new Set(leaders).size === leaders.length);
    const at = (n) => n && rows.find((g) => g.type === 'community' && g.name === n);
    const found = at(name) ?? at(text(c.was));
    need(!found || !used.has(found.id));
    if (found) used.add(found.id);
    const farms = found ? rows.filter((g) => g.parent_id === found.id) : [];
    const pairs = leaders.map((l) => [l, farms.find((f) => f.name === l) ?? farms.find((f) => f.leader === l)]);
    const gone = farms.filter((f) => !f.is_old && !pairs.some(([, f2]) => f2 === f));
    count.kept += pairs.filter(([, f]) => f).length;
    count.added += pairs.filter(([, f]) => !f).length;
    count.old += gone.length;
    if (a.check) continue;
    const cid = found?.id ?? (await addCommunity(q, name)).id;
    await q.run('update groups set name = $2 where id = $1', [cid, name]);
    await q.run('update groups set is_old = true, seq = null where id = any($1::bigint[])', [gone.map((f) => f.id)]);
    for (const [i, [l, f]] of pairs.entries()) {
      if (f) await q.run('update groups set name = $2, leader = $2, is_old = false, seq = $3 where id = $1', [f.id, l, i]);
      else await q.run("insert into groups (type, parent_id, name, leader, seq) values ('farm', $1, $2, $2, $3)", [cid, l, i]);
    }
  }
  // 일주일 안에 명단을 고쳐 다시 넣어도 이미 고른 사람에게 또 묻지 않는다
  if (!a.check) {
    await q.run(`insert into farm_news (year) values ($1) on conflict (one) do update
      set year = excluded.year, since = now(), until = now() + interval '7 days' where farm_news.until < now() or farm_news.year <> excluded.year`, [a.year]);
  }
  return count;
});

// 모임 -------------------------------------------------------------------

export const groups = (_a, me) => db.rows(`
  select g.id, g.type, g.parent_id, g.leader, g.description, o.name as owner, g.owner_id = $1 as mine,
    case when g.type = 'farm' then pc.name || ' ' || g.name when g.type = 'community' and not g.is_dept then g.name || ' 공동체' else g.name end as name,
    g.name as short, g.id = any($2::bigint[]) as joined,
    exists (select 1 from members m where m.group_id = g.id and m.user_id = $1 and m.status = 'wait') as waiting,
    coalesce(n.n, 0) as people, l.body as last_body, l.author as last_author, coalesce(l.mine, false) as last_mine,
    case when g.id = any($2::bigint[]) then (select count(*) from messages m where m.group_id = g.id and m.author_id <> $1
      and m.id > coalesce((select last_id from reads r where r.group_id = g.id and r.user_id = $1), 0)) else 0 end as unread,
    case when g.owner_id = $1 then (select count(*) from members m where m.group_id = g.id and m.status = 'wait') else 0 end as requests
  from groups g
  left join groups pc on pc.id = g.parent_id
  left join users o on o.id = g.owner_id
  left join (
    select farm_id as gid, count(*) as n from users where status = 'approved' and farm_id is not null group by farm_id
    union all select f.parent_id, count(*) from users u join groups f on f.id = u.farm_id where u.status = 'approved' group by f.parent_id
    union all select m.group_id, count(*) from members m join users u on u.id = m.user_id where m.status = 'in' and u.status = 'approved' group by m.group_id
  ) n on n.gid = g.id
  left join lateral (
    select m.body, u.name as author, m.author_id = $1 as mine from messages m join users u on u.id = m.author_id
    where m.group_id = g.id and g.id = any($2::bigint[]) order by m.id desc limit 1
  ) l on true
  where not g.is_pastor and not (g.type = 'farm' and g.is_dept)
  order by case g.type when 'farm' then 0 when 'community' then 1 else 2 end, case when g.type = 'club' then -g.id else g.id end`, [me.id, me.groups]);

const mustJoin = (gid, me) => need(me.groups.includes(gid), 'not_member', 403);
const mustLead = async (q, gid, me) => need(await q.one('select 1 from groups where id = $1 and owner_id = $2 for update', [gid, me.id]), 'forbidden', 403);

export async function people(a, me) {
  const gid = id(a.id);
  mustJoin(gid, me);
  return db.rows(`select u.id, u.name, u.avatar, ${AFF_NAME}, u.id = $2 as me, coalesce(m.status = 'wait', false) as waiting,
      case when g.type = 'club' then u.id = g.owner_id when g.type = 'farm' then g.leader <> '' and u.name = g.leader else f.is_pastor end as leads
    from groups g join users u on u.status = 'approved' ${AFF}
    left join members m on m.group_id = g.id and m.user_id = u.id
    where g.id = $1 and (m.status = 'in' or (g.type <> 'club' and g.id in (f.id, c.id)) or (m.status = 'wait' and g.owner_id = $2))
    order by leads desc, u.name`, [gid, me.id]);
}

// 선물하거나 1:1 채팅을 할 수 있는, 나를 뺀 교인 모두
export const circle = (_a, me) => db.rows(`select u.id, u.name, u.avatar, ${AFF_NAME} from users u ${AFF}
  where u.status = 'approved' and u.id <> $1 order by u.name`, [me.id]);

export const saveClub = (a, me) => tx(async (q) => {
  const name = text(a.name);
  const description = text(a.description);
  if (a.id) {
    await mustLead(q, id(a.id), me);
    await q.run('update groups set name = $2, description = $3 where id = $1', [id(a.id), name, description]);
    return { id: id(a.id) };
  }
  const g = await q.one("insert into groups (type, name, description, owner_id) values ('club', $1, $2, $3) returning id", [name, description, me.id]);
  await q.run("insert into members values ($1, $2, 'in')", [g.id, me.id]);
  return g;
});

export async function deleteClub(a, me) {
  const gone = await tx(async (q) => {
    const gid = id(a.id);
    // 대표 관리자도 문제가 있는 모임을 지울 수 있다
    if (me.is_owner) need(await q.one("select 1 from groups where id = $1 and type = 'club' for update", [gid]), 'gone', 404);
    else await mustLead(q, gid, me);
    return dropGroup(q, gid);
  });
  await purgePhotos(gone);
}

export const applyClub = (a, me) => tx(async (q) => {
  const g = await q.one("select id, owner_id from groups where id = $1 and type = 'club'", [id(a.id)]);
  need(g, 'gone', 404);
  if (!await q.run('insert into members (group_id, user_id) values ($1, $2) on conflict do nothing', [g.id, me.id])) return;
  await q.run(`insert into notifications (user_id, actor_id, group_id, kind) select $1, $2, $3, 'apply'
    where not exists (select 1 from notifications where group_id = $3 and actor_id = $2 and kind = 'apply' and not is_read)`, [g.owner_id, me.id, g.id]);
});

// 신청 취소와 모임 나가기. 리더는 나갈 수 없고 모임을 삭제한다
export async function leaveClub(a, me) {
  await db.run('delete from members m using groups g where g.id = m.group_id and g.owner_id <> $2 and m.group_id = $1 and m.user_id = $2', [id(a.id), me.id]);
}

export const answerClub = (a, me) => tx(async (q) => {
  const gid = id(a.id);
  await mustLead(q, gid, me);
  if (!a.accept) return void await q.run("delete from members where group_id = $1 and user_id = $2 and status = 'wait'", [gid, a.user]);
  need(await q.run("update members set status = 'in' where group_id = $1 and user_id = $2 and status = 'wait'", [gid, a.user]), 'gone', 404);
  await startReading(q, a.user, [gid]);
  await q.run("insert into notifications (user_id, actor_id, group_id, kind) values ($1, $2, $3, 'accept')", [a.user, me.id, gid]);
});

// 단체 채팅 ----------------------------------------------------------------

const CHAT = `select m.id, m.body, m.created_at, m.author_id = $2 as mine, m.author_id, u.name as author, u.avatar
  from messages m join users u on u.id = m.author_id where m.group_id = $1`;

// after 뒤에 온 대화. 없으면 최근 100개, before가 있으면 그 앞의 100개
export async function chat({ id: gid, after, before }, me) {
  gid = id(gid);
  mustJoin(gid, me);
  const rows = after
    ? await db.rows(`${CHAT} and m.id > $3 order by m.id limit 200`, [gid, me.id, id(after)])
    : (await db.rows(`${CHAT} and m.id < $3 order by m.id desc limit 100`, [gid, me.id, before ? id(before) : Number.MAX_SAFE_INTEGER])).reverse();
  if (rows.length && !before) {
    await db.run(`insert into reads values ($1, $2, $3) on conflict (group_id, user_id)
      do update set last_id = excluded.last_id where reads.last_id < excluded.last_id`, [gid, me.id, rows.at(-1).id]);
  }
  return rows;
}

export async function say(a, me) {
  mustJoin(id(a.id), me);
  const gid = id(a.id);
  const body = text(a.body);
  await db.run('insert into messages (group_id, author_id, body) values ($1, $2, $3)', [gid, me.id, body]);
  // 담당 교역자는 목장 모임이 없으므로 목장 소속으로는 치지 않는다
  const { name, users } = await db.one(`select case when g.type = 'farm' then pc.name || ' ' || g.name when g.type = 'community' and not g.is_dept then g.name || ' 공동체' else g.name end as name,
      array(select u.id from users u left join groups f on f.id = u.farm_id where u.status = 'approved' and u.id <> $2
        and (u.farm_id = g.id or f.parent_id = g.id or exists (select 1 from members m where m.group_id = g.id and m.user_id = u.id and m.status = 'in'))) as users
    from groups g left join groups pc on pc.id = g.parent_id where g.id = $1`, [gid, me.id]);
  notify(users, { title: name, body: `${me.name}: ${body}`, tag: `chat-${gid}` });
}

// 교인 -------------------------------------------------------------------

export const members = () => db.rows(`select u.id, u.name, u.avatar, u.status, u.is_admin, u.is_owner, u.farm_id, u.pastor_title, u.created_at, ${AFF_NAME}
  from users u ${AFF} order by u.is_owner desc, u.is_admin desc, coalesce(f.is_pastor, false) desc, u.created_at desc`);

export async function setMemberStatus(a) {
  need(['approved', 'blocked'].includes(a.status));
  need(await db.run('update users set status = $2 where id = $1 and not is_admin', [a.id, a.status]), 'gone', 404);
}

// 아이디와 그 사람이 남긴 것을 모두 지운다. 이끌던 기타모임은 먼저 들어온 사람이 이어받고, 남은 사람이 없으면 함께 지운다
export async function deleteMember(a) {
  const gone = await tx(async (q) => {
    const u = await q.one('select id from users where id = $1 and not is_admin for update', [a.id]);
    need(u, 'gone', 404);
    await q.run(`update groups g set owner_id = n.user_id from (
        select distinct on (m.group_id) m.group_id, m.user_id from members m join users x on x.id = m.user_id
        where m.status = 'in' and m.user_id <> $1 and x.status = 'approved' order by m.group_id, m.created_at, m.user_id
      ) n where n.group_id = g.id and g.owner_id = $1`, [u.id]);
    const ids = await dropPosts(q, 'p.author_id = $1 or p.group_id in (select id from groups where owner_id = $1)', [u.id]);
    const own = await q.rows('select id from photos where owner_id = $1 union all select id from avatars where owner_id = $1', [u.id]);
    await q.run('delete from users where id = $1', [u.id]);
    return [...ids, ...own.map((p) => p.id)];
  });
  await purgePhotos(gone);
}

// 대표 관리자만 부를 수 있다
export async function setAdmin(a) {
  need(typeof a.on === 'boolean');
  need(await db.run("update users set is_admin = $2 where id = $1 and not is_owner and status = 'approved'", [a.id, a.on]), 'gone', 404);
}

// 대표 관리자만 부를 수 있다. 명칭을 비우면 교역자에서 해제한다.
// dept가 숫자면 그 교육부서를 맡고, null이면 소속 없이 교역자만, 없으면 지금 소속 그대로 명칭만 바꾼다
export const setPastor = (a) => tx(async (q) => {
  const title = text(a.title);
  need(title.length <= 20);
  const u = await q.one(`select u.farm_id, f.parent_id, f.is_pastor, f.is_dept from users u left join groups f on f.id = u.farm_id
    where u.id = $1 and u.status = 'approved' for update of u`, [a.id]);
  need(u, 'gone', 404);
  const slot = async (dept, pastor) => {
    const s = await q.one("select id from groups where parent_id = $1 and type = 'farm' and is_dept and is_pastor = $2", [dept, pastor]);
    need(s, 'gone', 404);
    return s.id;
  };
  let farm = u.farm_id;
  if (!title) {
    // 교육부서를 맡았으면 그 부서의 교인으로 남고, 공동체의 담당 교역자였으면 소속을 다시 고르게 비운다
    if (u.is_pastor) farm = u.is_dept ? await slot(u.parent_id, false) : null;
  } else if (a.dept === null) farm = null;
  else if (a.dept !== undefined) farm = await slot(id(a.dept), true);
  await q.run('update users set pastor_title = $2 where id = $1', [a.id, title]);
  if (farm === u.farm_id) return;
  if (farm) await placeUser(q, a.id, u, farm);
  else await q.run('update users set farm_id = null where id = $1', [a.id]);
});

// 교육부서를 맡은 교역자는 대표 관리자만 옮길 수 있다
export const moveMember = (a, me) => tx(async (q) => {
  need(me.is_owner || !await q.one('select 1 from users u join groups f on f.id = u.farm_id where u.id = $1 and f.is_pastor and f.is_dept', [a.id]), 'owner_only', 403);
  await setFarm(q, a.id, a.farm);
});

export const saveMe = (a, me) => tx(async (q) => {
  await q.run('update users set name = $2 where id = $1', [me.id, text(a.name)]);
  if (a.farm) await setFarm(q, me.id, a.farm);
});
