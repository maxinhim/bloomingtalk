import { useSyncExternalStore } from 'react';

// 주소의 # 뒤를 화면 경로로 쓴다. 휴대폰의 뒤로 가기 버튼도 그대로 동작한다.
// 앱 안에서 몇 번 이동했는지는 history.state에 적어 둔다.
const read = () => window.location.hash.slice(1) || 'home';
const depth = () => window.history.state?.depth ?? 0;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

window.addEventListener('popstate', notify);

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useRoute = () => useSyncExternalStore(subscribe, read);

export function go(route, { replace = false } = {}) {
  if (route === read()) return;
  if (replace) window.history.replaceState({ ...window.history.state }, '', `#${route}`);
  else window.history.pushState({ depth: depth() + 1, from: read() }, '', `#${route}`);
  notify();
}

export function back(fallback) {
  if (depth() > 0) window.history.back();
  else go(fallback, { replace: true });
}

// 글을 올린 뒤 해당 목록으로. 바로 앞 화면이 그 목록이면 기록을 쌓지 않고 돌아간다.
export function finish(route) {
  if (window.history.state?.from === route) window.history.back();
  else go(route, { replace: true });
}
