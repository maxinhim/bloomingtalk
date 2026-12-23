// 앱 설치에 필요한 최소한의 서비스 워커. 글과 사진은 저장하지 않고, 인터넷이 끊겼을 때 안내만 보여준다.
const OFFLINE = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>사랑이톡</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font-family:sans-serif;color:#1d2433">
<p>인터넷에 연결되어 있지 않아요</p><p><a href="" style="color:#1f5fd0">다시 열기</a></p></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
