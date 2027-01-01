// 말씀의숲. 입체 화면은 따로 도는 페이지(forest.html, src/forest)이고, 여기에서 그 페이지를 띄워 사톡과 잇는다
import { useLayoutEffect, useRef } from 'react';
import * as api from '../lib/api.js';
import intro from '../assets/forest/intro.webp';
import logo from '../assets/forest/logo.webp';
import { errorText } from '../lib/format.js';
import { back, go, holdLeaving } from '../lib/router.js';
import { useApp } from '../ui.jsx';

// 숲을 떠나며 보낸 저장이 끝나기를 기다린다. 달란트함이 방금 가꾼 숲과 남은 달란트를 보여줄 수 있게 한다
let saving;
export const forestSaved = () => Promise.resolve(saving).catch(() => {});

// 숲으로 가는 단추가 보이는 화면에서 시작 화면의 그림과 로고를 미리 받아 둔다
export const preloadForest = () => [intro, logo].forEach((src) => { new Image().src = src; });

// 내 달란트함에 보여주는 지금의 내 숲. 보기만 하고 아무것도 바꾸거나 저장하지 않는다
export function ForestView() {
  const { me } = useApp();
  const frame = useRef(null);
  useLayoutEffect(() => {
    const el = frame.current;
    window.forestHost = { api, me, view: true, errorText, hold() {} };
    preloadForest();
    return () => {
      el.contentWindow.forest?.leave();
      delete window.forestHost;
    };
  }, []);
  return <iframe ref={frame} src="/forest.html" title="지금의 내 말씀의숲" tabIndex={-1} inert />;
}

// to는 바로 놀러 갈 이웃의 번호나, 열자마자 펼칠 판(deco, look). 없으면 내 숲을 연다
const PANELS = ['deco', 'look'];
export default function Forest({ to }) {
  const open = PANELS.includes(to) ? to : '';
  const visit = open ? '' : to;
  const { me } = useApp();
  const frame = useRef(null);
  const edges = useRef(null);

  useLayoutEffect(() => {
    const el = frame.current;
    let release = () => {};
    window.forestHost = {
      api: { ...api, saveForest: (fields) => (saving = api.saveForest(fields)) },
      me, visit, open, errorText, go,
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
