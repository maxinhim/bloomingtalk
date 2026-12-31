// 말씀의숲. 입체 화면은 따로 도는 페이지(forest.html, src/forest)이고, 여기에서 그 페이지를 띄워 사톡과 잇는다
import { useLayoutEffect, useRef } from 'react';
import * as api from '../lib/api.js';
import { errorText } from '../lib/format.js';
import { back, go, holdLeaving } from '../lib/router.js';
import { useApp } from '../ui.jsx';

// visit은 바로 놀러 갈 이웃의 번호. 없으면 내 숲을 연다
export default function Forest({ visit }) {
  const { me } = useApp();
  const frame = useRef(null);
  const edges = useRef(null);

  useLayoutEffect(() => {
    const el = frame.current;
    let release = () => {};
    window.forestHost = {
      api, me, visit, errorText, go,
      leave: () => back('mypage'),
      // 숲 위에 메달 안내 같은 창이 떠 있는지
      covered: () => !!document.getElementById('sheet'),
      // 숲에 열린 것이 있는 동안 휴대폰의 뒤로 버튼은 그것부터 닫는다
      hold(on) {
        release();
        release = on ? holdLeaving((leave, pressed) => (pressed ? el.contentWindow.forest.back() : leave())) : () => {};
      },
    };
    // 화면 가장자리의 안전한 자리는 iframe 안에서 알 수 없어 재어서 알려 준다
    const fit = () => {
      const { paddingTop, paddingBottom } = getComputedStyle(edges.current);
      const { style } = el.contentDocument.documentElement;
      style.setProperty('--top', paddingTop);
      style.setProperty('--bottom', paddingBottom);
    };
    // 숲을 만진 것도 앱을 만진 것으로 쳐야 안드로이드의 뒤로 버튼이 제대로 동작한다 (lib/router.js의 guard)
    const onLoad = () => {
      fit();
      el.contentWindow.addEventListener('click', () => window.dispatchEvent(new Event('click')), true);
    };
    el.addEventListener('load', onLoad);
    window.addEventListener('resize', fit);
    return () => {
      release();
      el.removeEventListener('load', onLoad);
      window.removeEventListener('resize', fit);
      el.contentWindow.forest?.leave();
      delete window.forestHost;
    };
  }, []);

  return (
    <div className="forest">
      <i ref={edges} />
      <iframe ref={frame} src="/forest.html" title="말씀의숲" />
    </div>
  );
}
