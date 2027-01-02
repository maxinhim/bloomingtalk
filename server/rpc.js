import * as auth from './auth.js';
import { db, hasDatabase, tx } from './db.js';
import { deal, dealChat, openDeal, sayDeal } from './deals.js';
import { direct, inbox, person, NEWEST, sayDirect, UNREAD } from './direct.js';
import { Fail, need } from './fail.js';
import { catchFish, crownFish, FISH_DUE, fishKing } from './fish.js';
import * as forest from './forest.js';
import * as groups from './groups.js';
import * as notices from './notices.js';
import * as polls from './polls.js';
import * as posts from './posts.js';
import { setAvatar } from './photo.js';
import { dropPush, pushKey, savePush } from './push.js';
import * as rides from './rides.js';
import { LOG_PAGE, RULES } from '../shared/talent.js';
import { streakOf, TODAY } from './wallet.js';

const me = (_a, user) => user && { id: user.id, name: user.name, avatar: user.avatar, status: user.status, is_admin: user.is_admin, is_owner: user.is_owner, farm_id: user.farm_id, is_pastor: !!user.is_pastor, is_dept: !!user.is_dept, pastor_title: user.pastor_title, community_id: user.community_id, aff: user.aff, groups: user.groups };

// 스티커와 선물은 없앴다. 전에 온 알림은 남아 있어도 보여주지 않는다
const SHOWN = "n.kind not in ('sticker', 'gift')";

const ALERT = `select n.id, n.kind, n.item, n.is_read, n.created_at, n.actor_id, n.post_id, n.group_id, n.ride_id, r.title as ride, n.poll_id, v.title as poll, a.name as actor, a.avatar, p.kind as post_kind, g.name as group_name
    from notifications n join users a on a.id = n.actor_id left join posts p on p.id = n.post_id left join groups g on g.id = n.group_id left join rides r on r.id = n.ride_id left join polls v on v.id = n.poll_id
    where n.user_id = $1 and ${SHOWN} and (p.id is null or ${posts.VISIBLE})`;

// 머리글의 숫자들: 안 읽은 활동과 메시지, 가진 달란트와 달란트함을 연 뒤에 받은 것이 있는지, 아직 알리지 않은 나눔 달란트, 승인 대기(대표 관리자), 차량 배정을 기다리는 인원(관리자), 아직 하지 않은 투표, 아직 보지 않은 새 광고가 있는지. forest_news는 말씀의숲 안내 창을 띄울 때인지, farm_news는 새 목장을 고르라는 창을 띄울 때면 그 해.
// news는 아직 보지 않은 것 가운데 종류마다 가장 나중 것 하나다
async function badges(_a, u) {
  const { activity, room, direct: talk, deal: item, due, fish_due, ...counts } = await db.one(`select talent, coalesce(talent_at > talent_seen, false) as talent_new, gift_new,
    (select count(*) from notifications n where user_id = $1 and not is_read and ${SHOWN}) as unread, ${UNREAD} as messages,
    case when $3 then (select count(*) from users where status = 'pending') else 0 end as pending,
    case when $4 then (select coalesce(sum(a.people), 0) from ride_asks a join rides r on r.id = a.ride_id
      where a.stop is null and r.day >= (now() at time zone 'Asia/Seoul')::date) else 0 end as waiting,
    (select is_open and news_until > now() from forest_settings) as forest_news,
    (select year from farm_news where until > now() and coalesce(users.farm_at < since, true)) as farm_news,
    ${polls.UNVOTED} as polls, ${notices.NEW} as notice_new, ${polls.DUE} as due, ${FISH_DUE} as fish_due,
    (select row_to_json(x) from (${ALERT} and not n.is_read order by n.id desc limit 1) x) as activity,
    ${NEWEST}
  from users where id = $1`, [u.id, u.groups, u.is_owner, u.is_admin]);
  if (due) await polls.tellDue().catch((e) => console.error('poll', e.message));
  if (fish_due) await crownFish().catch((e) => console.error('fish', e.message));
  return { ...counts, news: { activity, room, direct: talk, deal: item } };
}

async function alerts(_a, u) {
  const rows = await db.rows(`${ALERT} order by n.id desc limit 50`, [u.id, u.groups]);
  await db.run('update notifications set is_read = true where user_id = $1 and not is_read', [u.id]);
  return rows;
}

// 달란트 내역을 새것부터. 하루에 여러 번 받거나 쓰는 것(댓글, 말씀의숲 등)은 날마다 한 줄로 합쳐 times에 횟수(도로 빠진 것은 뺀다)를 적고, 받았다가 도로 빠져 0이 된 줄은 뺀다.
// filter가 in이면 받은 것만, out이면 쓴 것만, before가 있으면 그보다 앞의 것
const OFTEN = [...Object.keys(RULES).filter((r) => RULES[r].daily !== 1), 'sticker', 'forest']; // sticker는 없애기 전의 내역
const UNITS = Object.entries(RULES).filter(([, r]) => r.given).map(([rule, r]) => `when '${rule}' then amount / ${r.amount}`).join(' '); // 하루치를 한 줄에 더해 적는 것은 개수로 횟수를 센다
const talentLog = ({ filter, before }, u) => db.rows(`select max(id) as id, rule, coalesce(max(note) filter (where amount > 0), max(note)) as note, sum(amount) as amount, max(created_at) as created_at,
    sum(case rule ${UNITS} else sign(amount) end)::int as times
  from ledger where user_id = $1
  group by rule, case when rule = any($4) then day::text else id::text end
  having ($2::bigint is null or max(id) < $2) and case $3 when 'in' then sum(amount) > 0 when 'out' then sum(amount) < 0 else sum(amount) <> 0 end
  order by 1 desc limit ${LOG_PAGE}`, [u.id, Number.isSafeInteger(before) ? before : null, filter ?? 'all', OFTEN]);

// 내 달란트함을 연다. seen은 지난번에 연 때라서, 그 뒤에 받은 것이 새로 받은 것이다
async function talentBox(_a, u) {
  const log = await talentLog({}, u);
  const { seen } = await db.one(`with old as (select talent_seen from users where id = $1 for update)
    update users set talent_seen = now(), gift_new = 0 from old where id = $1 returning old.talent_seen as seen`, [u.id]);
  return { log, seen };
}

// 아직 알리지 않은 나눔 달란트를 꺼낸다. 여러 기기를 써도 한 번만 알린다
const takeGift = (_a, u) => db.one(`with old as (select gift_new from users where id = $1 for update)
  update users set gift_new = 0 from old where id = $1 returning old.gift_new as amount`, [u.id]);

async function talent(_a, u) {
  const [{ talent: total }, done, { earned }, morning, thanks] = await Promise.all([
    db.one('select talent from users where id = $1', [u.id]),
    db.rows(`select rule, sum(sign(amount))::int as n from ledger where user_id = $1 and rule is not null and day = ${TODAY} group by rule`, [u.id]),
    db.one(`select coalesce(sum(amount), 0) as earned from ledger where user_id = $1 and rule <> 'forest' and day = ${TODAY}`, [u.id]),
    streakOf(db, u.id, 'morning'), streakOf(db, u.id, 'thanks'),
  ]);
  // 내역은 달란트함으로 옮겼다. 새로 고치지 않은 예전 화면이 멈추지 않게 빈 채로 보낸다
  return { talent: total, log: [], earned, streak: { morning, thanks }, today: Object.fromEntries(Object.keys(RULES).map((r) => [r, done.find((d) => d.rule === r)?.n ?? 0])) };
}

async function streak(_a, u) {
  const [morning, thanks, medals] = await Promise.all([streakOf(db, u.id, 'morning'), streakOf(db, u.id, 'thanks'), posts.medalsOf(db, u.id)]);
  return { morning, thanks, medals };
}

// 누구나 / 로그인한 사람 / 승인된 교인 / 관리자 / 대표 관리자
const OPEN = { me, org: groups.org, joinInfo: auth.joinInfo };
const ACCOUNT = { signup: auth.signup, login: auth.login, logout: auth.logout };
const MEMBER = {
  badges, alerts, talent, talentLog, talentBox, takeGift, streak, changePassword: auth.changePassword,
  posts: posts.posts, post: posts.post, savePost: posts.savePost, deletePost: posts.deletePost, setShareStatus: posts.setShareStatus,
  setLike: posts.setLike, comments: posts.comments, addComment: posts.addComment, deleteComment: posts.deleteComment,
  profile: posts.profile, boards: posts.boards, sermon: posts.sermon, latestSermon: posts.latestSermon,
  groups: groups.groups, people: groups.people, circle: groups.circle, saveClub: groups.saveClub, deleteClub: groups.deleteClub,
  applyClub: groups.applyClub, leaveClub: groups.leaveClub, answerClub: groups.answerClub, chat: groups.chat, say: groups.say, saveMe: groups.saveMe, chooseFarm: auth.chooseFarm, setAvatar,
  inbox, person, direct, sayDirect, openDeal, deal, dealChat, sayDeal, pushKey, savePush, dropPush, notice: notices.notice,
  rides: rides.rides, ride: rides.ride, askRide: rides.askRide, dropRideAsk: rides.dropRideAsk, drive: rides.drive, dropDrive: rides.dropDrive,
  polls: polls.polls, poll: polls.poll, vote: polls.vote, addPollOption: polls.addPollOption,
  forest: forest.forest, saveForest: forest.saveForest, visitForest: forest.visitForest, forestPeople: forest.forestPeople, forestOnline: forest.forestOnline, waterForest: forest.waterForest, forestDoor: forest.forestDoor, forestHere: forest.forestHere,
  forestGifts: forest.forestGifts, feedForestFire: forest.feedForestFire, giveForestItem: forest.giveForestItem, buyForestBait: forest.buyForestBait, catchFish, fishKing,
  addForestNote: forest.addForestNote, readForestNotes: forest.readForestNotes, thankForestNote: forest.thankForestNote, deleteForestNote: forest.deleteForestNote,
};
const ADMIN = {
  saveNotice: notices.saveNotice,
  saveRide: rides.saveRide, setRideOpen: rides.setRideOpen, deleteRide: rides.deleteRide, savePlan: rides.savePlan, seatAsk: rides.seatAsk, oldPlans: rides.oldPlans, rideBook: rides.rideBook, dropRideBook: rides.dropRideBook,
  savePoll: polls.savePoll, closePoll: polls.closePoll, deletePoll: polls.deletePoll, pollMissing: polls.pollMissing,
  saveSermon: posts.saveSermon, deleteSermon: posts.deleteSermon, saveOrg: groups.saveOrg, deleteOrg: groups.deleteOrg, importData: groups.importData, newFarms: groups.newFarms,
  members: groups.members, moveMember: groups.moveMember,
};

const OWNER = { openForest: forest.openForest, setAdmin: groups.setAdmin, setPastor: groups.setPastor, setMemberStatus: groups.setMemberStatus, deleteMember: groups.deleteMember, resetPassword: auth.resetPassword, joinCode: auth.joinCode, saveJoinCode: auth.saveJoinCode };

async function call(name, args, ctx) {
  if (Object.hasOwn(OPEN, name)) return OPEN[name](args, ctx.user, ctx);
  if (Object.hasOwn(ACCOUNT, name)) return ACCOUNT[name](args, ctx);
  need(ctx.user, 'signed_out', 401);
  need(ctx.user.status === 'approved', 'forbidden', 403);
  if (Object.hasOwn(MEMBER, name)) return MEMBER[name](args, ctx.user, ctx);
  if (Object.hasOwn(OWNER, name)) {
    need(ctx.user.is_owner, 'forbidden', 403);
    return OWNER[name](args, ctx.user, ctx);
  }
  need(Object.hasOwn(ADMIN, name), 'invalid');
  need(ctx.user.is_admin, 'forbidden', 403);
  return ADMIN[name](args, ctx.user, ctx);
}

// 데이터베이스가 막은 것을 안내할 수 있는 실패로 바꾼다
function explain(e) {
  if (e instanceof Fail) return e.code;
  if (['23514', '22P02', '23502', '22001', '22007', '22008', '22021', '22003'].includes(e.code)) return 'invalid';
  if (e.code === '23505') return 'duplicate';
  if (e.code === '23503') return 'in_use';
  if (e.code === '42P01') return 'no_db';
  if (e.code === '53000' || e.code === 'XX000') return 'db_limit';
  console.error(e);
  return 'server';
}

export const sameOrigin = (request) => {
  const origin = request.headers.get('origin');
  return !origin || (URL.canParse(origin) && new URL(origin).host === request.headers.get('host'));
};

// 요청 하나에 [이름, 인자]를 여러 개 담아 보내면 결과도 순서대로 돌려준다
export async function handleRpc(request) {
  const reply = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
  if (!hasDatabase()) return reply({ error: 'no_db' }, 503);
  if (!sameOrigin(request) || !request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'forbidden' }, 403);
  const calls = await request.json().catch(() => null);
  if (!Array.isArray(calls) || !calls.length || calls.length > 12) return reply({ error: 'invalid' }, 400);

  const ctx = { ip: request.headers.get('x-real-ip') ?? 'local', token: auth.readToken(request) };
  try {
    ctx.user = await auth.currentUser(ctx.token);
  } catch (e) {
    return reply({ error: explain(e) }, 503);
  }
  const run = async (c) => {
    try {
      need(Array.isArray(c) && typeof c[0] === 'string');
      return { ok: (await call(c[0], c[1] && typeof c[1] === 'object' ? c[1] : {}, ctx)) ?? null };
    } catch (e) {
      return { error: explain(e) };
    }
  };
  // 머리글의 숫자는 함께 온 요청이 읽음으로 바꾼 것까지 세도록 맨 나중에 센다
  const results = [];
  const part = (late) => Promise.all(calls.map(async (c, i) => {
    if ((c?.[0] === 'badges') === late) results[i] = await run(c);
  }));
  await part(false);
  await part(true);
  return reply(results, 200, ctx.cookie ? { 'set-cookie': ctx.cookie } : {});
}
