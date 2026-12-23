import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { clock, dayName, errorText } from '../lib/format.js';
import { Avatar, Empty, Failed, Icon, useApp, useLoad } from '../ui.jsx';
import { loadGroup, RoomHeader, RoomTabs } from './Groups.jsx';

// 새 대화를 물어보는 간격(초). 대화가 뜸하면 길게 해서 무료 사용량을 아낀다
const WAITS = [[60, 3], [300, 8], [Infinity, 20]];
const PAGE = 100;

export default function Chat({ id }) {
  const { me } = useApp();
  const { data: group, failed, load } = useLoad(() => loadGroup(id), [id]);
  const joined = me.groups.includes(id);
  return (
    <>
      <RoomHeader group={group} />
      {group && joined ? <Talk key={id} group={group} /> : (
        <main>
          {failed && <Failed onRetry={load} />}
          {group !== undefined && !joined && <Empty>모임에 들어온 사람만 볼 수 있어요.</Empty>}
        </main>
      )}
    </>
  );
}

function Talk({ group }) {
  const { say } = useApp();
  const draft = `draft-chat-${group.id}`;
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
        const rows = await api.getChat(group.id, last.current ? { after: last.current } : {});
        if (!last.current) setOlder(rows.length === PAGE);
        if (rows.length) {
          last.current = rows.at(-1).id;
          active.current = Date.now();
        }
        setMessages((old) => (rows.length || !old ? [...(old ?? []), ...rows] : old));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    })();
    return asking.current;
  }, [group.id]);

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
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [pull]);

  // 맨 아래를 보고 있을 때만 새 대화를 따라 내려간다. 지난 대화를 붙이면 보던 자리를 지킨다
  useLayoutEffect(() => {
    if (!view.current) return;
    if (keep.current !== null) {
      view.current.scrollTop += view.current.scrollHeight - keep.current;
      keep.current = null;
    } else if (atEnd.current) view.current.scrollTop = view.current.scrollHeight;
  }, [messages]);

  async function loadOlder() {
    try {
      const rows = await api.getChat(group.id, { before: messages[0].id });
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
      await api.say(group.id, body);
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
        <div className="chatseg"><RoomTabs group={group} tab="chat" /></div>
        {failed && !messages && <Failed onRetry={pull} />}
        {older && <button className="link" onClick={loadOlder}>지난 대화 더 보기</button>}
        {messages?.length === 0 && <p className="day">첫 인사를 건네보세요</p>}
        {messages?.map((m) => {
          const newDay = dayName(m.created_at) !== day;
          const next = m.author_id === author && !newDay;
          day = dayName(m.created_at);
          author = m.author_id;
          return (
            <div key={m.id}>
              {newDay && <p className="day">{day}</p>}
              <div className={`msg ${m.mine ? 'my' : ''} ${next ? 'next' : ''}`}>
                {!m.mine && <Avatar name={m.author} photo={m.avatar} size="s" />}
                <div>
                  {!m.mine && !next && <b>{m.author}</b>}
                  <div className="line"><span className="bub">{m.body}</span><time>{clock(m.created_at)}</time></div>
                </div>
              </div>
            </div>
          );
        })}
      </main>
      <form className="bar" onSubmit={send}>
        <input ref={input} value={text} onChange={(e) => write(e.target.value)} maxLength={500} autoComplete="off" aria-label="메시지" placeholder="메시지를 입력하세요" />
        <button className="send" aria-label="메시지 보내기"><Icon name="send" /></button>
      </form>
    </>
  );
}
