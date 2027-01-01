// 앱 설치에 필요한 최소한의 서비스 워커. 글과 사진은 저장하지 않고, 인터넷이 끊겼을 때 안내만 보여준다.
const OFFLINE = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>사톡</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font-family:sans-serif;color:#1e212f">
<p>인터넷에 연결되어 있지 않아요</p><p><a href="" style="color:#46286b">다시 열기</a></p></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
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
