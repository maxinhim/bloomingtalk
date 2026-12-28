import { db, tx } from './db.js';
import { need } from './fail.js';
import { purgePhotos, shows } from './photo.js';
import { MAX_PHOTOS } from '../shared/photo.js';
import { isSticker, MAX_STICKERS, RULES } from '../shared/shop.js';
import { MEDAL_KINDS } from '../shared/medal.js';
import { STREAK_KINDS } from '../shared/streak.js';
import { dress, earn, lock, payStreak, react, refund, STICKER_BACK, store, streakOf, take, takeBack, TODAY, unreact } from './wallet.js';

const KINDS = ['morning', 'thanks', 'share', 'comm'];
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };

// 지금 볼 수 있는 글: 나만 보기 글은 본인만, 공동체나 목장에 공개한 글은 본인과 그 사람들만, 모임 글은 그 모임 사람만.
// $1은 나, $2는 내 모임들
export const VISIBLE = `(p.author_id = $1 or (not p.is_private and (p.audience_id is null or p.audience_id = any($2::bigint[]))))
  and (p.group_id is null or p.group_id = any($2::bigint[]))`;
// '공동체-목장' 글자를 만드는 연결. u가 글쓴이다
export const AFF = 'left join groups f on f.id = u.farm_id left join groups c on c.id = f.parent_id';
// 교육부서는 목장 없이 부서만, 교역자는 명칭을 뒤에 붙인다. 예: 남성A-1목장, 영아부, 영아부 전도사, 행정목사
export const AFF_NAME = `nullif(btrim(concat_ws(' ', concat_ws('-', c.name,
    case when not (f.is_dept or (f.is_pastor and u.pastor_title <> '')) then f.name end), u.pastor_title)), '') as aff`;

const SELECT = `select p.id, p.kind, p.title, p.ref, p.body, p.items, p.place, p.contact, p.author_id, p.photo_id, array_remove(p.photo_id || p.more_photos, null) as photo_ids, p.sticker, p.cards, p.share_status,
    case when p.is_private then 'me' else coalesce(t.type, 'all') end as audience,
    case when p.author_id = $1 then p.audience_id end as audience_id, p.sermon_id, p.group_id, p.created_at,
    case when p.day <> (p.created_at at time zone 'Asia/Seoul')::date then p.day end as day,
    case when p.author_id = $1 and not exists (select 1 from posts o where o.author_id = $1 and o.kind = p.kind and o.day = p.day and o.id <> p.id) then p.paid else 0 end as paid,
    p.author_id = $1 as mine, u.name as author, u.avatar, ${AFF_NAME},
    s.preached_on, g.name as group_name,
    (select count(*) from likes l where l.post_id = p.id) as like_count,
    exists (select 1 from likes l where l.post_id = p.id and l.user_id = $1) as liked,
    (select count(*) from comments m where m.post_id = p.id) as comment_count,
    (select coalesce(json_agg(json_build_object('id', k.id, 'item', k.item, 'by', k.user_id, 'name', w.name, 'mine', k.user_id = $1) order by k.id), '[]')
      from post_stickers k join users w on w.id = k.user_id where k.post_id = p.id) as stickers
  from posts p join users u on u.id = p.author_id ${AFF}
  left join sermons s on s.id = p.sermon_id left join groups g on g.id = p.group_id left join groups t on t.id = p.audience_id
  where ${VISIBLE}`;

const FILTERS = {
  all: () => 'true',
  mine: () => 'p.author_id = $1',
  // 나와 같은 공동체, 같은 목장 사람들이 쓴 글. 담당 교역자와 교육부서는 목장이 없다
  community: (add, me) => `u.farm_id in (select id from groups where parent_id = ${add(me.community_id)}::bigint)`,
  farm: (add, me) => `u.farm_id = ${add(me.own_farm)}::bigint`,
};

export async function posts({ kind, filter = 'all', sermon, group, author, count = 20 }, me) {
  // 한 사람이 쓴 글은 종류를 가리지 않고 볼 수도 있다
  need((KINDS.includes(kind) || (author && !kind)) && Object.hasOwn(FILTERS, filter));
  const params = [me.id, me.groups];
  const add = (v) => `$${params.push(v)}`;
  const where = [kind ? `p.kind = ${add(kind)}` : "p.kind <> 'comm'", FILTERS[filter](add, me)];
  if (author) where.push(`p.author_id = ${add(author)}`);
  if (sermon) where.push(`p.sermon_id = ${add(id(sermon))}`);
  if (group) where.push(`p.group_id = ${add(id(group))}`);
  const n = Math.min(500, id(count));
  const rows = await db.rows(`${SELECT} and ${where.join(' and ')} order by p.created_at desc, p.id desc limit ${n + 1}`, params);
  return { posts: rows.slice(0, n), more: rows.length > n };
}

export const post = (a, me) => db.one(`${SELECT} and p.id = $3`, [me.id, me.groups, id(a.id)]);

const mustSee = async (q, postId, me) => {
  const p = await q.one(`select p.id, p.author_id from posts p where ${VISIBLE} and p.id = $3`, [me.id, me.groups, id(postId)]);
  need(p, 'gone', 404);
  return p;
};
const mustOwn = async (q, postId, me) => {
  const p = await q.one('select * from posts where id = $1 and author_id = $2 for update', [id(postId), me.id]);
  need(p && (!p.group_id || me.groups.includes(p.group_id)), 'gone', 404);
  return p;
};

// 공개 범위: all(교인 모두), community(내 공동체), farm(내 목장), me(나만).
// 목장이 없는 담당 교역자는 자기 공동체의 목장 하나를 골라 a.farm으로 보낸다
async function readAudience(q, a, old, me) {
  // 새로 고치지 않은 예전 화면은 is_private만 보낸다
  if (a.audience === undefined) return a.is_private === true ? { is_private: true, audience_id: null } : { is_private: false, audience_id: old?.audience_id ?? null };
  if (['all', 'me'].includes(a.audience)) return { is_private: a.audience === 'me', audience_id: null };
  need(['community', 'farm'].includes(a.audience));
  // 고칠 때 범위를 바꾸지 않았으면, 그사이 소속이 바뀌었어도 처음 고른 모임을 지킨다
  const pick = a.audience === 'farm' && me.is_pastor && !me.is_dept && a.farm ? id(a.farm) : null;
  if (pick && pick !== old?.audience_id) {
    need(await q.one("select 1 from groups where id = $1 and parent_id = $2 and type = 'farm' and not is_pastor", [pick, me.community_id]), 'farm_required');
    return { is_private: false, audience_id: pick };
  }
  const kept = old?.audience_id && await q.one('select id from groups where id = $1 and type = $2', [old.audience_id, a.audience]);
  const gid = kept ? kept.id : a.audience === 'community' ? me.community_id : me.own_farm;
  need(gid, 'farm_required');
  return { is_private: false, audience_id: gid };
}

// 묵상과 감사일기의 날짜. 밤 12시를 넘겨 올리는 글을 위해 어제까지만 고를 수 있다. 고르지 않으면 오늘이다
async function readDay(q, day) {
  const d = await q.one(`select ${TODAY} as today, ${TODAY} - 1 as yesterday`);
  need(day == null || [d.today, d.yesterday].includes(day), 'bad_day');
  return day ?? d.today;
}

const photosOf = (p) => (p ? [p.photo_id, ...p.more_photos].filter(Boolean) : []);

// 글에 붙일 사진 번호들. 내가 올렸고 다른 글에 쓰지 않은 사진만 붙인다
async function readPhotos(q, a, old, me) {
  // 새로 고치지 않은 예전 화면은 첫 사진(photo_id)만 보낸다. 그 화면에 보이지 않는 나머지 사진은 그대로 둔다
  const ids = a.photo_ids === undefined ? [a.photo_id, ...(old?.more_photos ?? [])].filter(Boolean) : a.photo_ids;
  need(Array.isArray(ids) && new Set(ids).size === ids.length);
  need(ids.length <= MAX_PHOTOS, 'too_many_photos');
  const had = photosOf(old);
  const added = ids.filter((x) => !had.includes(x));
  if (added.length) {
    const ok = await q.rows(`select id from photos where id = any($1::uuid[]) and owner_id = $2
      and not exists (select 1 from posts p where ${shows('photos.id')}) for update`, [added, me.id]);
    need(ok.length === added.length, 'photo_gone');
  }
  return ids;
}

export async function savePost(a, me) {
  const { result, gone } = await tx(async (q) => {
    const old = a.id ? await mustOwn(q, a.id, me) : null;
    const kind = old?.kind ?? a.kind;
    need(KINDS.includes(kind));
    const photos = await readPhotos(q, a, old, me);
    const f = {
      title: text(a.title), ref: text(a.ref), body: text(a.body), place: text(a.place), contact: text(a.contact),
      items: (Array.isArray(a.items) ? a.items : []).map(text).filter(Boolean),
      photo_id: photos[0] ?? null,
      more_photos: photos.slice(1),
      ...(['morning', 'thanks'].includes(kind) && await readAudience(q, a, old, me)),
    };
    need(kind !== 'comm' || f.body || f.photo_id);
    Object.assign(f, await dress(q, me.id, old, a));
    if (old && f.sticker && !old.sticker) need(await stuck(q, old.id) < MAX_STICKERS, 'sticker_full');
    let earned = 0;
    let grown = null;
    let postId = old?.id;
    const keys = Object.keys(f);
    if (old) {
      await q.run(`update posts set ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [old.id, ...Object.values(f)]);
    } else {
      f.kind = kind;
      f.author_id = me.id;
      if (kind === 'morning') f.sermon_id = id(a.sermon);
      if (kind === 'comm') {
        f.group_id = id(a.group);
        need(me.groups.includes(f.group_id), 'not_member', 403);
      }
      if (kind in STREAK_KINDS) f.day = await readDay(q, a.day);
      const names = Object.keys(f);
      postId = (await q.one(`insert into posts (${names.join(', ')}) values (${names.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(f))).id;
      earned = await earn(q, me.id, kind, f.day);
      if (kind in STREAK_KINDS) {
        const streak = earned ? await payStreak(q, me.id, kind, f.day) : { count: (await streakOf(q, me.id, kind, f.day)).count, grew: false, bonus: 0 };
        earned += streak.bonus;
        await q.run('update posts set paid = $2 where id = $1', [postId, earned]);
        grown = { kind, streak, written: (await medalsOf(q, me.id))[kind] };
      }
    }
    const removed = photosOf(old).filter((x) => !photos.includes(x));
    if (removed.length) await q.run('delete from photos where id = any($1::uuid[])', [removed]);
    const narrowed = old && (f.is_private || f.audience_id) && !old.is_private && !old.audience_id;
    return { result: { id: postId, earned, grown }, gone: narrowed ? photosOf(old) : removed };
  });
  await purgePhotos(gone);
  return result;
}

// where에 맞는 글을 사진까지 지우고, 붙어 있던 것은 붙인 사람에게 돌려준다. 그 글로 받은 달란트는 도로 뺀다
export async function dropPosts(q, where, params) {
  await refund(q, where, params);
  const rows = await q.rows(`delete from posts p where ${where} returning photo_id, more_photos, author_id, kind, day, paid`, params);
  for (const r of rows) if (r.paid) await takeBack(q, r);
  const ids = rows.flatMap(photosOf);
  if (ids.length) await q.run('delete from photos where id = any($1::uuid[])', [ids]);
  return ids;
}

export async function deletePost(a, me) {
  const gone = await tx(async (q) => {
    const p = await mustSee(q, a.id, me);
    need(p.author_id === me.id || me.is_owner, 'forbidden', 403);
    return dropPosts(q, 'p.id = $1', [p.id]);
  });
  await purgePhotos(gone);
}

export async function setShareStatus(a, me) {
  need(['open', 'reserved', 'done'].includes(a.status));
  need(await db.run("update posts set share_status = $3 where id = $1 and author_id = $2 and kind = 'share'", [id(a.id), me.id, a.status]), 'gone', 404);
}

// 교인들이 붙인 스티커의 수
const stuck = async (q, postId) => (await q.one('select count(*) as n from post_stickers where post_id = $1', [postId])).n;

// 볼 수 있는 글이면 누구의 글에나 내 보관함의 스티커를 붙인다. 다른 사람 글이면 달란트를 조금 돌려받는다
export const stick = (a, me) => tx(async (q) => {
  need(isSticker(a.item));
  const { id: postId } = await mustSee(q, a.id, me);
  const p = await q.one('select id, author_id, sticker from posts where id = $1 for update', [postId]);
  need(p, 'gone', 404);
  need(await stuck(q, p.id) + (p.sticker ? 1 : 0) < MAX_STICKERS, 'sticker_full');
  await lock(q, me.id);
  need(await take(q, me.id, a.item), 'no_item');
  const earned = p.author_id === me.id ? 0 : await react(q, me.id, 'sticker');
  await q.run('insert into post_stickers (post_id, user_id, item, paid) values ($1, $2, $3, $4)', [p.id, me.id, a.item, earned]);
  if (p.author_id !== me.id) await q.run("insert into notifications (user_id, actor_id, post_id, kind, item) values ($1, $2, $3, 'sticker', $4)", [p.author_id, me.id, p.id, a.item]);
  return { earned };
});

// 붙인 사람과 글쓴이가 뗄 수 있고, 뗀 것은 붙인 사람의 보관함으로 돌아가며 붙여서 받은 달란트는 빠진다. sticker가 0이면 글을 쓸 때 붙인 것이다
export const unstick = (a, me) => tx(async (q) => {
  const p = await mustSee(q, a.id, me);
  const own = p.author_id === me.id;
  if (a.sticker === 0) {
    const old = own && await q.one('select sticker from posts where id = $1 for update', [p.id]);
    need(old?.sticker, 'gone', 404);
    await q.run('update posts set sticker = null where id = $1', [p.id]);
    await store(q, me.id, [old.sticker]);
    return { lost: 0 };
  }
  const s = await q.one('delete from post_stickers where id = $1 and post_id = $2 and (user_id = $3 or $4) returning user_id, item, paid', [id(a.sticker), p.id, me.id, own]);
  need(s, 'gone', 404);
  await store(q, s.user_id, [s.item]);
  await unreact(q, s.user_id, 'sticker', s.paid, STICKER_BACK);
  return { lost: s.paid };
});

// 이미 올린 글에 스티커나 카드를 붙이거나 스티커를 뗀다
export const decorate = (a, me) => tx(async (q) => {
  const p = await mustOwn(q, a.id, me);
  const next = { sticker: a.sticker === undefined ? p.sticker : a.sticker, cards: a.card ? [...p.cards, a.card] : p.cards };
  need(next.cards.length <= 6, 'too_many_cards');
  const got = await dress(q, me.id, p, next);
  need(!a.sticker || got.sticker === a.sticker, 'no_item');
  need(got.cards.length === next.cards.length, 'no_item');
  if (got.sticker && !p.sticker) need(await stuck(q, p.id) < MAX_STICKERS, 'sticker_full');
  await q.run('update posts set sticker = $2, cards = $3 where id = $1', [p.id, got.sticker, got.cards]);
});

// 다른 사람 글에 누르면 달란트를 받고, 해제하면 그만큼 도로 빠진다
export const setLike = (a, me) => tx(async (q) => {
  const p = await mustSee(q, a.id, me);
  if (!a.on) {
    const old = await q.one('delete from likes where post_id = $1 and user_id = $2 returning paid', [p.id, me.id]);
    return void (old && await unreact(q, me.id, 'like', old.paid, '좋아요 해제'));
  }
  const added = await q.run('insert into likes (post_id, user_id, paid) values ($1, $2, $3) on conflict do nothing', [p.id, me.id, p.author_id === me.id ? 0 : RULES.like.amount]);
  if (!added || p.author_id === me.id) return;
  await react(q, me.id, 'like');
  await q.run(`insert into notifications (user_id, actor_id, post_id, kind) select $1, $2, $3, 'like'
    where not exists (select 1 from notifications where post_id = $3 and actor_id = $2 and kind = 'like')`, [p.author_id, me.id, p.id]);
});

// 댓글 -------------------------------------------------------------------

export async function comments(a, me) {
  return db.rows(`select m.id, m.body, m.created_at, m.author_id = $1 as mine, m.author_id, u.name as author, u.avatar, ${AFF_NAME}
    from comments m join posts p on p.id = m.post_id join users u on u.id = m.author_id ${AFF}
    where ${VISIBLE} and p.id = $3 order by m.id`, [me.id, me.groups, id(a.id)]);
}

export const addComment = (a, me) => tx(async (q) => {
  const p = await mustSee(q, a.id, me);
  await q.run('insert into comments (post_id, author_id, body) values ($1, $2, $3)', [p.id, me.id, text(a.body)]);
  // 글쓴이에게, 그리고 같은 글에 댓글을 단 사람들에게 알린다
  await q.run(`insert into notifications (user_id, actor_id, post_id, kind)
    select $2::uuid, $3::uuid, $1::bigint, 'comment' where $2::uuid <> $3::uuid
    union all
    select distinct author_id, $3::uuid, $1::bigint, 'reply' from comments where post_id = $1 and author_id not in ($2, $3)`, [p.id, p.author_id, me.id]);
  return { earned: await earn(q, me.id, 'comment') };
});

export async function deleteComment(a, me) {
  need(await db.run('delete from comments where id = $1 and (author_id = $2 or $3)', [id(a.id), me.id, me.is_owner]), 'gone', 404);
}

// 메달을 정하는 글의 수. 나만 보기 글도 센다
export async function medalsOf(q, user) {
  const rows = await q.rows('select kind, count(*) as n from posts where author_id = $1 and kind = any($2) group by kind', [user, Object.keys(MEDAL_KINDS)]);
  return Object.fromEntries(Object.keys(MEDAL_KINDS).map((k) => [k, rows.find((r) => r.kind === k)?.n ?? 0]));
}

// 프로필: 그 사람과 메달, 그 사람이 쓴 글 가운데 내가 볼 수 있는 글의 수
export async function profile(a, me) {
  const [person, medals, rows] = await Promise.all([
    db.one(`select u.id, u.name, u.avatar, u.id = $1 as me, u.status = 'approved' as active, ${AFF_NAME} from users u ${AFF} where u.id = $2`, [me.id, a.id]),
    medalsOf(db, a.id),
    db.rows(`select p.kind, count(*) as n from posts p where ${VISIBLE} and p.author_id = $3 group by p.kind`, [me.id, me.groups, a.id]),
  ]);
  return person && { ...person, medals, counts: Object.fromEntries(rows.map((r) => [r.kind, r.n])) };
}

export async function countMine(_a, me) {
  const rows = await db.rows('select kind, count(*) as n from posts where author_id = $1 and (group_id is null or group_id = any($2::bigint[])) group by kind', [me.id, me.groups]);
  return Object.fromEntries(KINDS.map((k) => [k, rows.find((r) => r.kind === k)?.n ?? 0]));
}

// 주일설교 ------------------------------------------------------

export const boards = () => db.rows(`select id, preached_on, title, subtitle, passage, summary <> '' or scripture <> '' as has_text from sermons order by preached_on desc`);
export const sermon = (a) => db.one('select * from sermons where id = $1', [id(a.id)]);
// 오늘까지 가장 최근의 설교. 미리 등록한 설교뿐이면 그중 가장 가까운 것
export const latestSermon = () => db.one(`select * from sermons
  order by preached_on > (now() at time zone 'Asia/Seoul')::date, abs(preached_on - (now() at time zone 'Asia/Seoul')::date) limit 1`);

const SERMON = ['preached_on', 'title', 'subtitle', 'passage', 'scripture', 'summary'];
export function saveSermon(a) {
  const values = SERMON.map((k) => text(a[k]));
  need(/^\d{4}-\d\d-\d\d$/.test(values[0]));
  return a.id
    ? db.one(`update sermons set ${SERMON.map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1 returning id`, [id(a.id), ...values])
    : db.one(`insert into sermons (${SERMON.join(', ')}) values ($1, $2, $3, $4, $5, $6) returning id`, values);
}
export async function deleteSermon(a) {
  need(await db.run('delete from sermons where id = $1', [id(a.id)]), 'gone', 404);
}
