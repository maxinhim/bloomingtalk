import { createContext, useContext, useEffect, useRef } from 'react';
import logo from './assets/logo.png';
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
  bell: <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 20.5a2.2 2.2 0 0 0 4 0" />,
  heart: <path d="M12 20.5 4 12.6a5 5 0 0 1 8-6.1 5 5 0 0 1 8 6.1z" />,
  talk: <path d="M12 4c5 0 9 3.2 9 7.5S17 19 12 19c-.8 0-1.5-.1-2.2-.2L6 21v-3.6c-1.8-1.4-3-3.5-3-5.9C3 7.2 7 4 12 4z" />,
  down: <path d="m6 9 6 6 6-6" />,
  read: <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />,
  back: <path d="m15 4-8 8 8 8" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  send: <path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" />,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v12H3z" /><circle cx="12" cy="13.5" r="3.5" /></>,
};

export const Icon = ({ name, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
);

export const Avatar = ({ name = '', size = '' }) => <span className={`av ${size}`} aria-hidden="true">{[...name][0]}</span>;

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

export const ShareBadge = ({ status }) => (
  <span className={`st ${{ open: '', reserved: 'b', done: 'c' }[status]}`}>{SHARE_STATUS[status]}</span>
);

export const Photo = ({ src, alt = '첨부 사진' }) => (src ? <img className="pic" src={src} alt={alt} loading="lazy" /> : null);

export const BackHeader = ({ title, fallback, children }) => (
  <header>
    <button className="ic back" onClick={() => back(fallback)} aria-label="뒤로"><Icon name="back" /></button>
    <h1>{title}</h1>
    {children}
  </header>
);

const EMPTY_ART = { morning: emptyMorning, thanks: emptyThanks, share: emptyShare };

export const Empty = ({ art, children }) => (
  <div className="empty">
    {art ? <img className="art" src={EMPTY_ART[art]} alt="" /> : <Icon name="heart" size={30} />}
    {children}
  </div>
);

export const Failed = ({ onRetry }) => (
  <div className="empty">불러오지 못했어요.<button className="link" onClick={onRetry}>다시 시도</button></div>
);

export function Sheet({ label, onClose, children }) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement;
    const buttons = () => [...box.current.querySelectorAll('button')];
    buttons()[0]?.focus();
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
  return (
    <div id="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box}>{children}</div>
    </div>
  );
}
