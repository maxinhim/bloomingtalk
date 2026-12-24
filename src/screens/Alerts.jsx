import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { when } from '../lib/format.js';
import { KINDS } from '../lib/kinds.js';
import { getItem, itemLabel } from '../../shared/shop.js';
import { enablePush, PUSH_TEXT, pushState } from '../lib/push.js';
import { Aff, Avatar, BackHeader, Empty, Fab, Failed, Icon, Segments, useApp, useLoad } from '../ui.jsx';
import { Unread } from './Groups.jsx';
import { openBox } from './Shop.jsx';

const place = (a) => (a.post_kind === 'comm' ? '모임' : KINDS[a.post_kind].name);
const TEXT = {
  like: (a) => `님이 내 ${place(a)} 글을 좋아해요`,
  comment: (a) => `님이 내 ${place(a)} 글에 댓글을 남겼어요`,
  reply: (a) => `님이 함께 이야기한 ${place(a)} 글에 댓글을 남겼어요`,
  gift: (a) => `님이 ${getItem(a.item) ? itemLabel(getItem(a.item)) : '선물'}을(를) 선물했어요`,
  apply: (a) => `님이 ${a.group_name}에 가입을 신청했어요`,
  accept: (a) => `님이 ${a.group_name} 가입을 승인했어요`,
  ride_ask: (a) => `님이 ${a.ride} ${a.item}`,
  ride_plan: (a) => ` ${a.item}`,
  ride_off: () => ' 운행이 취소되었어요',
};
// 운행 소식은 보낸 관리자 대신 어떤 운행인지를 앞세운다
const subject = (a) => ({ ride_plan: a.ride, ride_off: a.item }[a.kind] ?? a.actor);
const open = (a) => {
  if (a.kind === 'gift') openBox();
  else if (a.kind === 'apply') go(`people-${a.group_id}`);
  else if (a.kind === 'accept') go(`chat-${a.group_id}`);
  else if (a.kind === 'ride_off') go('rides');
  else if (a.ride_id) go(`ride-${a.ride_id}`);
  else go(`post-${a.post_id}`);
};

export default function Alerts({ tab, messages }) {
  const { badges } = useApp();
  const label = (name, n) => (n > 0 ? <>{name}<span className="un">{n > 99 ? '99+' : n}</span></> : name);
  return (
    <>
      <BackHeader title="알림·메시지" fallback={tab} />
      <main>
        <Segments value={messages ? 'alerts-message' : 'alerts'} onChange={(to) => go(to, { replace: true })}
          options={[['alerts', label('최근 활동', messages ? badges.unread : 0)], ['alerts-message', label('메시지', badges.messages)]]} />
        <PushCard />
        {messages ? <Inbox /> : <Activity />}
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

function Inbox() {
  const { badges, refreshBadges } = useApp();
  const { data, failed, load } = useLoad(api.getInbox);
  // 새 메시지가 오면 목록도 새로 받는다
  useEffect(() => { if (data) load(); }, [badges.messages]);
  useEffect(() => { refreshBadges(); }, []);
  if (!data) return failed && <Failed onRetry={load} />;
  const rows = [
    ...data.rooms.map((r) => ({ ...r, to: `chat-${r.id}`, room: true })),
    ...data.people.map((p) => ({ ...p, to: `dm-${p.id}` })),
  ].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  return (
    <>
      {rows.length > 0 && <div className="list">{rows.map((r) => (
        <button key={r.to} className="al talk" onClick={() => go(r.to)}>
          {r.room ? <span className="av" aria-hidden="true"><Icon name="people" size={20} /></span> : <Avatar name={r.name} photo={r.avatar} />}
          <span><b>{r.name}</b><span className="t">{r.body ? `${r.mine ? '나: ' : r.room ? `${r.author}: ` : ''}${r.body}` : '아직 대화가 없어요'}</span></span>
          <span className="t">{r.created_at && when(r.created_at)}<Unread count={r.unread} /></span>
        </button>
      ))}</div>}
      {rows.length === 0 && <Empty>아직 메시지가 없어요.</Empty>}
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
        {failed && <Failed onRetry={load} />}
        {people?.length > 0 && <input className="f" aria-label="이름 찾기" placeholder="이름 찾기" value={find} onChange={(e) => setFind(e.target.value)} />}
        {found?.length > 0 && <div className="list" style={{ marginTop: 12 }}>{found.map((p) => (
          <button key={p.id} className="al" onClick={() => go(`dm-${p.id}`, { replace: true })}>
            <Avatar name={p.name} photo={p.avatar} /><span><b>{p.name}</b><Aff>{p.aff}</Aff></span>
          </button>
        ))}</div>}
        {found?.length === 0 && <Empty>{find.trim() ? '찾는 이름이 없어요.' : '아직 같은 모임 사람이 없어요.'}</Empty>}
      </main>
    </>
  );
}

function Activity() {
  const { refreshBadges, loadMe } = useApp();
  const { data: alerts, failed, load } = useLoad(api.listAlerts);
  // 가입이 승인되었으면 들어간 모임 목록도 새로 받는다
  useEffect(() => {
    if (!alerts) return;
    refreshBadges();
    if (alerts.some((a) => a.kind === 'accept')) loadMe();
  }, [alerts]);

  return (
    <>
      {failed && <Failed onRetry={load} />}
        {alerts?.length === 0 && <Empty>아직 활동이 없어요.</Empty>}
        {alerts?.length > 0 && <div className="list">{alerts.map((a) => (
          <button key={a.id} className={`al ${a.is_read ? '' : 'new'}`} onClick={() => open(a)}>
            <Avatar name={a.actor} photo={a.avatar} />
            <span><b>{subject(a)}</b>{TEXT[a.kind](a)}<span className="t">{when(a.created_at)}</span></span>
          </button>
        ))}</div>}
    </>
  );
}
