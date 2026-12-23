import { useRef } from 'react';

const EDGE = 24; // 화면 가장자리에서 시작한 것은 휴대폰의 '뒤로 가기' 몫이다
const FAR = 48;

const scrollsSideways = (el, end) => {
  for (; el && el !== end; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowX)) return true;
  }
  return false;
};

// 바뀐 화면이 민 방향을 따라 들어오고, 고른 분류가 화면 밖에 있으면 보이게 한다
export function slideIn(step) {
  requestAnimationFrame(() => {
    document.querySelector('.chip[aria-pressed=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelector('main')?.animate(
      [{ transform: `translateX(${step * 36}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.22,.8,.3,1)' },
    );
  });
}

// 손가락으로 왼쪽으로 밀면 keys에서 다음, 오른쪽으로 밀면 이전 것을 고른다. 끝에서는 그대로 있는다
export function useSwipe(keys, current, onChoose) {
  const start = useRef(null);
  return {
    onTouchStart(e) {
      const t = e.touches[0];
      const ignore = e.touches.length > 1 || !e.currentTarget.contains(e.target) || t.clientX < EDGE || t.clientX > innerWidth - EDGE
        || e.target.closest('input, textarea, select') || scrollsSideways(e.target, e.currentTarget);
      start.current = ignore ? null : { x: t.clientX, y: t.clientY };
    },
    onTouchCancel() { start.current = null; },
    onTouchEnd(e) {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x;
      const dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) < FAR || Math.abs(dx) < Math.abs(dy) * 2) return;
      const step = dx < 0 ? 1 : -1;
      const next = keys[keys.indexOf(current) + step];
      if (!next) return;
      onChoose(next);
      slideIn(step);
    },
  };
}
