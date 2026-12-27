import { useSyncExternalStore } from 'react';

// 주소의 # 뒤를 화면 경로로 쓴다. 휴대폰의 뒤로 가기 버튼도 그대로 동작한다.
// 앱 안에서 몇 번 이동했는지는 history.state에 적어 둔다.
const read = () => window.location.hash.slice(1) || 'home';
const depth = () => window.history.state?.depth ?? 0;
if (!window.history.state) window.history.replaceState({ depth: 0 }, '');
const listeners = new Set();
let screen = read();
const show = () => {
  screen = read();
  listeners.forEach((fn) => fn());
};

// 안드로이드의 뒤로 버튼은 잇달아 눌러 세 번까지만 이전 화면으로 가고, 그다음에는 안내한 뒤 한 번 더 누르면 앱을 닫는다.
// 맨 처음 기록(depth 0)에서 뒤로 가면 앱이 닫히므로, 그 위에 같은 화면을 하나 더 쌓아 두고 맨 처음으로 내려오면 안내한다.
const BACKS = 3;
const guarded = /Android/.test(navigator.userAgent);
const first = guarded ? 1 : 0;
let at = depth();
let presses = 0;
let own = false; // 화면 안의 뒤로 단추로 돌아가는 중
let returned = false;
// 지금 화면이 뒤로 가기로 돌아온 화면인지. 새로 들어온 화면이면 아니다
export const isReturn = () => returned;
let warn = () => {};
export const onLeaving = (fn) => { warn = fn; return () => { warn = () => {}; }; };

// 쓰던 글이 있는 화면은 나가기 전에 먼저 묻는다. fn은 나가게 하는 함수 leave(fallback)와, 휴대폰의 뒤로 버튼을 눌렀는지를 받는다.
// 돌려주는 함수를 부르면 더 묻지 않는다
let holder = null;
let restoring = false;
export const holdLeaving = (fn) => { holder = fn; return () => { if (holder === fn) holder = null; }; };
const hold = (leave, pressed = false) => holder((fallback) => { holder = null; leave(fallback); }, pressed);

// 브라우저는 사용자가 화면을 만진 뒤에 쌓은 기록만 뒤로 버튼으로 세어 준다
const guard = () => {
  if (!guarded || depth() > 0) return;
  window.history.pushState({ depth: 1 }, '', `#${screen}`);
  at = 1;
  presses = 0;
};
window.addEventListener('click', guard, true);

window.addEventListener('popstate', () => {
  const from = at;
  if (restoring) {
    restoring = false;
    at = depth();
    return undefined;
  }
  if (holder) {
    // 기록은 이미 옮겨졌으니 쓰던 화면으로 되돌려 놓고 묻는다. 주소를 직접 바꿔 새로 쌓인 기록에는 state가 없다
    restoring = true;
    window.history.go(window.history.state ? from - depth() || -1 : -1);
    return hold(back, true);
  }
  at = depth();
  presses = own || at > from ? 0 : presses + 1;
  own = false;
  returned = true;
  if (!guarded || (at > 0 && presses <= BACKS)) return show();
  // 보던 화면은 그대로 두고 맨 처음 기록으로 내려간다. 닿으면 이 함수가 다시 불린다
  if (at > 0) return window.history.go(-at);
  window.history.replaceState({ depth: 0 }, '', `#${screen}`);
  return warn();
});

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useRoute = () => useSyncExternalStore(subscribe, () => screen);

const stepBack = () => {
  own = true;
  window.history.back();
};

export function go(route, { replace = false } = {}) {
  if (route === screen) return;
  if (holder) { hold(() => go(route, { replace })); return; }
  if (replace) window.history.replaceState({ ...window.history.state }, '', `#${route}`);
  else {
    guard();
    window.history.pushState({ depth: depth() + 1, from: screen }, '', `#${route}`);
  }
  at = depth();
  presses = 0;
  returned = false;
  show();
}

export function back(fallback) {
  if (holder) { hold(() => back(fallback)); return; }
  if (depth() > first) stepBack();
  else go(fallback, { replace: true });
}

// 글을 올린 뒤 해당 목록으로. 바로 앞 화면이 그 목록이면 기록을 쌓지 않고 돌아간다.
export function finish(route) {
  if (window.history.state?.from === route) stepBack();
  else go(route, { replace: true });
}
