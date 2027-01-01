import { createHash } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import * as webpush from 'web-push';
import { db } from './db.js';
import { need } from './fail.js';

// 브라우저 회사의 알림 서버로만 보낸다
const HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/;
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

let key;
async function loadKey() {
  if (key) return key;
  const read = () => db.one('select public, private from push_key');
  let found = await read();
  if (!found) {
    const made = webpush.generateVAPIDKeys();
    await db.run('insert into push_key (public, private) values ($1, $2) on conflict do nothing', [made.publicKey, made.privateKey]);
    found = await read();
  }
  key = found;
  return key;
}

export const pushKey = async () => (await loadKey()).public;

export async function savePush({ endpoint, p256dh, auth }, me, ctx) {
  need(typeof endpoint === 'string' && URL.canParse(endpoint));
  const url = new URL(endpoint);
  need(url.protocol === 'https:' && !url.port && HOSTS.test(url.hostname));
  need([p256dh, auth].every((v) => typeof v === 'string' && /^[\w-]+$/.test(v)));
  await db.run(`insert into push_devices (endpoint, user_id, session_hash, p256dh, auth) values ($1, $2, $3, $4, $5)
    on conflict (endpoint) do update set user_id = excluded.user_id, session_hash = excluded.session_hash, p256dh = excluded.p256dh, auth = excluded.auth`,
  [endpoint, me.id, createHash('sha256').update(ctx.token).digest('hex'), p256dh, auth]);
}

export async function dropPush({ endpoint }, me) {
  await db.run('delete from push_devices where endpoint = $1 and user_id = $2', [endpoint, me.id]);
}

// message는 모두에게 같은 알림이거나, 받는 사람의 번호로 알림을 만드는 함수
async function send(userIds, message) {
  const devices = await db.rows(`select d.user_id, d.endpoint, d.p256dh, d.auth from push_devices d join sessions s on s.token_hash = d.session_hash
    join users u on u.id = d.user_id where d.user_id = any($1::uuid[]) and s.expires_at > now() and u.status = 'approved'`, [userIds]);
  if (!devices.length) return;
  const { public: publicKey, private: privateKey } = await loadKey();
  const options = {
    vapidDetails: { subject: `https://${host ?? 'localhost'}`, publicKey, privateKey }, TTL: 24 * 3600, urgency: 'high', timeout: 8000,
  };
  const gone = [];
  await Promise.all(devices.map(({ user_id, endpoint, p256dh, auth }) => webpush
    .sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(typeof message === 'function' ? message(user_id) : message), options)
    .catch((e) => {
      if ([404, 410].includes(e.statusCode)) gone.push(endpoint);
      else console.error('push', new URL(endpoint).hostname, e.statusCode ?? e.message);
    })));
  if (gone.length) await db.run('delete from push_devices where endpoint = any($1::text[])', [gone]);
}

// 답을 먼저 보내고 알림은 뒤이어 보낸다. 알림이 실패해도 대화는 그대로 간다
export const notify = (userIds, message) => waitUntil(send(userIds, message).catch((e) => console.error('push', e.message)));
