import { dangerouslyDeleteByTag } from '@vercel/functions';
import { db, readPhoto } from './db.js';
import { need } from './fail.js';

const MAX = 3 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function uploadPhoto(request, me) {
  const bytes = Buffer.from(await request.arrayBuffer());
  need(bytes.length > 3 && bytes.length <= MAX && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff, 'bad_photo');
  // 올리다 만 사진이 쌓이지 않게 하루 지난 것은 치운다
  await db.run(`delete from photos where owner_id = $1 and created_at < now() - interval '1 day'
    and not exists (select 1 from posts where photo_id = photos.id)`, [me.id]);
  return db.one('insert into photos (owner_id, bytes) values ($1, $2) returning id', [me.id, bytes]);
}

// 모두에게 공개된 글의 사진은 짐작할 수 없는 주소로 CDN에 저장해 무료 전송량을 아낀다.
// 공개 범위를 좁힌 글과 모임 글의 사진은 볼 수 있는 사람인지 매번 확인한다.
export async function sendPhoto(id, getUser) {
  need(UUID.test(id ?? ''), 'gone', 404);
  const p = await db.one('select author_id, is_private, group_id, audience_id from posts where photo_id = $1', [id]);
  need(p, 'gone', 404);
  const open = !p.is_private && !p.group_id && !p.audience_id;
  if (!open) {
    const me = await getUser();
    const mine = !p.group_id && p.author_id === me?.id;
    need(me?.status === 'approved' && (mine || (!p.is_private && me.groups.includes(p.group_id ?? p.audience_id))), 'gone', 404);
  }
  const bytes = await readPhoto(id);
  need(bytes, 'gone', 404);
  return new Response(bytes, {
    headers: {
      'content-type': 'image/jpeg',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=31536000, immutable',
      ...(open && { 'vercel-cdn-cache-control': 'max-age=31536000', 'vercel-cache-tag': `photo-${id}` }),
    },
  });
}

// 지우거나 공개 범위를 좁힌 사진을 CDN에서도 없앤다
export async function purgePhotos(ids) {
  if (!ids.length || !process.env.VERCEL) return;
  await dangerouslyDeleteByTag(ids.map((id) => `photo-${id}`)).catch((e) => console.error('purge', e.message));
}
