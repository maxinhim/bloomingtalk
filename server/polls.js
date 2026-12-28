import { MAX_OPTIONS, optionText, winners } from '../shared/poll.js';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { AFF, AFF_NAME } from './posts.js';
import { notify } from './push.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };
const CLOSED = '(p.closed_at is not null or coalesce(p.ends_at <= now(), false))';
const VOTERS = '(select count(distinct user_id) from poll_votes where poll_id = p.id)';

// 아직 투표하지 않은 진행 중인 투표의 수. $1은 보는 사람
export const UNVOTED = `(select count(*) from polls p where not ${CLOSED} and not exists (select 1 from poll_votes where poll_id = p.id and user_id = $1))`;
export const DUE = 'exists (select 1 from polls where not told and ends_at <= now())';

const optionsOf = (q, pollId) => q.rows(`select o.id, o.label, f.id as photo, (select count(*) from poll_votes where option_id = o.id) as n
  from poll_options o left join poll_photos f on f.option_id = o.id where o.poll_id = $1 order by o.id`, [pollId]);

// 날짜 투표는 올린 순서와 관계없이 날짜순으로 보여준다
const inOrder = (kind, options) => (kind === 'date' ? options.sort((a, b) => a.label.localeCompare(b.label)) : options);

// 진행 중인 투표를 먼저, 끝난 투표는 1위와 함께 뒤에
export async function polls(_a, me) {
  const rows = await db.rows(`select p.id, p.title, p.kind, p.is_multi, p.is_anon, p.ends_at, ${CLOSED} as closed, ${VOTERS} as voters,
      exists (select 1 from poll_votes where poll_id = p.id and user_id = $1) as voted,
      (select json_agg(json_build_object('label', o.label, 'n', (select count(*) from poll_votes where option_id = o.id)) order by o.id)
        from poll_options o where o.poll_id = p.id) as options
    from polls p order by ${CLOSED}, p.id desc limit 100`, [me.id]);
  return rows.map(({ options, ...p }) => ({ ...p, top: p.closed ? winners(inOrder(p.kind, options)).map((o) => o.label) : [] }));
}

// 익명 투표에서는 누가 무엇을 골랐는지 관리자에게도 보내지 않는다
export async function poll(a, me) {
  const p = await db.one(`select p.id, p.title, p.kind, p.is_multi, p.is_anon, p.can_add, p.ends_at, p.created_at, ${CLOSED} as closed, ${VOTERS} as voters, u.name as author
    from polls p left join users u on u.id = p.author_id where p.id = $1`, [id(a.id)]);
  need(p, 'gone', 404);
  const [options, votes] = await Promise.all([
    optionsOf(db, p.id),
    db.rows(`select v.option_id, v.user_id as id, u.name, u.avatar, ${AFF_NAME} from poll_votes v join users u on u.id = v.user_id ${AFF}
      where v.poll_id = $1 and ($2 or v.user_id = $3) order by v.created_at, u.name`, [p.id, !p.is_anon, me.id]),
  ]);
  return {
    ...p,
    options: inOrder(p.kind, options).map((o) => ({
      ...o, mine: votes.some((v) => v.option_id === o.id && v.id === me.id),
      ...(!p.is_anon && { people: votes.filter((v) => v.option_id === o.id).map(({ option_id: _, ...v }) => v) }),
    })),
  };
}

// 관리자용. 아직 투표하지 않은 교인. 익명 투표에서는 알려주지 않는다
export async function pollMissing(a) {
  const p = await db.one('select id, is_anon from polls where id = $1', [id(a.id)]);
  need(p, 'gone', 404);
  need(!p.is_anon, 'forbidden', 403);
  return db.rows(`select u.id, u.name, u.avatar, ${AFF_NAME} from users u ${AFF}
    where u.status = 'approved' and not exists (select 1 from poll_votes where poll_id = $1 and user_id = u.id) order by u.name`, [p.id]);
}

// 투표와 종료, 항목 고치기가 겹쳐도 어긋나지 않게 투표 한 줄을 잠그고 바꾼다
async function lockPoll(q, pollId) {
  const p = await q.one(`select p.*, ${CLOSED} as closed from polls p where p.id = $1 for update`, [id(pollId)]);
  need(p, 'gone', 404);
  need(!p.closed, 'poll_closed', 409);
  return p;
}

// 고른 항목으로 바꾼다. 빈 목록이면 투표를 거둔다
export async function vote(a, me) {
  need(Array.isArray(a.options) && a.options.length <= MAX_OPTIONS);
  const picked = [...new Set(a.options.map(id))];
  await tx(async (q) => {
    const p = await lockPoll(q, a.id);
    need(p.is_multi || picked.length <= 1);
    const found = await q.rows('select id from poll_options where poll_id = $1 and id = any($2::bigint[])', [p.id, picked]);
    need(found.length === picked.length, 'poll_changed', 409);
    await q.run('delete from poll_votes where poll_id = $1 and user_id = $2', [p.id, me.id]);
    if (picked.length) await q.run('insert into poll_votes (poll_id, option_id, user_id) select $1, x, $2 from unnest($3::bigint[]) x', [p.id, me.id, picked]);
  });
}

function cleanLabel(kind, v) {
  const label = text(v);
  need(label && label.length <= 60);
  if (kind === 'date') need(/^\d{4}-\d\d-\d\d$/.test(label) && new Date(`${label}T00:00:00Z`).toJSON()?.startsWith(label));
  return label;
}

export const addPollOption = (a) => tx(async (q) => {
  const p = await lockPoll(q, a.id);
  need(p.can_add, 'forbidden', 403);
  const { n } = await q.one('select count(*) as n from poll_options where poll_id = $1', [p.id]);
  need(n < MAX_OPTIONS, 'poll_full');
  return q.one('insert into poll_options (poll_id, label) values ($1, $2) returning id', [p.id, cleanLabel(p.kind, a.label)]);
});

function cleanPhoto(image) {
  need(typeof image === 'string' && image.length <= 213000, 'bad_photo');
  const bytes = Buffer.from(image, 'base64');
  need(bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff, 'bad_photo');
  return bytes;
}

// image는 새 사진(base64), null이면 사진을 뺀다. 적지 않으면 그대로 둔다
async function putPhoto(q, optionId, image) {
  if (image === undefined) return;
  await q.run('delete from poll_photos where option_id = $1', [optionId]);
  if (image) await q.run('insert into poll_photos (option_id, bytes) values ($1, $2)', [optionId, cleanPhoto(image)]);
}

// 관리자용. id가 있으면 고친다. 이미 표를 받은 항목은 이름을 바꾸거나 뺄 수 없고, 한 표라도 있으면 투표 방식도 바꿀 수 없다
export async function savePoll(a, me) {
  const title = text(a.title);
  need(title && title.length <= 60 && Array.isArray(a.options));
  need([a.is_multi, a.is_anon, a.can_add].every((v) => typeof v === 'boolean'));
  need(a.ends_at === null || (typeof a.ends_at === 'string' && !Number.isNaN(Date.parse(a.ends_at))));
  need(!a.ends_at || Date.parse(a.ends_at) > Date.now(), 'poll_end_past');
  need(a.options.length >= 2 && a.options.length <= MAX_OPTIONS, 'poll_options');
  const { saved, send } = await tx(async (q) => {
    if (!a.id) {
      need(['text', 'date'].includes(a.kind));
      const made = await q.one('insert into polls (author_id, title, kind, is_multi, is_anon, can_add, ends_at) values ($1, $2, $3, $4, $5, $6, $7) returning id',
        [me.id, title, a.kind, a.is_multi, a.is_anon, a.can_add, a.ends_at]);
      for (const o of a.options) await addOption(q, made.id, a.kind, o);
      if (!a.tell) return { saved: made };
      const rows = await q.rows(`insert into notifications (user_id, actor_id, poll_id, kind)
        select id, $1, $2, 'poll_new' from users where status = 'approved' and id <> $1 returning user_id`, [me.id, made.id]);
      return { saved: made, send: () => notify(rows.map((r) => r.user_id), { title: '새 투표가 올라왔어요', body: title, tag: `poll-${made.id}` }) };
    }
    const p = await lockPoll(q, a.id);
    const old = await optionsOf(q, p.id);
    const started = old.some((o) => o.n > 0);
    need(!started || (a.is_multi === p.is_multi && a.is_anon === p.is_anon), 'poll_voted', 409);
    const kept = new Map(a.options.filter((o) => o?.id).map((o) => [id(o.id), o]));
    need([...kept.keys()].every((key) => old.some((o) => o.id === key)), 'poll_changed', 409);
    // 먼저 빼고 나서 이름을 바꾸어, 뺀 항목과 같은 이름도 쓸 수 있게 한다
    for (const o of old) {
      if (kept.has(o.id)) continue;
      need(!o.n, 'poll_voted', 409);
      await q.run('delete from poll_options where id = $1', [o.id]);
    }
    for (const o of old) {
      const next = kept.get(o.id);
      if (!next) continue;
      const label = cleanLabel(p.kind, next.label);
      if (label !== o.label) {
        need(!o.n, 'poll_voted', 409);
        await q.run('update poll_options set label = $2 where id = $1', [o.id, label]);
      }
      await putPhoto(q, o.id, next.image);
    }
    for (const o of a.options) if (!o?.id) await addOption(q, p.id, p.kind, o);
    await q.run('update polls set title = $2, is_multi = $3, is_anon = $4, can_add = $5, ends_at = $6 where id = $1', [p.id, title, a.is_multi, a.is_anon, a.can_add, a.ends_at]);
    return { saved: { id: p.id } };
  });
  send?.();
  return saved;
}

async function addOption(q, pollId, kind, o) {
  const made = await q.one('insert into poll_options (poll_id, label) values ($1, $2) returning id', [pollId, cleanLabel(kind, o?.label)]);
  await putPhoto(q, made.id, o.image ?? undefined);
}

// 끝난 것을 투표한 사람과 올린 사람에게 알린다. actor는 끝낸 사람이고, 시간이 되어 끝났으면 올린 사람이다
async function tellEnd(q, p, actor) {
  const best = winners(inOrder(p.kind, await optionsOf(q, p.id))).map((o) => optionText(p.kind, o.label));
  const words = best.length ? `투표가 끝났어요. 1위는 ${best.length > 1 ? `${best[0]} 외 ${best.length - 1}개` : best[0]}` : '투표가 끝났어요';
  const users = (await q.rows(`select user_id from poll_votes where poll_id = $1 union select id from users where id = $2`, [p.id, p.author_id]))
    .map((r) => r.user_id).filter((user) => user !== actor || !p.closed_at);
  if (actor) {
    await q.run(`insert into notifications (user_id, actor_id, poll_id, kind, item) select x, $1, $2, 'poll_end', $3 from unnest($4::uuid[]) x`, [actor, p.id, words, users]);
  }
  return () => users.length && notify(users, { title: p.title, body: words, tag: `poll-${p.id}` });
}

export async function closePoll(a, me) {
  const send = await tx(async (q) => {
    const p = await lockPoll(q, a.id);
    const closed = await q.one('update polls set closed_at = now(), told = true where id = $1 returning *', [p.id]);
    return tellEnd(q, closed, me.id);
  });
  send();
}

// 정한 시간이 되어 끝난 투표를 알린다. 따로 도는 시계가 없어, 누군가 앱을 쓰고 있을 때 한 번만 알린다
export async function tellDue() {
  const sends = await tx(async (q) => {
    const list = [];
    for (const p of await q.rows('update polls set told = true where not told and ends_at <= now() returning *')) list.push(await tellEnd(q, p, p.author_id));
    return list;
  });
  sends.forEach((send) => send());
}

export async function deletePoll(a) {
  need(await db.run('delete from polls where id = $1', [id(a.id)]), 'gone', 404);
}
