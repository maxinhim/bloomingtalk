import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { putAvatar } from './photo.js';
import { AFF, AFF_NAME } from './posts.js';

const COOKIE = '__Host-sid';
const DAYS = 365;
const derive = promisify(scrypt);
const sha = (text) => createHash('sha256').update(text).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await derive(password, salt, 32)).toString('base64')}`;
}

async function matches(password, stored) {
  const [salt, hash] = stored.split(':').map((x) => Buffer.from(x, 'base64'));
  return timingSafeEqual(await derive(password, salt, 32), hash);
}
// 없는 이메일도 같은 시간이 걸리게 해서 가입 여부를 짐작할 수 없게 한다
const nobody = hashPassword(randomBytes(16).toString('hex'));

const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export const readToken = (request) => request.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`))?.[1];

async function open(q, userId) {
  const token = randomBytes(32).toString('base64url');
  await q.run(`insert into sessions values ($1, $2, now() + interval '${DAYS} days')`, [sha(token), userId]);
  return cookie(token, DAYS * 86400);
}

const USER = `select u.id, u.name, u.status, u.is_admin, u.is_owner, u.avatar, u.farm_id, f.is_pastor, f.is_dept, u.pastor_title, f.parent_id as community_id,
    ${AFF_NAME},
    array(select m.group_id from members m where m.user_id = u.id and m.status = 'in') as clubs
  from users u ${AFF}`;

export async function currentUser(token) {
  if (!token) return null;
  const user = await db.one(`${USER} join sessions s on s.user_id = u.id where s.token_hash = $1 and s.expires_at > now()`, [sha(token)]);
  if (!user) return null;
  user.clubs = user.clubs.map(Number);
  // 담당 교역자와 교육부서는 목장 모임 없이 공동체 모임에만 들어간다
  user.own_farm = user.is_pastor || user.is_dept ? null : user.farm_id;
  user.groups = [user.own_farm, user.community_id, ...user.clubs].filter(Boolean);
  return user;
}

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const goodPassword = (v) => typeof v === 'string' && v.length >= 8 && v.length <= 200;

// 짧은 시간에 너무 많이 시도하면 막는다
async function limit(key, max, minutes) {
  await db.run("delete from attempts where at < now() - interval '1 day'");
  await db.run('insert into attempts (key) values ($1)', [key]);
  const { n } = await db.one('select count(*) as n from attempts where key = $1 and at > now() - make_interval(mins => $2)', [key, minutes]);
  need(n <= max, 'too_many', 429);
}

// 교육부서의 교역자 자리는 여기서 고를 수 없다. 대표 관리자가 setPastor로만 지정한다
async function checkFarm(q, farm) {
  need(Number.isSafeInteger(farm) && await q.one("select 1 from groups where id = $1 and type = 'farm' and not is_old and not (is_dept and is_pastor)", [farm]), 'farm_required');
}

// 새로 들어온 모임의 지난 대화는 읽은 것으로 친다
export const startReading = (q, user, groupIds) => q.run(
  `insert into reads (group_id, user_id, last_id)
   select g, $2, coalesce((select max(id) from messages where group_id = g), 0) from unnest($1::bigint[]) g
   on conflict (group_id, user_id) do update set last_id = excluded.last_id`, [groupIds, user]);

export async function setFarm(q, user, farm) {
  const old = await q.one('select farm_id from users where id = $1 for update', [user]);
  need(old, 'gone', 404);
  if (old.farm_id === farm) return;
  await checkFarm(q, farm);
  await placeUser(q, user, old, farm);
}

// 새해 목장을 고른다. 쓰던 목장을 그대로 골라도 고른 것으로 치지만, 명단에서 빠진 목장은 안 된다
export const chooseFarm = (a, me) => tx(async (q) => {
  await setFarm(q, me.id, a.farm);
  need(await q.run('update users u set farm_at = now() from groups g where u.id = $1 and g.id = u.farm_id and not g.is_old', [me.id]), 'farm_required');
});

// 소속을 옮기고, 새로 들어간 모임의 지난 대화를 읽은 것으로 친다. old는 옮기기 전의 farm_id를 가진 행
export async function placeUser(q, user, old, farm) {
  await q.run('update users set farm_id = $2, farm_at = now() where id = $1', [user, farm]);
  const { parent_id } = await q.one('select parent_id from groups where id = $1', [farm]);
  const before = old.farm_id && await q.one('select parent_id from groups where id = $1', [old.farm_id]);
  await startReading(q, user, before?.parent_id === parent_id ? [farm] : [farm, parent_id]);
}

// 가입 코드 ---------------------------------------------------------------

// 가입 화면에는 코드가 필요한지만 알려준다
export const joinInfo = async () => ({ code: (await db.one('select is_on from join_code')).is_on });
// 대표 관리자만 부를 수 있다
export const joinCode = () => db.one('select code, is_on from join_code');
export async function saveJoinCode(a) {
  const code = text(a.code);
  need(typeof a.on === 'boolean' && (code ? code.length >= 4 && code.length <= 20 : !a.on), 'bad_code_form');
  await db.run('update join_code set code = $1, is_on = $2', [code, a.on]);
}

// 코드를 켰을 때만 확인한다. 대소문자는 가리지 않고, 한 곳에서 여러 번 틀리면 막는다
async function checkCode(code, ctx) {
  const set = await joinCode();
  if (!set.is_on) return;
  const key = `code:${ctx.ip}`;
  const { n } = await db.one("select count(*) as n from attempts where key = $1 and at > now() - interval '15 minutes'", [key]);
  need(n < 30, 'too_many', 429);
  if (text(code).toLowerCase() === set.code.toLowerCase()) return;
  await db.run('insert into attempts (key) values ($1)', [key]);
  need(false, 'bad_code');
}

export async function signup({ email, password, name, farm, avatar, code }, ctx) {
  email = text(email).toLowerCase();
  name = text(name);
  need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200, 'bad_email');
  need(goodPassword(password), 'weak_password');
  need(name && name.length <= 20, 'invalid');
  await limit(`join:${ctx.ip}`, 200, 60);
  await checkCode(code, ctx);
  const hash = await hashPassword(password);
  ctx.cookie = await tx(async (q) => {
    await q.run("select pg_advisory_xact_lock(hashtext('signup'))");
    need(!await q.one('select 1 from users where email = $1', [email]), 'email_exists', 409);
    // 앱을 연 뒤 가장 먼저 가입한 사람이 대표 관리자가 된다
    const first = !await q.one('select 1 from users limit 1');
    const hasOrg = await q.one("select 1 from groups where type = 'farm' limit 1");
    const user = await q.one("insert into users (email, password_hash, name, status, is_admin, is_owner) values ($1, $2, $3, 'approved', $4, $4) returning id",
      [email, hash, name, first]);
    if (hasOrg) await setFarm(q, user.id, farm);
    if (avatar) await putAvatar(q, user.id, avatar);
    return open(q, user.id);
  });
}

export async function login({ email, password }, ctx) {
  email = text(email).toLowerCase();
  need(email && typeof password === 'string' && password.length <= 200, 'bad_login', 401);
  const key = `login:${sha(`${email} ${ctx.ip}`)}`;
  await limit(key, 10, 15);
  await limit(`login:${ctx.ip}`, 300, 15);
  const user = await db.one('select id, password_hash from users where email = $1', [email]);
  need(await matches(password, user?.password_hash ?? await nobody) && user, 'bad_login', 401);
  await db.run('delete from attempts where key = $1', [key]);
  await db.run('delete from sessions where expires_at < now()');
  ctx.cookie = await open(db, user.id);
}

export async function logout(_args, ctx) {
  if (ctx.token) await db.run('delete from sessions where token_hash = $1', [sha(ctx.token)]);
  ctx.cookie = cookie('', 0);
}

export async function changePassword({ current, next }, me, ctx) {
  need(goodPassword(next), 'weak_password');
  need(typeof current === 'string' && current.length <= 200, 'bad_password');
  await limit(`change:${me.id}`, 10, 15);
  const { password_hash } = await db.one('select password_hash from users where id = $1', [me.id]);
  need(await matches(current, password_hash), 'bad_password');
  await db.run('update users set password_hash = $2 where id = $1', [me.id, await hashPassword(next)]);
  await db.run('delete from sessions where user_id = $1 and token_hash <> $2', [me.id, sha(ctx.token)]);
}

// 대표 관리자가 새 임시 비밀번호를 만들어 본인에게 알려준다. 전에 로그인한 기기는 모두 로그아웃된다
export async function resetPassword({ id }) {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const password = Array.from({ length: 10 }, () => letters[randomInt(letters.length)]).join('');
  const hash = await hashPassword(password);
  need(await db.run('update users set password_hash = $2 where id = $1 and not is_owner', [id, hash]), 'gone', 404);
  await db.run('delete from sessions where user_id = $1', [id]);
  return { password };
}
