import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logo from './assets/logo.png';
import * as api from './lib/api.js';
import { back } from './lib/router.js';
import { SHARE_STATUS } from './lib/kinds.js';
import emptyMorning from './assets/empty-morning.webp';
import emptyShare from './assets/empty-share.webp';
import emptyThanks from './assets/empty-thanks.webp';

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const PATHS = {
  sun: <path d="M12 3v2M4.6 6.6 6 8M19.4 6.6 18 8M2 15h3M19 15h3M2 19h20M7 15a5 5 0 0 1 10 0" />,
  book: <path d="M5 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5zM5 3v18M12 15.5l-2.8-2.8a1.8 1.8 0 0 1 2.8-2.2 1.8 1.8 0 0 1 2.8 2.2z" />,
  gift: <path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S11 3 8 3a2.5 2.5 0 0 0 0 5zM12 8s1-5 4-5a2.5 2.5 0 0 1 0 5z" />,
  news: <path d="M4 10v4h3l9 4.5V5.5L7 10zM7 14l1.5 6H11l-1.3-5M19 9.5a3.5 3.5 0 0 1 0 5" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.5-5.8M20 3.5V8h-4.5" />,
  bell: <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 20.5a2.2 2.2 0 0 0 4 0" />,
  heart: <path d="M12 20.5 4 12.6a5 5 0 0 1 8-6.1 5 5 0 0 1 8 6.1z" />,
  talk: <path d="M12 4c5 0 9 3.2 9 7.5S17 19 12 19c-.8 0-1.5-.1-2.2-.2L6 21v-3.6c-1.8-1.4-3-3.5-3-5.9C3 7.2 7 4 12 4z" />,
  down: <path d="m6 9 6 6 6-6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></>,
  pin: <><path d="M12 21.5c4.6-4.4 7-8 7-11.3a7 7 0 0 0-14 0c0 3.3 2.4 6.9 7 11.3z" /><circle cx="12" cy="10" r="2.6" /></>,
  phone: <path d="M5 3.5h3.6l1.8 4.6-2.3 1.7a12 12 0 0 0 6.1 6.1l1.7-2.3 4.6 1.8V19a2 2 0 0 1-2.2 2A17 17 0 0 1 3 5.7a2 2 0 0 1 2-2.2z" />,
  read: <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />,
  file: <path d="M6 3h8l5 5v13H6zM14 3v5h5M9.5 13h6M9.5 17h6" />,
  shop: <path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M10 20v-5h4v5" />,
  next: <path d="m9 5 7 7-7 7" />,
  car: <path d="M3 6h15l3 6v5h-2.2M3 6v11h2.2M8.8 17h6.4M3 12h18M10.5 6v6M5.2 17a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 0 0-3.6 0M15.2 17a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 0 0-3.6 0" />,
  back: <path d="m15 4-8 8 8 8" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  person: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5c.6-3.7 3.6-5.5 7.5-5.5s6.9 1.8 7.5 5.5" />,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.4c2.4.7 4 2.7 4 5.6" /></>,
  deco: <><path d="M20 12.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7zM20 12.5h-5a2 2 0 0 0-2 2V20" /><path d="M8.5 10h.01M14.5 10h.01M9 13.2c.6.7 1.4 1 2.3 1" /></>,
  share: <path d="M8.7 10.8l6.6-3.8M8.7 13.2l6.6 3.8M18 8.2a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4M6 14.7a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4M18 21.2a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4" />,
  send: <path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" />,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v12H3z" /><circle cx="12" cy="13.5" r="3.5" /></>,
};

export const Icon = ({ name, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
);

// 프로필 사진이 없거나 불러오지 못하면 이름의 첫 글자를 보여준다. photo는 사진 번호나 방금 고른 사진의 주소
export const Avatar = ({ name = '', photo, size = '' }) => {
  const [broken, setBroken] = useState(null);
  return (
    <span className={`av ${size}`} aria-hidden="true">
      {photo && photo !== broken
        ? <img src={photo.startsWith('data:') ? photo : `/api/photo?avatar=${photo}`} alt="" loading="lazy" onError={() => setBroken(photo)} />
        : [...name][0] ?? <Icon name="person" size={34} />}
    </span>
  );
};

// 프로필 사진 고르기. 고른 사진은 정사각형으로 줄여 onPick에 넘긴다
export function AvatarPicker({ name, photo, onPick }) {
  const { say } = useApp();
  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      onPick(await api.face(file));
    } catch {
      say('이 사진은 열 수 없어요');
    }
  }
  return (
    <label className="face">
      <Avatar name={name} photo={photo} size="l" />
      <span className="cam"><Icon name="camera" size={18} /></span>
      <input type="file" accept="image/*" aria-label={photo ? '프로필 사진 바꾸기' : '프로필 사진 넣기'} onChange={pick} />
    </label>
  );
}

// 흰색 로고 그림을 틀로 삼아 화면 색에 맞춰 칠한다 (styles.css의 .word)
export const ChurchLogo = ({ className = '' }) => (
  <div className={`word ${className}`} style={{ '--logo': `url("${logo}")` }} role="img" aria-label="대한예수교장로회 사랑이 꽃피는교회" />
);

export const Segments = ({ options, value, onChange }) => (
  <div className="seg">
    {options.map(([key, label]) => (
      <button key={String(key)} type="button" aria-pressed={key === value} onClick={() => key !== value && onChange(key)}>{label}</button>
    ))}
  </div>
);

export const Aff = ({ children }) => (children ? <small className="aff">{children}</small> : null);

export const ShareBadge = ({ status }) => (
  <span className={`st ${{ open: '', reserved: 'b', done: 'c' }[status]}`}>{SHARE_STATUS[status]}</span>
);

export const Photo = ({ src, alt = '첨부 사진' }) => (src ? <img className="pic" src={src} alt={alt} loading="lazy" /> : null);

// 나눔 물건의 작은 사진. 사진이 없거나 지워진 글이면 선물 그림을 보여준다
export const Thumb = ({ src, children }) => {
  const [broken, setBroken] = useState(null);
  return (
    <span className="thumb" aria-hidden="true">
      {src && src !== broken ? <img src={src} alt="" loading="lazy" onError={() => setBroken(src)} /> : <Icon name="gift" size={22} />}
      {children}
    </span>
  );
};

export const BackHeader = ({ title, fallback, children }) => (
  <header>
    <button className="ic back" onClick={() => back(fallback)} aria-label="뒤로"><Icon name="back" /></button>
    <h1>{title}</h1>
    {children}
  </header>
);

// 화면 맨 아래의 큰 단추. 글을 올리거나 저장한다
export const SubmitBar = ({ form, disabled, children }) => (
  <div className="bar"><button className="btn done" form={form} disabled={disabled}>{children}</button></div>
);

// 오른쪽 아래에 떠 있는 단추
// 글을 내려 읽는 동안에는 동그랗게 줄어 글을 덜 가린다
export function Fab({ onClick, children }) {
  const box = useRef(null);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const view = box.current.previousElementSibling;
    let last = view.scrollTop;
    const onScroll = () => {
      const now = view.scrollTop;
      if (now < 40) setSmall(false);
      else if (Math.abs(now - last) < 12) return;
      else setSmall(now > last);
      last = now;
    };
    view.addEventListener('scroll', onScroll, { passive: true });
    return () => view.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div className="fab" ref={box}>
      <button className={small ? 'plus small' : 'plus'} aria-label={children} onClick={onClick}><Icon name="plus" size={20} /><span>{children}</span></button>
    </div>
  );
}

const EMPTY_ART = { morning: emptyMorning, thanks: emptyThanks, share: emptyShare };

export const Empty = ({ art, children }) => (
  <div className="empty">
    {art ? <img className="art" src={EMPTY_ART[art]} alt="" /> : <Icon name="heart" size={30} />}
    {children}
  </div>
);

const Failed = ({ onRetry }) => (
  <div className="empty">불러오지 못했어요.<button className="btn soft" onClick={onRetry}>다시 시도</button></div>
);

// 자료가 오기 전의 자리. 금방 오면 깜빡이지 않게 잠시 뒤에만 불러오는 중이라고 알린다
export const Wait = ({ ready, failed, onRetry }) => {
  if (ready) return null;
  if (failed) return <Failed onRetry={onRetry} />;
  return <p className="wait-load" role="status"><Icon name="refresh" size={24} />불러오는 중이에요</p>;
};

export function Sheet({ label, onClose, children }) {
  const box = useRef(null);
  const { say } = useApp();
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    say(''); // 앞서 뜬 안내가 단추를 가리지 않게 한다
    const opener = document.activeElement;
    const buttons = () => [...box.current.querySelectorAll('input, select, textarea, button:not(:disabled)')];
    (box.current.querySelector('[data-safe]') ?? buttons()[0])?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      e.preventDefault();
      const all = buttons();
      all[(all.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  // 카드나 버튼 묶음 안에서 열어도 화면 전체를 덮도록 맨 바깥에 그린다
  return createPortal((
    <div id="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box}>{children}</div>
    </div>
  ), document.getElementById('app'));
}

// 한 번 더 묻는 창. 되돌릴 수 없는 일(danger)은 주된 단추의 진한 보라를 쓰지 않고, 처음 초점도 닫기에 둔다
export const Confirm = ({ label, note, ok, danger, busy, onOk, onClose, children }) => (
  <Sheet label={label} onClose={onClose}>
    <p>{children}{note && <span className="t">{note}</span>}</p>
    <button className={danger ? 'btn danger' : 'btn'} disabled={busy} onClick={onOk}>{ok}</button>
    <button className="btn g" data-safe={danger} onClick={onClose}>닫기</button>
  </Sheet>
);

export const communityName = (c) => (c.is_dept ? c.name : `${c.name} 공동체`);

// 공동체를 고르면 그 공동체의 목장만 나온다. 교육부서는 목장 없이 부서만 고른다
export function FarmPicker({ org, value, onChange }) {
  const { community, farm } = value;
  const first = useRef(value).current;
  const chosen = org.find((c) => c.id === community);
  const farms = chosen?.farms ?? [];
  const depts = org.filter((c) => c.is_dept);
  const choose = (cid) => {
    const c = org.find((x) => x.id === cid);
    // 부서를 맡은 교역자가 다른 곳을 골랐다가 돌아오면 원래 자리를 지킨다
    const seat = c?.is_dept && (cid === first.community ? first.farm : realFarms(c)[0].id);
    onChange({ community: cid, farm: seat || null });
  };
  const options = (list) => list.map((c) => <option key={c.id} value={c.id}>{communityName(c)}</option>);
  const number = (e) => (e.target.value ? Number(e.target.value) : null);
  return (
    <>
      <label htmlFor="community">공동체</label>
      <select className="f" id="community" value={community ?? ''} onChange={(e) => choose(number(e))}>
        <option value="">공동체를 골라주세요</option>
        {depts.length ? <><optgroup label="공동체">{options(org.filter((c) => !c.is_dept))}</optgroup><optgroup label="교육부서">{options(depts)}</optgroup></> : options(org)}
      </select>
      {!chosen?.is_dept && <><label htmlFor="farm">목장</label>
      <select className="f" id="farm" value={farm ?? ''} disabled={!community} onChange={(e) => onChange({ community, farm: number(e) })}>
        <option value="">{community ? '목장을 골라주세요' : '공동체를 먼저 골라주세요'}</option>
        {farms.map((f) => <option key={f.id} value={f.id}>{farmName(f)}</option>)}
      </select></>}
    </>
  );
}
export const realFarms = (community) => community.farms.filter((f) => !f.is_pastor);
export const farmName = (f) => f.name + (f.leader ? ` (${f.leader})` : '');

// 불러오기, 실패, 다시 시도를 한곳에서 다룬다
// load는 새로 받았으면 true를 돌려준다
export function useLoad(fetch, deps = []) {
  const [data, setData] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const load = async () => {
    const turn = ++latest.current;
    setFailed(false);
    try {
      const next = await fetch();
      if (turn === latest.current) setData(next);
      return true;
    } catch {
      if (turn === latest.current) setFailed(true);
      return false;
    }
  };
  useEffect(() => { load(); return () => { latest.current += 1; }; }, deps);
  return { data, setData, load, failed: failed && data === undefined };
}
