import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { clock, dayName, errorText } from '../lib/format.js';
import { clearNote, onPush } from '../lib/push.js';
import { Aff, Avatar, BackHeader, Empty, Icon, ShareBadge, Thumb, To, useApp, useLoad, Wait } from '../ui.jsx';
import { loadGroup, RoomHeader } from './Groups.jsx';

// 새 대화를 물어보는 간격(초). 대화가 뜸하면 길게 해서 무료 사용량을 아낀다
const WAITS = [[60, 1], [180, 2], [600, 5], [Infinity, 15]];
const PAGE = 100;

export default function Chat({ id }) {
  const { me } = useApp();
  const { data: group, failed, load } = useLoad(() => loadGroup(id), [id]);
  const joined = me.groups.includes(id);
  const room = useMemo(() => ({ tag: `chat-${id}`, get: (range) => api.getChat(id, range), say: (body) => api.say(id, body) }), [id]);
  return (
    <>
      <RoomHeader group={group} />
      {group && joined ? <Talk key={id} room={room} /> : (
        <main>
          <Wait ready={group !== undefined} failed={failed} onRetry={load} />
          {group !== undefined && !joined && <Empty>모임에 들어온 사람만 볼 수 있어요</Empty>}
        </main>
      )}
    </>
  );
}

// 1:1 채팅
export function Direct({ id, tab }) {
  const { data: person, failed, load } = useLoad(() => api.getPerson(id), [id]);
  const room = useMemo(() => ({ tag: `dm-${id}`, get: (range) => api.getDirect(id, range), say: (body) => api.sayDirect(id, body) }), [id]);
  return (
    <>
      <BackHeader title={person ? <To id={id}>{person.name}<Aff>{person.aff}</Aff></To> : ''} fallback={tab} />
      {person ? <Talk key={id} room={room} person={person} closed={!person.active} /> : (
        <main>{person === null ? <Empty>찾을 수 없는 사람이에요</Empty> : <Wait ready={false} failed={failed} onRetry={load} />}</main>
      )}
    </>
  );
}

// 나눔 채팅. 어떤 물건에 대한 대화인지 위쪽에 늘 보인다
export function Deal({ id }) {
  const { data: deal, failed, load } = useLoad(() => api.getDeal(id), [id]);
  const room = useMemo(() => ({ tag: `deal-${id}`, get: (range) => api.getDealChat(id, range), say: (body) => api.sayDeal(id, body) }), [id]);
  return (
    <>
      <BackHeader title={deal ? <To id={deal.other_id}>{deal.name}<Aff>{deal.aff}</Aff></To> : ''} fallback="alerts-message" />
      {deal ? (
        <>
          <button className="goods" disabled={!deal.post_id} onClick={() => go(`post-${deal.post_id}`)}>
            <Thumb src={deal.photo} />
            <span><b>{deal.title}</b><span className="t">{deal.post_id ? deal.place || '나눔 글 보기' : '삭제된 나눔 글이에요'}</span></span>
            {deal.post_id && <><ShareBadge status={deal.share_status} /><Icon name="next" size={18} /></>}
          </button>
          <Talk key={id} room={room} person={deal} closed={!deal.active} />
        </>
      ) : <main>{deal === null ? <Empty>찾을 수 없는 대화예요</Empty> : <Wait ready={false} failed={failed} onRetry={load} />}</main>}
    </>
  );
}

// 나눔 글에서 채팅을 연다. 첫 대화면 입력창에 인사를 미리 적어 두고, 쓰던 글이 있으면 그대로 둔다
export async function openDeal(post) {
  const { id, fresh } = await api.openDeal(post.id);
  const draft = `draft-deal-${id}`;
  if (fresh && !localStorage.getItem(draft)) localStorage.setItem(draft, `'${post.title}' 나눔 글을 보고 연락드려요.`);
  go(`deal-${id}`);
}

function Talk({ room, person, closed }) {
  const { say } = useApp();
  const draft = `draft-${room.tag}`;
  const [messages, setMessages] = useState(null);
  const [older, setOlder] = useState(false);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState(() => localStorage.getItem(draft) ?? '');
  const [busy, setBusy] = useState(false);
  const view = useRef(null);
  const input = useRef(null);
  const last = useRef(0);
  const active = useRef(Date.now());
  const asking = useRef(null);
  const atEnd = useRef(true);
  const keep = useRef(null);

  // 같은 대화를 두 번 받지 않게 앞선 요청이 끝난 뒤에 묻는다
  const pull = useCallback(async () => {
    await asking.current;
    asking.current = (async () => {
      try {
        const rows = await room.get(last.current ? { after: last.current } : {});
        if (!last.current) setOlder(rows.length === PAGE);
        if (rows.length) {
          last.current = rows.at(-1).id;
          active.current = Date.now();
        }
        setMessages((old) => (rows.length || !old ? [...(old ?? []), ...rows] : old));
        if (rows.length) clearNote(room.tag);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    })();
    return asking.current;
  }, [room]);

  useEffect(() => {
    let timer;
    let stopped = false;
    const loop = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      await pull();
      if (stopped) return;
      const idle = (Date.now() - active.current) / 1000;
      clearTimeout(timer);
      timer = setTimeout(loop, WAITS.find(([until]) => idle < until)[1] * 1000);
    };
    const onShow = () => {
      if (document.visibilityState !== 'visible') return clearTimeout(timer);
      active.current = Date.now();
      loop();
    };
    loop();
    // 휴대폰 알림이 오면 기다리지 않고 바로 받는다
    const off = onPush((tag) => { if (tag === room.tag) onShow(); });
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      off();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [pull, room]);

  // 맨 아래를 보고 있을 때만 새 대화를 따라 내려간다. 지난 대화를 붙이면 보던 자리를 지킨다
  useLayoutEffect(() => {
    if (!view.current) return;
    if (keep.current !== null) {
      view.current.scrollTop += view.current.scrollHeight - keep.current;
      keep.current = null;
    } else if (atEnd.current) view.current.scrollTop = view.current.scrollHeight;
  }, [messages, failed]);

  async function loadOlder() {
    try {
      const rows = await room.get({ before: messages[0].id });
      keep.current = view.current.scrollHeight;
      setOlder(rows.length === PAGE);
      setMessages((old) => [...rows, ...old]);
    } catch (e) {
      say(errorText(e));
    }
  }

  const write = (value) => {
    setText(value);
    active.current = Date.now();
    localStorage.setItem(draft, value);
  };

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    input.current.focus();
    if (!body || busy) return;
    setBusy(true);
    try {
      await room.say(body);
      write('');
      atEnd.current = true;
      await pull();
    } catch (err) {
      say(errorText(err));
    }
    setBusy(false);
  }

  let day;
  let author;
  return (
    <>
      <main className="chat" ref={view} onScroll={({ currentTarget: v }) => { atEnd.current = v.scrollHeight - v.scrollTop - v.clientHeight < 60; }}>
        <Wait ready={!!messages} failed={failed} onRetry={pull} />
        {older && <button className="link" onClick={loadOlder}>지난 대화 더 보기</button>}
        {messages?.length === 0 && <p className="day">{text ? '아래에 적어 둔 인사를 확인하고 화살표를 눌러 보내세요' : '첫 인사를 건네보세요'}</p>}
        {messages?.map((m) => {
          const newDay = dayName(m.created_at) !== day;
          const next = m.author_id === author && !newDay;
          day = dayName(m.created_at);
          author = m.author_id;
          return (
            <div key={m.id}>
              {newDay && <p className="day">{day}</p>}
              <div className={`msg ${m.mine ? 'my' : ''} ${next ? 'next' : ''}`}>
                {!m.mine && <Avatar name={person?.name ?? m.author} photo={person ? person.avatar : m.avatar} size="s" of={m.author_id} />}
                <div>
                  {!m.mine && !next && !person && <To id={m.author_id} className="nm"><b>{m.author}</b></To>}
                  <div className="line"><span className="bub">{m.body}</span><time>{clock(m.created_at)}</time></div>
                </div>
              </div>
            </div>
          );
        })}
      </main>
      {closed ? <p className="bar t">지금은 대화할 수 없는 사람이에요</p> : <form className="bar" onSubmit={send}>
        <input ref={input} value={text} onChange={(e) => write(e.target.value)} maxLength={500} autoComplete="off" aria-label="메시지" placeholder="메시지를 입력하세요" />
        <button className={text.trim() ? 'send' : 'send idle'} aria-label="메시지 보내기"><Icon name="send" /></button>
      </form>}
    </>
  );
}
