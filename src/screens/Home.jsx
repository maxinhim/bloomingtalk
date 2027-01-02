import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { PHONE, phoneFor, splitLead, telOf } from '../lib/notices.js';
import { toEvent } from '../lib/schedule.js';
import { monthDay, sundayOf, today } from '../lib/dates.js';
import { Confirm, DateBox, Empty, Fab, Icon, Sheet, useApp, Wait } from '../ui.jsx';
import AppHeader from '../AppHeader.jsx';
import NewsTabs, { useNewsSwipe } from '../NewsTabs.jsx';
import Pull from '../Pull.jsx';
import { remember, useRemembered } from './Feed.jsx';

const withCalls = (text) => text.split(PHONE).map((x, i) => (i % 2 ? <a key={i} href={telOf(x)}>{x}</a> : x));
const Body = ({ children }) => (children ? <p>{withCalls(children)}</p> : null);

// 번호를 알면 단추 전체가 전화 걸기가 된다
function Inquiry({ contact, tel }) {
  const words = (who) => <><Icon name="phone" size={14} /><span>{contact.label}: {who}</span></>;
  return tel ? <a className="inquiry" href={tel}>{words(contact.who)}</a> : <span className="inquiry">{words(withCalls(contact.who))}</span>;
}

// 두 줄까지만 보여주고, 넘치면 '더 보기'로 펼친다
function Brief({ children, contact, tel }) {
  const box = useRef(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const p = box.current;
    if (!p || open) return undefined;
    const measure = () => box.current && setLong(p.scrollHeight > p.clientHeight + 1);
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [children, open]);
  return (
    <>
      {children && <p ref={box} className={open ? '' : 'brief'}>{withCalls(children)}</p>}
      {long && <button className="unfold" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '접기' : '더 보기'}<Icon name="down" size={14} /></button>}
      {contact && <Inquiry contact={contact} tel={tel} />}
    </>
  );
}

function Lead({ children }) {
  const { time, place, rest } = splitLead(children);
  return (
    <p className="when">
      {time && <span className="time"><Icon name="clock" size={16} />{time}</span>}
      {place && <span><Icon name="pin" size={16} />{place}</span>}
      {rest && <span>{rest}</span>}
    </p>
  );
}

function Event({ event: e }) {
  const isToday = e.date === today();
  return (
    <li className={`ev ${isToday ? 'today' : ''}`}>
      <DateBox date={e.date} />
      <div>
        <h3>{e.title}{isToday && <span className="st">오늘</span>}</h3>
        {e.lead && <Lead>{e.lead}</Lead>}
        <Brief contact={e.contact} tel={e.contact && phoneFor(e.contact, `${e.lead}\n${e.body}`)}>{e.body}</Brief>
      </div>
    </li>
  );
}

// 오늘 일정, 이어지고 있는 일정, 다가올 일정 순서로 보여주고 지난 일정은 아래에 접어 둔다
function Events({ events }) {
  const [open, setOpen] = useState(false);
  const now = today();
  const isPast = (e) => !!e.until && e.until < now;
  const rank = (e) => (e.date === now ? 0 : e.date < now ? 1 : 2);
  const coming = events.filter((e) => !isPast(e)).sort((a, b) => rank(a) - rank(b));
  const past = events.filter(isPast);
  return (
    <section className="news"><h2>일정</h2>
      {coming.length > 0 ? <ul>{coming.map((e, i) => <Event key={i} event={e} />)}</ul> : <p className="none">다가오는 일정이 없어요</p>}
      {past.length > 0 && <button className="pasts" aria-expanded={open} onClick={() => setOpen(!open)}>지난 일정 {open ? '접기' : `보기 (${past.length})`}<Icon name="down" size={18} /></button>}
      {open && <ul className="past">{past.map((e, i) => <Event key={i} event={e} />)}</ul>}
    </section>
  );
}

export default function Home() {
  const { me, badges, refreshBadges } = useApp();
  const [menu, setMenu] = useState(null); // 'manage'는 광고 관리, 'replace'는 새 주보를 올리기 전의 경고
  remember('home');
  const fetch = useCallback(async () => {
    refreshBadges();
    const notice = await api.getNotice();
    if (notice?.fresh) refreshBadges(); // 본 것으로 적힌 뒤에 다시 받아야 새 광고 표시가 사라진다
    return { notice };
  }, [refreshBadges]);
  const { data, failed, load, main } = useRemembered('home', 'all', fetch);
  // 이 화면을 보고 있을 때 새 광고가 올라오면 바로 바꿔 보여준다
  useEffect(() => { if (badges.notice_new) load(); }, [badges.notice_new, load]);
  const swipe = useNewsSwipe('home');
  const notice = data?.notice;
  const all = notice?.items.map((item) => toEvent(item, notice.week) ?? item) ?? [];
  const events = all.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date));
  const news = all.filter((x) => !x.date);

  return (
    <>
      <AppHeader tab="home" title="사톡" />
      <Pull onRefresh={load} />
      <main {...main} {...swipe}>
        <NewsTabs value="home" />
        <Wait ready={data} failed={failed} onRetry={load} />
        {data && (
          <div className="hometop">
            <h2>{!notice || notice.week >= sundayOf(today()) ? '이번 주 교회 광고' : '교회 광고'}</h2>
            {notice && <span className="t">{monthDay(notice.week)} 주보</span>}
          </div>
        )}
        {data && !notice && <Empty art="thanks">아직 올라온 광고가 없어요.<br />{me.is_admin ? '아래 광고 관리에서 주보 파일로 올릴 수 있어요.' : '주보의 교회 광고가 올라오면 여기에서 볼 수 있어요.'}</Empty>}
        {events.length > 0 && <Events events={events} />}
        {news.length > 0 && (
          <section className="news notes"><h2>알려드려요</h2>
            <ul>{news.map((x, i) => <li key={i}><h3><span className="no">{i + 1}</span><span>{x.title}</span></h3><Body>{x.body}</Body></li>)}</ul>
          </section>
        )}
      </main>
      {me.is_admin && <Fab onClick={() => setMenu('manage')}>광고 관리</Fab>}
      {menu === 'manage' && (
        <Sheet label="광고 관리" onClose={() => setMenu(null)}>
          <button className="btn g" onClick={() => (notice ? setMenu('replace') : go('notice-new'))}>주보 추가하기</button>
          {notice && <button className="btn g" onClick={() => go('notice')}>직접 수정하기</button>}
          <button className="btn g" onClick={() => setMenu(null)}>닫기</button>
        </Sheet>
      )}
      {menu === 'replace' && (
        <Confirm label="주보 추가 경고" careful ok="진행하기" onOk={() => go('notice-new')} onClose={() => setMenu(null)}>
          광고 추가를 누를 시 기존에 있는 광고가 전부 삭제됩니다. 그래도 진행하시겠습니까?
        </Confirm>
      )}
    </>
  );
}
