import { useEffect, useRef, useState } from 'react';
import { Icon, useApp } from './ui.jsx';

const FAR = 64; // 이만큼 끌어내리면 새로 불러온다

// 끌어내려 새로고침. main 바로 앞에 두면 맨 위에서 아래로 끌 때 main이 따라 내려온다.
// onRefresh는 새로 받았으면 true를 돌려준다
export default function Pull({ onRefresh }) {
  const { say } = useApp();
  const el = useRef(null);
  const refresh = useRef(onRefresh);
  const [busy, setBusy] = useState(false);
  useEffect(() => { refresh.current = onRefresh; });

  useEffect(() => {
    const bar = el.current;
    const main = bar.nextElementSibling;
    let start = null;
    let far = 0;
    let working = false;
    const show = (height, moving) => {
      far = height;
      bar.classList.toggle('moving', moving);
      bar.classList.toggle('ready', height >= FAR);
      bar.style.height = `${height}px`;
      bar.style.setProperty('--pull', Math.min(height / FAR, 1));
    };
    const onStart = (e) => {
      const t = e.touches[0];
      start = working || e.touches.length > 1 || main.scrollTop > 0 || !main.contains(e.target) || e.target.closest('[role=dialog], input, textarea') ? null : { x: t.clientX, y: t.clientY, pulling: false };
    };
    const onMove = (e) => {
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!start.pulling) {
        if (!dx && !dy) return;
        // 위로 올리거나 옆으로 미는 것은 목록과 카테고리의 몫이다
        if (e.touches.length > 1 || dy <= Math.abs(dx)) { start = null; return; }
        start.pulling = true;
      }
      if (e.cancelable) e.preventDefault();
      show(Math.min(Math.max(dy, 0) * 0.5, FAR * 1.4), true);
    };
    const onEnd = async () => {
      if (!start?.pulling) return;
      start = null;
      if (far < FAR) return show(0, false);
      working = true;
      setBusy(true);
      show(FAR * 0.8, false);
      const [ok] = await Promise.all([refresh.current(), new Promise((r) => { setTimeout(r, 500); })]);
      working = false;
      if (!bar.isConnected) return;
      setBusy(false);
      show(0, false);
      if (!ok) say('새로고침하지 못했어요. 인터넷을 확인해주세요.');
    };
    const onCancel = () => { if (start?.pulling) show(0, false); start = null; };
    main.addEventListener('touchstart', onStart, { passive: true });
    main.addEventListener('touchmove', onMove, { passive: false });
    main.addEventListener('touchend', onEnd);
    main.addEventListener('touchcancel', onCancel);
    return () => {
      main.removeEventListener('touchstart', onStart);
      main.removeEventListener('touchmove', onMove);
      main.removeEventListener('touchend', onEnd);
      main.removeEventListener('touchcancel', onCancel);
    };
  }, [say]);

  return <div ref={el} className={busy ? 'pull busy' : 'pull'} role="status" aria-label={busy ? '새로고침하는 중' : undefined}><Icon name="refresh" size={22} /></div>;
}
