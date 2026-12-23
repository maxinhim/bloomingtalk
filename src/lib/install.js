// 브라우저가 설치 창을 띄울 수 있다고 알려주는 순간은 화면이 그려지기 전일 수 있어 미리 받아둔다
let offer = null;
const listeners = new Set();
const set = (next) => { offer = next; listeners.forEach((f) => f()); };

window.addEventListener('beforeinstallprompt', (e) => {
  if (location.pathname !== '/install') return;
  e.preventDefault();
  set(e);
});
window.addEventListener('appinstalled', () => set('done'));
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});

export const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const getOffer = () => offer;

export async function install() {
  const event = offer;
  event.prompt();
  const { outcome } = await event.userChoice;
  // 설치 창은 한 번만 띄울 수 있다. 취소하면 직접 설치하는 방법을 보여준다.
  if (offer === event) set(outcome === 'accepted' ? 'done' : null);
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
