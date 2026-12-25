// 브라우저가 설치 창을 띄울 수 있다고 알려주는 순간은 화면이 그려지기 전일 수 있어 미리 받아둔다
let offer = null;
const listeners = new Set();
let installed = false;
let noticed = true;
const set = (next) => { offer = next; listeners.forEach((f) => f()); };

window.addEventListener('beforeinstallprompt', (e) => {
  if (location.pathname !== '/install') return;
  e.preventDefault();
  set(e);
});
window.addEventListener('appinstalled', () => { installed = true; finish(); });
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});

export const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const getOffer = () => offer;

// 안내 문구를 읽을 시간이 지나고 브라우저가 설치를 마쳤다고 알려주면 끝난 것으로 본다
const finish = () => { if (installed && noticed) set('done'); };

export async function install() {
  const event = offer;
  noticed = false;
  set('installing');
  let outcome;
  try {
    await event.prompt();
    ({ outcome } = await event.userChoice);
  } catch { /* 설치 창을 띄우지 못하면 취소한 것과 같다 */ }
  // 설치 창은 한 번만 띄울 수 있다. 취소하면 직접 설치하는 방법을 보여준다.
  if (outcome !== 'accepted') { noticed = true; return set(null); }
  // 휴대폰은 앱을 내려받는 데 몇 초가 걸리고, 컴퓨터는 바로 설치된다
  if (!android) return set('done');
  setTimeout(() => { noticed = true; finish(); }, 5000);
}

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);

export const device =
  /KAKAOTALK/i.test(ua) ? 'kakao'
  : /NAVER\(|Instagram|FBAN|FBAV|; wv\)/.test(ua) ? 'inapp'
  : ios ? 'ios'
  : android ? 'android'
  : /Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua) ? 'mac'
  : /Firefox/.test(ua) ? 'firefox'
  : 'pc';
