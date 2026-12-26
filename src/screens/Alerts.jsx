import { useEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { when } from '../lib/format.js';
import { alertSubject, alertText, openAlert } from '../lib/alerts.js';
import { enablePush, PUSH_TEXT, pushState } from '../lib/push.js';
import { Aff, Avatar, BackHeader, Empty, Fab, Icon, Segments, ShareBadge, Thumb, useApp, useLoad, Wait } from '../ui.jsx';
import Pull from '../Pull.jsx';
import { Unread } from './Groups.jsx';

export default function Alerts({ tab, messages }) {
  const { badges } = useApp();
  const reload = useRef(null); // 지금 보이는 목록을 새로 받는 일
  const label = (name, n) => (n > 0 ? <>{name}<span className="un">{n > 99 ? '99+' : n}</span></> : name);
  return (
    <>
      <BackHeader title="알림·메시지" fallback={tab} />
      <Pull onRefresh={() => reload.current()} />
      <main>
        <Segments value={messages ? 'alerts-message' : 'alerts'} onChange={(to) => go(to, { replace: true })}
          options={[['alerts', label('최근 활동', messages ? badges.unread : 0)], ['alerts-message', label('메시지', badges.messages)]]} />
        <PushCard />
        {messages ? <Inbox reload={reload} /> : <Activity reload={reload} />}
      </main>
      {messages && <Fab onClick={() => go('newchat')}>새 채팅</Fab>}
    </>
  );
}

// 휴대폰 알림을 아직 켜지 않은 기기에만 보인다
export function PushCard({ children = '휴대폰 알림 켜기' }) {
  const { say } = useApp();
  const [state, setState] = useState(pushState);
  if (state !== 'off') return null;
  const turnOn = async () => {
    const result = await enablePush();
    say(PUSH_TEXT[result]);
    setState(result);
  };
  return <button className="btn soft push" onClick={turnOn}><Icon name="bell" size={20} />{children}</button>;
}

// 메시지함에서 고른 분류. 대화를 보고 돌아와도 그대로 둔다
const SHELVES = [['all', '전체'], ['talk', '일반 채팅'], ['deal', '나눔 채팅']];
let lastShelf = 'all';

function Inbox({ reload }) {
  const { badges, refreshBadges } = useApp();
  const { data, failed, load } = useLoad(api.getInbox);
  const [shelf, setShelf] = useState(lastShelf);
  const choose = (key) => { lastShelf = key; setShelf(key); };
  useEffect(() => { reload.current = load; });
  // 새 메시지가 오면 목록도 새로 받는다
  useEffect(() => { if (data) load(); }, [badges.messages]);
  useEffect(() => { refreshBadges(); }, []);
  if (!data) return <Wait ready={false} failed={failed} onRetry={load} />;
  const rows = [
    ...(shelf === 'deal' ? [] : data.rooms.map((r) => ({ ...r, to: `chat-${r.id}`, room: true }))),
    ...(shelf === 'deal' ? [] : data.people.map((p) => ({ ...p, to: `dm-${p.id}` }))),
    ...(shelf === 'talk' ? [] : data.deals.map((d) => ({ ...d, to: `deal-${d.id}`, deal: true }))),
  ].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  return (
    <>
      <Wait ready failed={failed} onRetry={load} />
      <div className="pick shelves">{SHELVES.map(([key, label]) => (
        <button key={key} className="chip" aria-pressed={key === shelf} onClick={() => choose(key)}>{label}</button>
      ))}</div>
      {rows.length > 0 && <div className="list">{rows.map((r) => (
        <button key={r.to} className={r.unread > 0 ? 'al talk fresh' : 'al talk'} onClick={() => go(r.to)}>
          {r.deal ? <Thumb src={r.photo}><Avatar name={r.name} photo={r.avatar} /></Thumb> : r.room ? <span className="av" aria-hidden="true"><Icon name="people" size={20} /></span> : <Avatar name={r.name} photo={r.avatar} />}
          <span><b>{r.name}</b>{r.deal && <span className="about">{r.share_status && r.share_status !== 'open' && <ShareBadge status={r.share_status} />}<span>{r.title}</span></span>}<span className="t">{r.body ? `${r.mine ? '나: ' : r.room ? `${r.author}: ` : ''}${r.body}` : '아직 대화가 없어요'}</span></span>
          <span className="t">{r.created_at && when(r.created_at)}<Unread count={r.unread} /></span>
        </button>
      ))}</div>}
      {rows.length === 0 && <Empty>{shelf === 'deal' ? <>아직 나눔 채팅이 없어요.<br />나눔 글에서 ‘나눔 채팅하기’를 누르면 여기에 모여요.</> : <>아직 메시지가 없어요.<br />‘새 채팅’에서 같은 모임 사람과 이야기할 수 있어요.</>}</Empty>}
    </>
  );
}

// 같은 모임 사람 가운데 골라 1:1 채팅을 시작한다
export function NewChat() {
  const { data: people, failed, load } = useLoad(api.listCircle);
  const [find, setFind] = useState('');
  const found = people?.filter((p) => p.name.includes(find.trim()));
  return (
    <>
      <BackHeader title="새 채팅" fallback="alerts-message" />
      <main>
        <Wait ready={!!people} failed={failed} onRetry={load} />
        {people?.length > 0 && <input className="f" aria-label="이름 찾기" placeholder="이름 찾기" value={find} onChange={(e) => setFind(e.target.value)} />}
        {found?.length > 0 && <div className="list" style={{ marginTop: 12 }}>{found.map((p) => (
          <button key={p.id} className="al" onClick={() => go(`dm-${p.id}`, { replace: true })}>
            <Avatar name={p.name} photo={p.avatar} /><span><b>{p.name}</b><Aff>{p.aff}</Aff></span>
          </button>
        ))}</div>}
        {found?.length === 0 && <Empty>{find.trim() ? '찾는 이름이 없어요' : '아직 같은 모임 사람이 없어요'}</Empty>}
      </main>
    </>
  );
}

function Activity({ reload }) {
  const { refreshBadges, loadMe } = useApp();
  const { data: alerts, failed, load } = useLoad(api.listAlerts);
  useEffect(() => { reload.current = load; });
  // 가입이 승인되었으면 들어간 모임 목록도 새로 받는다
  useEffect(() => {
    if (!alerts) return;
    refreshBadges();
    if (alerts.some((a) => a.kind === 'accept')) loadMe();
  }, [alerts]);

  return (
    <>
      <Wait ready={!!alerts} failed={failed} onRetry={load} />
        {alerts?.length === 0 && <Empty>아직 활동이 없어요.<br />내 글에 하트나 댓글이 달리면 여기에서 알려드려요.</Empty>}
        {alerts?.length > 0 && <div className="list">{alerts.map((a) => (
          <button key={a.id} className={`al ${a.is_read ? 'seen' : 'new'}`} onClick={() => openAlert(a)}>
            <Avatar name={a.actor} photo={a.avatar} />
            <span><b>{alertSubject(a)}</b>{alertText(a)}<span className="t">{when(a.created_at)}</span></span>
          </button>
        ))}</div>}
    </>
  );
}
