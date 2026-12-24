import * as api from './api.js';
import { go } from './router.js';

// 휴대폰 알림(Web Push). 앱을 닫아 두어도 새 메시지와 차량 운행 소식을 알려준다

export const PUSH_TEXT = {
  on: '휴대폰 알림을 켰어요',
  off: '휴대폰 알림을 껐어요',
  blocked: '알림이 막혀 있어요. 휴대폰이나 브라우저 설정에서 사랑이톡 알림을 허용해주세요.',
  install: '아이폰은 앱을 홈 화면에 추가한 뒤 그 앱에서 켤 수 있어요.',
  none: '이 브라우저에서는 알림을 받을 수 없어요. 크롬이나 설치한 앱에서 열어주세요.',
  failed: '알림을 켜지 못했어요. 잠시 후 다시 해주세요.',
};

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const sw = navigator.serviceWorker;

// on 켜짐, off 꺼짐, blocked 설정에서 막음, install 홈 화면에 추가해야 함, none 지원하지 않음
export function pushState() {
  if (ios && !navigator.standalone) return 'install';
  if (!sw || !('PushManager' in window) || !('Notification' in window)) return 'none';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && localStorage.getItem('push') === 'on' ? 'on' : 'off';
}

const soon = (promise, ms = 15000) => Promise.race([promise, new Promise((_, no) => { setTimeout(() => no(new Error('timeout')), ms); })]);

async function subscribe() {
  const [registration, key] = await Promise.all([soon(sw.ready), api.pushKey()]);
  const wanted = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let sub = await registration.pushManager.getSubscription();
  const same = sub && String(new Uint8Array(sub.options.applicationServerKey)) === String(wanted);
  if (sub && !same) await sub.unsubscribe();
  if (!same) sub = await soon(registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted }));
  const { endpoint, keys } = sub.toJSON();
  await api.savePush({ endpoint, p256dh: keys.p256dh, auth: keys.auth });
}

export async function enablePush() {
  try {
    if (await Notification.requestPermission() !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off';
    await subscribe();
    localStorage.setItem('push', 'on');
    return 'on';
  } catch (e) {
    console.error(e);
    return 'failed';
  }
}

export async function disablePush() {
  localStorage.setItem('push', 'off');
  try {
    const sub = await (await sw.getRegistration())?.pushManager.getSubscription();
    if (sub) await Promise.all([api.dropPush(sub.endpoint), sub.unsubscribe()]);
  } catch (e) {
    console.error(e);
  }
  return 'off';
}

// 알림을 켜 둔 기기는 로그인할 때마다 다시 이어준다
export const syncPush = () => { if (pushState() === 'on') subscribe().catch((e) => console.error(e)); };

// 서비스 워커(public/sw.js)와 주고받는 말
const listeners = new Set();
export const onPush = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
sw?.addEventListener('message', ({ data, ports }) => {
  if (data?.type === 'open') go(data.tag);
  if (data?.type !== 'push') return;
  // 그 대화를 보고 있으면 알림을 띄우지 않아도 된다고 답한다
  ports[0]?.postMessage(document.visibilityState === 'visible' && document.hasFocus() && location.hash === `#${data.tag}`);
  listeners.forEach((fn) => fn(data.tag));
});

// 대화를 읽으면 그 대화의 알림을 치운다
export const clearNote = async (tag) => {
  const registration = await sw?.getRegistration();
  (await registration?.getNotifications?.({ tag }))?.forEach((n) => n.close());
};
