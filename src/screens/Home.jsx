import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { PHONE, phoneFor, splitContact, splitLead, telOf } from '../lib/notices.js';
import { monthDay, sundayOf, today } from '../lib/dates.js';
import { DateBox, Empty, Fab, Icon, Sheet, useApp, Wait } from '../ui.jsx';
import AppHeader from '../AppHeader.jsx';
import NewsTabs, { useNewsSwipe } from '../NewsTabs.jsx';
import Pull from '../Pull.jsx';
import { remember, useRemembered } from './Feed.jsx';

// '12월 24일(목) 저녁 8시 본당. 많은 참여…'처럼 날짜로 시작하는 광고는 일정으로 보여준다
function toEvent(item, week) {
  const m = item.body.match(/^(\d{1,2})월\s*(\d{1,2})일\s*(?:\([월화수목금토일]\))?\s*/);
  if (!m) return null;
  const [year, month] = week.split('-').map(Number);
  const dateOf = (mm, dd) => `${+mm < month - 6 ? year + 1 : year}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  const date = dateOf(m[1], m[2]);
  if (Number.isNaN(Date.parse(date))) return null;
  const { contact, text: rest } = splitContact(item.body.slice(m[0].length));
  // 여러 날 이어지는 일정은 끝나는 날(until)까지 지난 일정으로 치지 않는다. 끝을 알 수 없으면 비워 둔다
  if (/^[~\-–]|^(까지|부터)/.test(rest)) {
    const end = rest.match(/^[~\-–]\s*(?:(\d{1,2})월\s*)?(\d{1,2})일/);
    const until = end ? dateOf(end[1] ?? m[1], end[2]) : rest.startsWith('까지') ? date : null;
    return { ...item, date, until, contact, lead: '', body: m[0] + rest };
  }
  // 때와 곳만 앞줄로 뺀다: '오전 11시. 본당. …' -> '오전 11시 · 본당'
  const parts = rest.split(/(\.\s+|\n+)/); // 글, 끊는 자리, 글, … 본문의 줄바꿈을 지키려고 끊는 자리도 남긴다
  const lead = [parts.shift()];
  parts.shift();
  while (parts.length > 1 && parts[0].length <= 8) {
    lead.push(parts.shift());
    parts.shift();
  }
  return { ...item, date, until: date, contact, lead: lead.join(' · ').replace(/\.$/, ''), body: parts.join('') };
}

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
  const { me, refreshBadges } = useApp();
  const [menu, setMenu] = useState(false);
  remember('home');
  const fetch = useCallback(async () => {
    refreshBadges();
    return { notice: await api.getNotice() };
  }, [refreshBadges]);
  const { data, failed, load, main } = useRemembered('home', 'all', fetch);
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
      {me.is_admin && <Fab onClick={() => setMenu(true)}>광고 관리</Fab>}
      {menu && (
        <Sheet label="광고 관리" onClose={() => setMenu(false)}>
          <button className="btn g" onClick={() => go('notice-new')}>주보 추가하기</button>
          {notice && <button className="btn g" onClick={() => go('notice')}>직접 수정하기</button>}
          <button className="btn g" onClick={() => setMenu(false)}>닫기</button>
        </Sheet>
      )}
    </>
  );
}
