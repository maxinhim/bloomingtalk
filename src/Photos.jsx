import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { holdLeaving } from './lib/router.js';
import { Icon, Photo } from './ui.jsx';

const MAX = 4; // 가장 크게 볼 때의 배율
const TWICE = 2.5; // 두 번 눌렀을 때의 배율
const WHOLE = { z: 1, x: 0, y: 0 }; // 화면에 꽉 차게 맞춘 처음 모습. x, y는 가운데에서 옮긴 거리
const clamp = (v, low, high) => Math.min(Math.max(v, low), high);

// 사진 한 장을 화면 전체로 본다. 두 손가락이나 두 번 누르기, 아래 단추로 키우고 줄이며, 여러 장이면 옆으로 넘긴다
function PhotoView({ list, alt, start, onClose }) {
  const box = useRef(null);
  const stage = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [at, setAt] = useState(start);
  const [pose, setPose] = useState(WHOLE);
  const [drag, setDrag] = useState(0); // 옆으로 넘기려고 민 거리
  const [moving, setMoving] = useState(false);
  const now = useRef(pose);
  const fingers = useRef(new Map());
  const from = useRef(null); // 지금 손짓이 시작된 때의 모습
  const tapped = useRef(null);

  useLayoutEffect(() => {
    const dialog = box.current;
    dialog.showModal();
    return () => dialog.close(); // 닫으면 초점이 누른 사진으로 돌아간다
  }, []);
  // 휴대폰의 뒤로 버튼은 보던 글에서 나가지 않고 사진만 닫는다
  useEffect(() => holdLeaving((leave, pressed) => {
    close.current();
    if (!pressed) leave();
  }), []);

  // 사진이 화면 밖으로 달아나지 않게 막는다
  const put = ({ z, x, y }) => {
    const { clientWidth: w, clientHeight: h } = stage.current;
    const img = stage.current.firstChild.children[at].firstChild;
    const fit = Math.min(w / (img.naturalWidth || w), h / (img.naturalHeight || h));
    const limX = Math.max(0, ((img.naturalWidth || w) * fit * z - w) / 2);
    const limY = Math.max(0, ((img.naturalHeight || h) * fit * z - h) / 2);
    now.current = { z, x: clamp(x, -limX, limX), y: clamp(y, -limY, limY) };
    setPose(now.current);
  };
  // 점 p에 있던 곳이 점 to에 오도록 배율을 바꾼다
  const zoom = (next, p = { x: 0, y: 0 }, old = now.current, to = p) => {
    const z = clamp(next, 1, MAX);
    put({ z, x: to.x - ((p.x - old.x) * z) / old.z, y: to.y - ((p.y - old.y) * z) / old.z });
  };
  const turn = (step) => {
    if (!list[at + step]) return;
    now.current = WHOLE;
    setPose(WHOLE);
    setAt(at + step);
  };

  const latest = useRef(null);
  latest.current = { put, zoom };
  useEffect(() => {
    const el = stage.current;
    const onWheel = (e) => {
      e.preventDefault();
      latest.current.zoom(now.current.z * Math.exp(-e.deltaY / 400), spot(e));
    };
    const onResize = () => latest.current.put(now.current);
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // 화면 가운데에서 잰 자리
  const spot = (e) => {
    const r = stage.current.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };
  const grip = () => {
    const [a, b = a] = fingers.current.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  // 손가락 수가 바뀔 때마다 그때 모습에서 다시 시작한다
  const begin = () => { from.current = { ...grip(), pose: now.current }; };

  const onPointerDown = (e) => {
    if (e.button || fingers.current.size === 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, spot(e));
    begin();
    from.current.tap = fingers.current.size === 1;
    setDrag(0);
    setMoving(true);
  };
  const onPointerMove = (e) => {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, spot(e));
    const was = from.current;
    const g = grip();
    if (Math.hypot(g.x - was.x, g.y - was.y) > 8) was.tap = false;
    if (fingers.current.size === 2) zoom((was.pose.z * g.gap) / (was.gap || 1), was, was.pose, g);
    else if (was.pose.z > 1) put({ z: was.pose.z, x: was.pose.x + g.x - was.x, y: was.pose.y + g.y - was.y });
    else if (!was.tap && !was.pinched) setDrag((g.x - was.x) * (list[at + (g.x < was.x ? 1 : -1)] ? 1 : 0.25));
  };
  const onPointerEnd = (e) => {
    if (!fingers.current.has(e.pointerId)) return;
    const was = from.current;
    const p = fingers.current.get(e.pointerId);
    fingers.current.delete(e.pointerId);
    if (fingers.current.size) {
      // 두 손가락 중 하나만 뗐을 때 남은 손가락이 사진을 넘기지 않게 한다
      begin();
      from.current.pinched = true;
      return;
    }
    setMoving(false);
    setDrag(0);
    if (e.type === 'pointercancel') return;
    if (was.tap) {
      const last = tapped.current;
      const twice = last && e.timeStamp - last.time < 320 && Math.hypot(p.x - last.x, p.y - last.y) < 32;
      tapped.current = twice ? null : { ...p, time: e.timeStamp };
      if (twice) zoom(now.current.z > 1 ? 1 : TWICE, p);
      return;
    }
    const dx = p.x - was.x;
    if (was.pose.z === 1 && !was.pinched && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(p.y - was.y)) turn(dx < 0 ? 1 : -1);
  };

  const onKeyDown = (e) => {
    e.stopPropagation(); // 사진을 품은 글까지 열리지 않게 한다
    const act = { ArrowLeft: () => turn(-1), ArrowRight: () => turn(1), '+': () => zoom(now.current.z * 1.5), '=': () => zoom(now.current.z * 1.5), '-': () => zoom(now.current.z / 1.5) }[e.key];
    if (act && !e.ctrlKey && !e.metaKey) { e.preventDefault(); act(); }
  };

  return createPortal((
    <dialog ref={box} id="photoview" aria-label="사진 크게 보기" onClick={(e) => e.stopPropagation()} onKeyDown={onKeyDown}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClose={onClose}>
      <div ref={stage} className={moving ? 'stage moving' : 'stage'} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
        <div className="strip" style={{ transform: `translateX(calc(${-100 * at}% + ${drag}px))` }}>
          {list.map((p, i) => (
            <div key={p.id} aria-hidden={i !== at}>
              {/* 여러 장이어도 보는 사진과 그 양옆만 불러온다 */}
              {Math.abs(i - at) < 2 && (
                <img src={p.url} alt={list.length > 1 ? `${alt} ${i + 1}` : alt} draggable={false}
                  style={i === at ? { transform: `translate(${pose.x}px,${pose.y}px) scale(${pose.z})` } : undefined} />
              )}
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="quit" aria-label="닫기" onClick={onClose}><Icon name="close" /></button>
      {list.length > 1 && <span className="count" role="status" aria-label={`사진 ${list.length}장 중 ${at + 1}번째`}>{at + 1}/{list.length}</span>}
      {at > 0 && <button type="button" className="turn" aria-label="이전 사진" onClick={() => turn(-1)}><Icon name="back" /></button>}
      {at < list.length - 1 && <button type="button" className="turn next" aria-label="다음 사진" onClick={() => turn(1)}><Icon name="next" /></button>}
      <div className="zoom">
        <button type="button" aria-label="축소" aria-disabled={pose.z <= 1} onClick={() => zoom(now.current.z / 1.5)}><Icon name="minus" /></button>
        <span role="status">{Math.round(pose.z * 100)}%</span>
        <button type="button" aria-label="확대" aria-disabled={pose.z >= MAX} onClick={() => zoom(now.current.z * 1.5)}><Icon name="plus" /></button>
      </div>
    </dialog>
  ), document.body);
}

// 글에 붙은 사진들을 차례로 보여준다. 누르면 화면 전체로 본다. show는 이 자리에 보여줄 장수
export function Photos({ list, alt = '첨부 사진', show = list.length }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      {list.slice(0, show).map((p, i) => <Photo key={p.id} src={p.url} alt={`${list.length > 1 ? `${alt} ${i + 1}` : alt}, 크게 보기`} onOpen={() => setOpen(i)} />)}
      {open !== null && <PhotoView list={list} alt={alt} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}

// 옆으로 넘겨 보는 사진들. 마우스를 쓰는 화면에는 넘기는 단추도 보인다
export function PhotoSlides({ list, alt }) {
  const strip = useRef(null);
  const [at, setAt] = useState(0);
  if (list.length < 2) return <Photos list={list} alt={alt} />;
  const move = (step) => strip.current.scrollBy({ left: step * strip.current.clientWidth, behavior: 'smooth' });
  return (
    <div className="slides">
      <div ref={strip} tabIndex={0} role="group" aria-label={`사진 ${list.length}장`} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        <Photos list={list} alt={alt} />
      </div>
      {at > 0 && <button type="button" aria-label="이전 사진" onClick={() => move(-1)}><Icon name="back" size={22} /></button>}
      {at < list.length - 1 && <button type="button" className="next" aria-label="다음 사진" onClick={() => move(1)}><Icon name="next" size={22} /></button>}
      <span className="extra" aria-hidden="true">{at + 1}/{list.length}</span>
    </div>
  );
}
