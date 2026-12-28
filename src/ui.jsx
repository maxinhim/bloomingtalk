import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logo from './assets/logo.png';
import * as api from './lib/api.js';
import { errorText } from './lib/format.js';
import { back, go } from './lib/router.js';
import { findByName } from './lib/find.js';
import { weekday } from './lib/dates.js';
import { SHARE_STATUS } from './lib/kinds.js';
import emptyMorning from './assets/empty-morning.webp';
import emptyShare from './assets/empty-share.webp';
import emptyThanks from './assets/empty-thanks.webp';

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const PATHS = {
  sprout: <path d="M12 20.5V11M12 13c0-4-2.8-6.5-8-6.5 0 4.3 2.8 6.5 8 6.5zM12 11c0-3.8 2.8-6.5 8-6.5 0 4.2-2.8 6.5-8 6.5zM7 20.5h10" />,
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
  flame: <path d="M12 21c3.9 0 6.5-2.6 6.5-6.2 0-4.3-3.7-6-4.3-10.8-3 1.6-4.5 4-4.2 6.7-1-.5-1.6-1.5-1.8-2.6-1.7 1.7-2.7 3.9-2.7 6.7C5.5 18.4 8.1 21 12 21z" />,
  gear: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  vote: <><path d="M4 4h16v16H4z" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  back: <path d="m15 4-8 8 8 8" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  person: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5c.6-3.7 3.6-5.5 7.5-5.5s6.9 1.8 7.5 5.5" />,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.4c2.4.7 4 2.7 4 5.6" /></>,
  deco: <><path d="M20 12.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7zM20 12.5h-5a2 2 0 0 0-2 2V20" /><path d="M8.5 10h.01M14.5 10h.01M9 13.2c.6.7 1.4 1 2.3 1" /></>,
  share: <path d="M8.7 10.8l6.6-3.8M8.7 13.2l6.6 3.8M18 8.2a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4M6 14.7a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4M18 21.2a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4" />,
  pen: <path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19zM14.5 6l3.5 3.5" />,
  send: <path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" />,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v12H3z" /><circle cx="12" cy="13.5" r="3.5" /></>,
};

export const Icon = ({ name, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
);

// 달력 한 장처럼 보이는 날짜 칸
export const DateBox = ({ date }) => (
  <div className="date"><small>{+date.slice(5, 7)}월</small><b>{+date.slice(8)}</b><small>{'일월화수목금토'[weekday(date)]}요일</small></div>
);

// 사진이 없는 사람도 목록에서 바로 구별되게 이름마다 바탕색을 정해 둔다. 숫자는 색상환의 각도다
const HUES = [262, 330, 12, 38, 150, 200];
const hueOf = (name) => HUES[[...name].reduce((n, c) => n * 31 + c.codePointAt(0), 7) % HUES.length];

// 프로필 사진이 없거나 불러오지 못하면 이름의 첫 글자를 보여준다. photo는 사진 번호나 방금 고른 사진의 주소.
// 곁의 이름이 프로필로 가는 단추일 때 of에 그 사람을 적으면 사진을 눌러도 간다
export const Avatar = ({ name = '', photo, size = '', of }) => {
  const [broken, setBroken] = useState(null);
  return (
    <span className={`av ${size}`} style={{ '--hue': hueOf(name) }} aria-hidden="true" onClick={of && (() => go(`person-${of}`))}>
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

// 누르면 그 사람의 프로필로 간다
export const To = ({ id, className = '', children }) => (
  <button type="button" className={`to ${className}`} onClick={() => go(`person-${id}`)}>{children}</button>
);

export const Aff = ({ children }) => (children ? <small className="aff">{children}</small> : null);

export const ShareBadge = ({ status }) => (
  <span className={`st ${{ open: '', reserved: 'b', done: 'c' }[status]}`}>{SHARE_STATUS[status]}</span>
);

export const Photo = ({ src, alt = '첨부 사진' }) => (src ? <img className="pic" src={src} alt={alt} loading="lazy" /> : null);

// 글에 붙은 사진들을 차례로 보여준다
export const Photos = ({ list, alt = '첨부 사진' }) => list.map((p, i) => <Photo key={p.id} src={p.url} alt={list.length > 1 ? `${alt} ${i + 1}` : alt} />);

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

// 화면 맨 아래의 큰 단추. 글을 올리거나 저장한다. note는 올리지 못했을 때 단추 위에 남겨 두는 까닭, tools는 단추 왼쪽에 두는 작은 도구
export const SubmitBar = ({ form, disabled, note, tools, children }) => (
  <div className="bar submit">{note}{tools}<button className="btn done" form={form} disabled={disabled}>{children}</button></div>
);

// 빠뜨리거나 잘못 적은 칸을 알린다. 까닭은 고칠 때까지 그 칸 바로 아래에 남고, 초점도 그 칸으로 간다.
// at에 칸을 적지 않으면 어느 칸의 탓도 아닌 실패(연결 끊김 등)이다. watch가 바뀌면 지운다
export function useWrong(watch) {
  const [wrong, setWrong] = useState(null);
  const clear = () => setWrong(null);
  useEffect(clear, [watch]);
  const fail = (text, at) => {
    setWrong({ text, at });
    const field = at && document.getElementById(at);
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: 'center' });
  };
  return {
    clear,
    fail,
    failed: (error, at) => fail(errorText(error) + (error?.code ? '' : ' 적은 내용은 그대로 있어요.'), at),
    on: (id) => ({ id, ...(wrong?.at === id && { 'aria-invalid': true, 'aria-describedby': `${id}-wrong` }) }),
    why: (id) => !!wrong && wrong.at === id && <p className="err" id={id && `${id}-wrong`} role="alert">{wrong.text}</p>,
  };
}

// 여러 칸을 적는 화면에서 키보드의 엔터를 누르면 올리지 않고 다음 칸으로 간다. 고르는 단추가 이어지면(stay) 키보드만 닫는다
export function enterMoves(e, stay) {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.defaultPrevented || e.nativeEvent.isComposing) return;
  e.preventDefault();
  const fields = [...e.currentTarget.querySelectorAll('input:not([type=file]), textarea, select')];
  const next = !stay && fields[fields.indexOf(e.target) + 1];
  if (next) next.focus();
  else e.target.blur();
}

// 비밀번호 칸. 적은 것을 눈으로 확인할 수 있다
export function Password({ id, label = '비밀번호', ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="pw">
      <input className="f" id={id} type={shown ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck="false" {...props} />
      <button type="button" aria-label={`${label} ${shown ? '숨기기' : '보기'}`} onClick={() => setShown(!shown)}>{shown ? '숨기기' : '보기'}</button>
    </div>
  );
}

// 전에 쓰다 만 것을 이어서 쓰고 있다고 알린다
// 한글 파일이나 PDF를 고르는 칸. onPick이 파일을 다 읽을 때까지 기다렸다가 다시 고를 수 있게 한다
export function FilePick({ label, hint, busy, onBusy, onPick }) {
  const { say } = useApp();
  async function pick(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    onBusy(true);
    try {
      await onPick(file);
    } catch (err) {
      say(err.code === 'locked' ? '암호가 걸린 파일이에요. 암호를 풀고 다시 골라주세요.' : '이 파일은 열 수 없어요. HWP나 PDF로 저장해주세요.');
    }
    onBusy(false);
  }
  return (
    <label className="photo pdf"><Icon name="file" /><span><b>{busy ? '파일을 읽는 중이에요' : label}</b><small>{hint}</small></span>
      <input type="file" accept=".hwp,.pdf,application/pdf,application/x-hwp,application/haansofthwp,application/vnd.hancom.hwp" disabled={busy} onChange={pick} /></label>
  );
}

export const Resume = ({ children, reset = '새로 쓰기', onReset }) => (
  <p className="resume"><span>{children}</span><button type="button" onClick={onReset}>{reset}</button></p>
);

// 오른쪽 아래에 떠 있는 단추
// 글을 내려 읽는 동안에는 동그랗게 줄어 글을 덜 가린다. round이면 언제나 동그랗다
export function Fab({ onClick, round, children }) {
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
      <button className={small || round ? 'plus small' : 'plus'} aria-label={children} onClick={onClick}><Icon name="plus" size={20} /><span>{children}</span></button>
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
  <div className="empty">불러오지 못했어요<button className="btn soft" onClick={onRetry}>다시 시도</button></div>
);

// 자료가 오기 전의 자리. 금방 오면 깜빡이지 않게 잠시 뒤에만 불러오는 중이라고 알리고, 오래 걸리면 다시 시도할 수 있게 한다.
// 자료가 있는데 새로 받지 못했으면 그대로 보여주되 전에 받은 것이라고 위에 알린다. 인터넷이 돌아오면 알아서 다시 받는다
export function Wait({ ready, failed, onRetry }) {
  const [slow, setSlow] = useState(false);
  const retry = useRef(onRetry);
  retry.current = onRetry;
  useEffect(() => {
    if (!failed) return undefined;
    const again = () => retry.current?.();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [!failed]);
  const waiting = !ready && !failed;
  useEffect(() => {
    if (!waiting || slow) return undefined;
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => { clearTimeout(timer); };
  }, [waiting, slow]);
  if (ready) {
    return failed ? <div className="stale" role="status"><span>연결이 원활하지 않아 전에 받은 내용을 보여드려요</span><button type="button" onClick={onRetry}>다시 시도</button></div> : null;
  }
  if (failed) return <Failed onRetry={onRetry} />;
  return (
    <div className="wait-load" role="status">
      <Icon name="refresh" size={24} />{slow ? '인터넷이 느린 것 같아요. 조금만 더 기다려주세요.' : '불러오는 중이에요'}
      {slow && onRetry && <button type="button" className="btn soft" onClick={() => { setSlow(false); onRetry(); }}>다시 시도</button>}
    </div>
  );
}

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

// 이름으로 사람 찾기. 사람이 많아도 화면이 길어지지 않게 앞의 몇 명만 보여주고 나머지는 이름으로 찾게 한다.
// 가장 자주 찾을 나와 같은 목장 사람을 먼저 보여주고, 목록을 내려도 찾는 칸은 위에 남는다
const SHOWN = 30;
export function PeopleFind({ people, onPick }) {
  const { me } = useApp();
  const [find, setFind] = useState('');
  const box = useRef(null);
  const near = (p) => !!me.aff && p.aff === me.aff;
  const found = findByName(people, find).sort((a, b) => near(b) - near(a));
  const toTop = () => box.current.scrollIntoView({ block: 'start' });
  return (
    <div className="find" ref={box}>
      <div className="findbar"><input className="f" type="search" enterKeyHint="search" autoComplete="off" aria-label="이름 찾기" placeholder="이름 찾기" value={find}
        onFocus={toTop} onChange={(e) => { setFind(e.target.value); toTop(); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} /></div>
      <div className="list found">{found.slice(0, SHOWN).map((p) => (
        <button key={p.id} type="button" className="al" onClick={() => onPick(p)}>
          <Avatar name={p.name} photo={p.avatar} /><span><b>{p.name}</b><Aff>{p.aff}</Aff></span>
        </button>
      ))}</div>
      <p className="t" role="status">{!found.length ? '찾는 이름이 없어요' : found.length > SHOWN && `${found.length}명 가운데 ${SHOWN}명만 보여요. 이름을 ${find.trim() ? '더 ' : ''}적어 찾아보세요.`}</p>
    </div>
  );
}

// 한 번 더 묻는 창. 되돌릴 수 없는 일(danger)은 주된 단추의 진한 보라를 쓰지 않고, 처음 초점도 닫기에 둔다.
// 실수로 누른 것을 막으려고 묻는 창(careful)도 엔터를 잇달아 쳐서 지나치지 않게 초점을 닫기에 둔다
export const Confirm = ({ label, note, ok, no = '닫기', danger, careful, busy, onOk, onClose, children }) => (
  <Sheet label={label} onClose={onClose}>
    <p>{children}{note && <span className="t">{note}</span>}</p>
    <button className={danger ? 'btn danger' : 'btn'} disabled={busy} onClick={onOk}>{ok}</button>
    <button className="btn g" data-safe={danger || careful} onClick={onClose}>{no}</button>
  </Sheet>
);

export const communityName = (c) => (c.is_dept ? c.name : `${c.name} 공동체`);

// 공동체를 고르면 그 공동체의 목장만 나온다. 교육부서는 목장 없이 부서만 고른다
export function FarmPicker({ org, value, onChange, wrong }) {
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
      <select className="f" {...wrong.on('community')} value={community ?? ''} onChange={(e) => choose(number(e))}>
        <option value="">공동체를 골라주세요</option>
        {depts.length ? <><optgroup label="공동체">{options(org.filter((c) => !c.is_dept))}</optgroup><optgroup label="교육부서">{options(depts)}</optgroup></> : options(org)}
      </select>
      {wrong.why('community')}
      {!chosen?.is_dept && <><label htmlFor="farm">목장</label>
      <select className="f" {...wrong.on('farm')} value={farm ?? ''} disabled={!community} onChange={(e) => onChange({ community, farm: number(e) })}>
        <option value="">{community ? '목장을 골라주세요' : '공동체를 먼저 골라주세요'}</option>
        {farms.map((f) => <option key={f.id} value={f.id}>{farmName(f)}</option>)}
      </select>{wrong.why('farm')}</>}
    </>
  );
}
export const realFarms = (community) => community.farms.filter((f) => !f.is_pastor);
export const farmName = (f) => f.name + (f.leader ? ` (${f.leader})` : '');

// 불러오기, 실패, 다시 시도를 한곳에서 다룬다
// load는 새로 받았으면 true를 돌려준다. 받아 둔 것이 있으면 failed는 그것이 새것이 아니라는 뜻이다
export function useLoad(fetch, deps = []) {
  const [data, setData] = useState(undefined);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const got = useRef(false);
  const load = async () => {
    const turn = ++latest.current;
    if (!got.current) setFailed(false);
    try {
      const next = await fetch();
      if (turn === latest.current) {
        got.current = true;
        setData(next);
        setFailed(false);
      }
      return true;
    } catch {
      if (turn === latest.current) setFailed(true);
      return false;
    }
  };
  useEffect(() => { load(); return () => { latest.current += 1; }; }, deps);
  return { data, setData, load, failed };
}
