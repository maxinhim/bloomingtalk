import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import * as api from '../lib/api.js';
import { readBulletin } from '../lib/bulletin.js';
import { back } from '../lib/router.js';
import { monthDay, sundayOf, today, weekday } from '../lib/dates.js';
import { toEvent } from '../lib/schedule.js';
import { BackHeader, Empty, enterMoves, FilePick, Icon, Resume, SubmitBar, useApp, useWrong, Wait } from '../ui.jsx';
import { forget } from './Feed.jsx';

let keys = 0;
const withKeys = (items) => items.map((x) => ({ ...x, key: ++keys }));

// 이 광고가 메인 화면의 어디에 나올지. '일정 1월 6일(수) ~ 1월 15일(금)'이나 '알려드려요'
const dayOf = (date) => `${monthDay(date)}(${'일월화수목금토'[weekday(date)]})`;
function Kind({ item, week }) {
  const event = week && toEvent(item, week);
  return <p className="kind">{event ? <><b>일정</b> {dayOf(event.date)}{event.until !== event.date && ` ~ ${event.until ? dayOf(event.until) : ''}`}</> : '알려드려요'}</p>;
}

// 올리기 전에 화면을 나가도 적던 것을 이 기기에 남겨 둔다. was는 고치기 시작할 때 올라와 있던 광고다
function readDraft(key, was) {
  try {
    const kept = JSON.parse(localStorage.getItem(key));
    return kept?.was === was ? kept : null;
  } catch {
    return null;
  }
}

// 관리자용. adding이면 새 주보를 올린다. 주보(한글 파일이나 PDF)를 고르면 '교회 광고'를 채워준다.
// 아니면 지금 올라와 있는 광고를 직접 고친다
export default function NoticeForm({ adding }) {
  const DRAFT = adding ? 'draft-notice-new' : 'draft-notice';
  const { me, say } = useApp();
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [resumed, setResumed] = useState(false);
  const was = useRef({}); // 올라와 있는 광고. text는 그것을 견주어 볼 글
  const wrong = useWrong(d);

  const load = async () => {
    setFailed(false);
    try {
      const now = await api.getNotice();
      const base = (!adding && now) || { week: sundayOf(today()), items: [] };
      was.current = { base, text: adding ? 'new' : JSON.stringify(now), week: now?.week };
      const kept = readDraft(DRAFT, was.current.text);
      setResumed(!!kept);
      setD({ ...base, ...(kept && { id: kept.id ?? undefined, week: kept.week }), items: withKeys((kept ?? base).items) });
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { if (me.is_admin) load(); }, []);
  // 고친 것을 모두 이리로 보낸다
  const edit = (change) => setD((prev) => {
    const next = { ...prev, ...change(prev) };
    localStorage.setItem(DRAFT, JSON.stringify({ was: was.current.text, id: next.id ?? null, week: next.week, items: next.items.map(({ title, body }) => ({ title, body })) }));
    return next;
  });
  function startOver() {
    const old = d;
    localStorage.removeItem(DRAFT);
    setResumed(false);
    setD({ ...was.current.base, items: withKeys(was.current.base.items) });
    say(adding ? '적던 광고를 비웠어요' : '올라와 있는 광고로 되돌렸어요', { label: '다시 이어 쓰기', run: () => edit(() => ({ ...old, id: old.id })) });
  }

  async function pick(file) {
    const { items, week } = await readBulletin(file);
    if (!items.length) return say("이 파일에서 '교회 광고'를 찾지 못했어요. 아래에 직접 적어주세요.");
    edit(() => ({ week: week ?? sundayOf(today()), items: withKeys(items) }));
    const events = items.filter((x) => toEvent(x, week ?? sundayOf(today()))).length;
    say(`광고 ${items.length}개를 가져왔어요. 일정 ${events}개, 알려드려요 ${items.length - events}개예요.`);
  }

  async function submit(e) {
    e.preventDefault();
    const items = d.items.filter((x) => x.title.trim() || x.body.trim()).map(({ title, body }) => ({ title, body }));
    if (!items.length) return wrong.fail('광고를 하나 이상 적어주세요');
    const bare = d.items.find((x) => !x.title.trim() && x.body.trim());
    if (bare) return wrong.fail('이 광고의 제목을 적어주세요', `entry-${bare.key}`);
    const long = d.items.find((x) => x.body.trim().length > 1000);
    if (long) return wrong.fail('내용이 1000자를 넘어요. 줄이거나 광고를 나눠주세요', `entry-${long.key}`);
    setBusy(true);
    try {
      await api.saveNotice({ id: d.id, week: d.week, items });
      localStorage.removeItem(DRAFT);
      forget('home');
      say('메인 화면의 광고를 바꿨어요');
      back('home');
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  const change = (key, value) => edit((prev) => ({ items: prev.items.map((x) => (x.key === key ? { ...x, ...value } : x)) }));
  function add() {
    const [item] = withKeys([{ title: '', body: '' }]);
    flushSync(() => edit((prev) => ({ items: [...prev.items, item] })));
    document.getElementById(`entry-${item.key}`).focus();
  }
  function drop(item, at) {
    edit((prev) => ({ items: prev.items.filter((x) => x !== item) }));
    say(`${item.title.trim() ? `'${item.title.trim()}' 광고를` : '광고를'} 뺐어요`, { label: '되돌리기', run: () => edit((prev) => ({ items: prev.items.toSpliced(at, 0, item) })) });
  }
  const title = adding ? '주보 추가' : '광고 직접 수정';
  if (!me.is_admin) return <><BackHeader title={title} fallback="home" /><main><Empty>관리자만 쓸 수 있어요</Empty></main></>;
  return (
    <>
      <BackHeader title={title} fallback="home" />
      <main>
        <Wait ready={d} failed={failed} onRetry={load} />
        {d && (
          <form id="notice" onSubmit={submit} onKeyDown={enterMoves}>
            {resumed && <Resume reset={adding ? '새로 쓰기' : '되돌리기'} onReset={startOver}>아직 올리지 않은 내용이에요</Resume>}
            {adding && <FilePick label="주보 파일 고르기" hint="한글이나 PDF에서 교회 광고만 가져와요" busy={reading} onBusy={setReading} onPick={pick} />}
            <label htmlFor="week">주보 날짜</label>
            <input className="f" id="week" type="date" required value={d.week} onChange={(e) => edit(() => ({ week: e.target.value }))} />
            {adding && d.week === was.current.week && <p className="t how after">{monthDay(d.week)} 주보는 이미 올라와 있어요. 올리면 이 내용으로 바뀌어요.</p>}
            <p className="lab">광고 {d.items.length > 0 && `${d.items.length}개`}</p>
            <p className="t how"><b>12월 31일</b>이나 <b>12/31</b>처럼 날짜가 있으면 ‘일정’에, 없으면 ‘알려드려요’에 나와요. 날짜가 여러 개면 광고를 나눠 적어주세요</p>
            {d.items.map((x, i) => (
              <div className="entry" key={x.key}>
                <Kind item={x} week={d.week} />
                <input {...wrong.on(`entry-${x.key}`)} aria-label={`광고 ${i + 1} 제목`} placeholder="제목" maxLength={60} value={x.title} onChange={(e) => change(x.key, { title: e.target.value })} />
                <button type="button" aria-label={`광고 ${i + 1} 빼기`} onClick={() => drop(x, i)}>빼기</button>
                <textarea aria-label={`광고 ${i + 1} 내용`} placeholder="내용" maxLength={1000} rows={2} value={x.body} onChange={(e) => change(x.key, { body: e.target.value })} />
                {wrong.why(`entry-${x.key}`)}
              </div>
            ))}
            {d.items.length < 40 && <button type="button" className="btn soft add" onClick={add}><Icon name="plus" size={22} />광고 추가</button>}
          </form>
        )}
      </main>
      {d && <SubmitBar form="notice" disabled={busy || reading} note={wrong.why()}>{busy ? (adding ? '올리는 중' : '저장하는 중') : adding ? '올리기' : '저장'}</SubmitBar>}
    </>
  );
}
