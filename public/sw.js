// 앱 설치에 필요한 서비스 워커. 글과 사진은 저장하지 않고, 인터넷이 끊겼을 때 안내를 보여준다.
const OFFLINE = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>사톡</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font-family:sans-serif;color:#1e212f">
<p>인터넷에 연결되어 있지 않아요</p><p><a href="" style="color:#46286b">다시 열기</a></p></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// 앱의 코드, 글꼴, 그림, 음악(/assets/)은 내용이 바뀌면 이름의 해시도 바뀐다. 한 번 받은 것을 기기에 두고 다시 받지 않아 무료 사용량을 아낀다
const BOX = 'assets';
const MOST = 800; // 한 번 배포한 파일은 700개쯤이다
const stem = (url) => url.replace(/-[\w-]{8}(\.\w+)$/, '$1');
async function keep(request, response) {
  const box = await caches.open(BOX);
  await box.put(request, response);
  const all = await box.keys(), same = stem(request.url);
  const old = all.filter((r, i) => i < all.length - MOST || (r.url !== request.url && stem(r.url) === same)); // 새 배포로 바뀐 파일의 옛것
  await Promise.all(old.map((r) => box.delete(r, { ignoreVary: true })));
}
async function asset(e) {
  const had = await caches.match(e.request.url, { cacheName: BOX, ignoreVary: true }).catch(() => null);
  if (had) return had;
  const response = await fetch(e.request);
  if (response.status === 200 && !response.headers.get('content-type')?.includes('html')) e.waitUntil(keep(e.request, response.clone()).catch(() => {})); // 기기에 자리가 없으면 그냥 쓴다
  return response;
}

self.addEventListener('fetch', (e) => {
  const { method, url, headers } = e.request;
  if (method === 'GET' && url.startsWith(`${self.location.origin}/assets/`) && !headers.has('range')) return e.respondWith(asset(e));
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

// 새 메시지 알림. tag는 대화 화면의 경로(chat-번호, dm-번호, deal-번호)라서 대화마다 알림이 하나씩만 쌓인다. quiet이면 같은 알림이 떠 있는 동안 소리 없이 내용만 바꾼다
const apple = /iPhone|iPad|Macintosh/.test(self.navigator.userAgent) && !/Chrome/.test(self.navigator.userAgent);

const ask = (client, tag) => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = (e) => done(e.data === true);
  setTimeout(done, 500, false);
  client.postMessage({ type: 'push', tag }, [port2]);
});

self.addEventListener('push', (e) => {
  const { title = '사톡', body = '새 메시지가 왔어요', tag = 'alerts-message', icon, quiet = false } = e.data?.json() ?? {};
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window' });
    const watching = (await Promise.all(open.map((c) => ask(c, tag)))).includes(true);
    // 애플은 알림을 띄우지 않으면 권한을 거두므로 늘 띄운다
    if (watching && !apple) return;
    await self.registration.showNotification(title, { body, tag, renotify: !quiet, icon: icon || '/icon5-192.png', badge: '/badge.png', data: tag });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tag = e.notification.data;
  e.waitUntil((async () => {
    const [client] = await self.clients.matchAll({ type: 'window' });
    if (!client) return self.clients.openWindow(`/#${tag}`);
    await client.focus();
    client.postMessage({ type: 'open', tag });
  })());
});
