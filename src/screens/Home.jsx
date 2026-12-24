import { useCallback } from 'react';
import * as api from '../lib/api.js';
import { go } from '../lib/router.js';
import { monthDay, sundayOf, today, weekday } from '../lib/dates.js';
import { Empty, Failed, Icon, useApp } from '../ui.jsx';
import AppHeader from '../AppHeader.jsx';
import { remember, useRemembered } from './Feed.jsx';
import { RideSection } from './Rides.jsx';

// '12월 24일(목) 저녁 8시 본당. 많은 참여…'처럼 날짜로 시작하는 광고는 일정으로 보여준다
function toEvent(item, week) {
  const m = item.body.match(/^(\d{1,2})월\s*(\d{1,2})일\s*(?:\([월화수목금토일]\))?\s*/);
  if (!m) return null;
  const [year, month] = week.split('-').map(Number);
  const date = `${+m[1] < month - 6 ? year + 1 : year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  if (Number.isNaN(Date.parse(date))) return null;
  const rest = item.body.slice(m[0].length);
  if (/^[~\-–]|^(까지|부터)/.test(rest)) return { ...item, date, lead: '', body: item.body };
  // 때와 곳만 앞줄로 뺀다: '오전 11시. 본당. …' -> '오전 11시 · 본당'
  const parts = rest.split(/\.\s+/);
  const lead = [parts.shift()];
  while (parts.length > 1 && parts[0].length <= 8) lead.push(parts.shift());
  return { ...item, date, lead: lead.join(' · ').replace(/\.$/, ''), body: parts.join('. ') };
}

const PHONE = /(0\d{1,2}-\d{3,4}-\d{4})/;
const Body = ({ children }) => (children
  ? <p>{children.split(PHONE).map((x, i) => (i % 2 ? <a key={i} href={`tel:${x}`}>{x}</a> : x))}</p> : null);

function Event({ event: e }) {
  const now = today();
  const state = e.date === now ? 'today' : e.date < now ? 'past' : '';
  return (
    <li className={`ev ${state}`}>
      <div className="date"><small>{+e.date.slice(5, 7)}월</small><b>{+e.date.slice(8)}</b><small>{'일월화수목금토'[weekday(e.date)]}요일</small></div>
      <div>
        <h3>{e.title}{state && <span className="st">{state === 'today' ? '오늘' : '지난 일정'}</span>}</h3>
        {e.lead && <p className="lead">{e.lead}</p>}
        <Body>{e.body}</Body>
      </div>
    </li>
  );
}

export default function Home() {
  const { me, refreshBadges } = useApp();
  remember('home');
  const fetch = useCallback(async () => {
    refreshBadges();
    const [found, rides] = await Promise.all([api.getNotice(), api.listRides()]);
    return { notice: found, rides };
  }, [refreshBadges]);
  const { data, failed, load, main } = useRemembered('home', 'all', fetch);
  const notice = data?.notice;
  const all = notice?.items.map((item) => toEvent(item, notice.week) ?? item) ?? [];
  const events = all.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date));
  const news = all.filter((x) => !x.date);

  return (
    <>
      <AppHeader tab="home" title="사랑이톡" />
      <main {...main}>
        {failed && !data && <Failed onRetry={load} />}
        {data && (
          <div className="hometop">
            <div>
              <h2>{!notice || notice.week >= sundayOf(today()) ? '이번 주 교회 광고' : '교회 광고'}</h2>
              {notice && <span className="t">{monthDay(notice.week)} 주보</span>}
            </div>
            {me.is_admin && <button className="edit" onClick={() => go('notice')}><Icon name="plus" size={18} />광고 올리기</button>}
          </div>
        )}
        {data && !notice && <Empty art="thanks">아직 올라온 광고가 없어요.</Empty>}
        {events.length > 0 && <section className="news"><h2>일정</h2><ul>{events.map((e, i) => <Event key={i} event={e} />)}</ul></section>}
        {news.length > 0 && (
          <section className="news"><h2>알려드려요</h2>
            <ul>{news.map((x, i) => <li key={i}><h3>{x.title}</h3><Body>{x.body}</Body></li>)}</ul>
          </section>
        )}
        {data?.rides && <RideSection rides={data.rides} />}
      </main>
    </>
  );
}
