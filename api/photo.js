import { currentUser, readToken } from '../server/auth.js';
import { need } from '../server/fail.js';
import { sendAvatar, sendPhoto, sendPollPhoto, uploadPhoto } from '../server/photo.js';
import { sameOrigin } from '../server/rpc.js';

const user = (request) => currentUser(readToken(request));

const guard = (work) => async (request) => {
  try {
    return await work(request);
  } catch (e) {
    if (!e.status) console.error(e);
    return Response.json({ error: e.status ? e.code : 'server' }, { status: e.status ?? 500, headers: { 'cache-control': 'no-store' } });
  }
};

export const GET = guard((request) => {
  const query = new URL(request.url, 'http://x').searchParams;
  if (query.has('poll')) return sendPollPhoto(query.get('poll'), () => user(request));
  return query.has('avatar') ? sendAvatar(query.get('avatar')) : sendPhoto(query.get('id'), () => user(request));
});

export const POST = guard(async (request) => {
  need(sameOrigin(request) && request.headers.get('content-type') === 'image/jpeg', 'forbidden', 403);
  const me = await user(request);
  need(me?.status === 'approved', 'forbidden', 403);
  return Response.json(await uploadPhoto(request, me));
});
