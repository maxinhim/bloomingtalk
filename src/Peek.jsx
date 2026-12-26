import { useEffect, useRef, useState } from 'react';
import { alertSubject, alertText, openAlert } from './lib/alerts.js';
import { go } from './lib/router.js';
import { Avatar, Icon, Thumb, useApp } from './ui.jsx';

// 새 알림 미리보기. 종 아래에 말풍선이 잠깐 떴다가 사라진다. 이 기기에서 이미 띄운 것은 다시 띄우지 않는다
const SHOW = 6000;
const load = () => JSON.parse(localStorage.getItem('peeked'));
export const peeked = () => ({ activity: 0, room: 0, direct: 0, deal: 0, ...load() });

export const peekOn = () => localStorage.getItem('peek') !== 'off';
export const setPeek = (on) => localStorage.setItem('peek', on ? 'on' : 'off');

// 새로 온 것 가운데 가장 나중 것 하나를 고르고, 모두 띄운 것으로 적어 둔다
function pick(news) {
  const first = !load();
  const seen = peeked();
  const fresh = Object.entries(news).filter(([type, n]) => n && n.id > seen[type]);
  if (fresh.length || first) localStorage.setItem('peeked', JSON.stringify({ ...seen, ...Object.fromEntries(fresh.map(([type, n]) => [type, n.id])) }));
  // 처음 쓰는 기기에서는 전에 쌓인 알림을 띄우지 않는다
  if (first || !fresh.length || !peekOn()) return null;
  const [type, n] = fresh.sort(([, a], [, b]) => b.created_at.localeCompare(a.created_at))[0];
  if (type === 'activity') return { icon: <Avatar name={n.actor} photo={n.avatar} size="s" />, title: alertSubject(n), body: alertText(n).trim().replace(/^님이 /, ''), open: () => openAlert(n) };
  if (type === 'room') return { icon: <span className="av s" aria-hidden="true"><Icon name="people" size={17} /></span>, title: n.name, body: `${n.author}: ${n.body}`, open: () => go(`chat-${n.group_id}`) };
  if (type === 'deal') return { icon: <Thumb src={n.photo_id && `/api/photo?id=${n.photo_id}`} />, title: `${n.name} · ${n.title}`, body: n.body, open: () => go(`deal-${n.deal_id}`) };
  return { icon: <Avatar name={n.name} photo={n.avatar} size="s" />, title: n.name, body: n.body, open: () => go(`dm-${n.from_id}`) };
}

export default function Peek() {
  const { badges: { news } } = useApp();
  const [shown, setShown] = useState(null);
  // 화면을 옮기기 전에 받은 소식은 그새 읽었을 수 있어, 이 화면에서 새로 받은 것만 띄운다
  const old = useRef(news);
  useEffect(() => {
    if (!news || news === old.current) return;
    old.current = news;
    const next = pick(news);
    if (next) setShown({ ...next, key: Date.now() });
  }, [news]);
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => setShown(null), SHOW);
    return () => clearTimeout(timer);
  }, [shown]);
  return (
    <div className="peeks" role="status">
      {shown && (
        <button key={shown.key} className="bubble" style={{ '--show': `${SHOW}ms` }} onClick={() => { setShown(null); shown.open(); }}>
          {shown.icon}<span><b>{shown.title}</b><span>{shown.body}</span></span>
        </button>
      )}
    </div>
  );
}
