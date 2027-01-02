import { dangerouslyDeleteByTag, getCache, waitUntil } from '@vercel/functions';
import { db, readPhoto, tx } from './db.js';
import { need } from './fail.js';

// 그 사진이 붙은 글(p)인지. 첫 사진은 photo_id에, 나머지는 more_photos에 있다
export const shows = (photo) => `(p.photo_id = ${photo} or p.more_photos @> array[${photo}]::uuid[])`;

const MAX = 3 * 1024 * 1024;
const tagOf = (id) => `photo-${id}`;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function uploadPhoto(request, me) {
  const bytes = Buffer.from(await request.arrayBuffer());
  need(bytes.length > 3 && bytes.length <= MAX && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff, 'bad_photo');
  // 올리다 만 사진이 쌓이지 않게 하루 지난 것은 치운다
  await db.run(`delete from photos where owner_id = $1 and created_at < now() - interval '1 day'
    and not exists (select 1 from posts p where ${shows('photos.id')})`, [me.id]);
  return db.one('insert into photos (owner_id, bytes) values ($1, $2) returning id', [me.id, bytes]);
}

// 프로필 사진은 작은 JPEG를 글자(base64)로 받아 바꾼다. 없으면 지운다. 치워야 할 옛 사진 번호를 돌려준다
export async function putAvatar(q, userId, image) {
  const old = await q.rows('delete from avatars where owner_id = $1 returning id', [userId]);
  if (image) {
    need(typeof image === 'string' && image.length < 270000, 'bad_photo');
    const bytes = Buffer.from(image, 'base64');
    need(bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff, 'bad_photo');
    const { id } = await q.one('insert into avatars (owner_id, bytes) values ($1, $2) returning id', [userId, bytes]);
    await q.run('update users set avatar = $2 where id = $1', [userId, id]);
  }
  return old.map((a) => a.id);
}

export async function setAvatar({ image }, me) {
  await purgePhotos(await tx((q) => putAvatar(q, me.id, image)));
}

export async function sendAvatar(id) {
  need(UUID.test(id ?? ''), 'gone', 404);
  return jpeg(id, await boxed(id, 'avatars'), true);
}

// 투표 항목의 사진. 가입한 사람만 볼 수 있다
export async function sendPollPhoto(id, getUser) {
  need(UUID.test(id ?? '') && (await getUser())?.status === 'approved', 'gone', 404);
  return jpeg(id, await readPhoto(id, 'poll_photos'), false);
}

// CDN에 저장한 사진은 새로 배포할 때마다 지워진다. 그때마다 데이터베이스에서 다시 읽으면 무료 전송량을 금세 쓰므로, 배포해도 남는 Vercel의 Runtime Cache에도 둔다.
// 누구나 볼 수 있는 곳이 아니며, 볼 수 있는 사람인지는 부르는 쪽이 확인한다. 한 칸은 2MB까지다
async function boxed(id, table) {
  if (!process.env.VERCEL) return readPhoto(id, table);
  const box = getCache(), key = tagOf(id);
  const had = await box.get(key).catch(() => null);
  if (typeof had === 'string') return had;
  const data = await readPhoto(id, table);
  if (data && data.length < 1900000) waitUntil(box.set(key, data, { ttl: 30 * 86400, tags: [key] }).catch((e) => console.error('photo box', e.message)));
  return data;
}

function jpeg(id, data, open) {
  need(data, 'gone', 404);
  return new Response(Buffer.from(data, 'base64'), {
    headers: {
      'content-type': 'image/jpeg',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=31536000, immutable',
      ...(open && { 'vercel-cdn-cache-control': 'max-age=31536000', 'vercel-cache-tag': tagOf(id) }),
    },
  });
}

// 모두에게 공개된 글의 사진은 짐작할 수 없는 주소로 CDN에 저장해 무료 전송량을 아낀다.
// 공개 범위를 좁힌 글과 모임 글의 사진은 볼 수 있는 사람인지 매번 확인한다.
export async function sendPhoto(id, getUser) {
  need(UUID.test(id ?? ''), 'gone', 404);
  const p = await db.one(`select author_id, is_private, group_id, audience_id from posts p where ${shows('$1::uuid')}`, [id]);
  need(p, 'gone', 404);
  const open = !p.is_private && !p.group_id && !p.audience_id;
  if (!open) {
    const me = await getUser();
    const mine = !p.group_id && p.author_id === me?.id;
    need(me?.status === 'approved' && (mine || (!p.is_private && me.groups.includes(p.group_id ?? p.audience_id))), 'gone', 404);
  }
  return jpeg(id, await boxed(id, 'photos'), open);
}

// 지우거나 공개 범위를 좁힌 사진을 CDN과 Runtime Cache에서도 없앤다
export async function purgePhotos(ids) {
  if (!ids.length || !process.env.VERCEL) return;
  // 사진이 많은 사람을 지울 때도 한 요청이 커지지 않게 나눠 보낸다
  for (let i = 0; i < ids.length; i += 16) {
    await dangerouslyDeleteByTag(ids.slice(i, i + 16).map(tagOf)).catch((e) => console.error('purge', e.message));
  }
}
