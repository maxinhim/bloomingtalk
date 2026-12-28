import { useCallback, useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { addDays, monthDay, sundayOf, today, weekday } from '../lib/dates.js';
import { errorText, when } from '../lib/format.js';
import { clearNote, onPush } from '../lib/push.js';
import { back, go } from '../lib/router.js';
import { allStops, findStop, korTime, planText, samePlace } from '../../shared/ride.js';
import AppHeader from '../AppHeader.jsx';
import NewsTabs, { useNewsSwipe } from '../NewsTabs.jsx';
import Pull from '../Pull.jsx';
import { Aff, BackHeader, Confirm, DateBox, Empty, enterMoves, Fab, Icon, Sheet, SubmitBar, useApp, useLoad, useWrong, Wait } from '../ui.jsx';
import { PushCard } from './Alerts.jsx';
import { AskCard, SeatSheet } from './RideParts.jsx';
import { remember, useRemembered } from './Feed.jsx';

const dateText = (r) => `${monthDay(r.day)}(${'일월화수목금토'[weekday(r.day)]})`;
const dayLine = (r) => `${dateText(r)}${r.starts ? ` ${korTime(r.starts)}` : ''}`;
const Call = ({ phone }) => (phone ? <a className="tel" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a> : null);

function RideState({ ride: r }) {
  if (r.past) return <span className="st c">지난 운행</span>;
  if (!r.is_open) return <span className="st c">신청 마감</span>;
  return <span className="st">{r.version ? '시간표 확정' : '신청받는 중'}</span>;
}

// 목록에서 가장 크게 보이는 줄
function rideLine({ place, starts }) {
  if (place) return `${place} · 시간 정하는 중`;
  return starts ? `${korTime(starts)} 시작` : '시작 시간 미정';
}

function RideButton({ ride: r }) {
  if (r.place) return <button className="go done" onClick={() => go(`ride-${r.id}`)}>신청완료</button>;
  if (r.is_open) return <button className="go" onClick={() => go(`askride-${r.id}`)}>신청하기</button>;
  return null;
}

// 탈 차가 정해진 사람에게는 언제 어디서 무엇을 타는지 탑승권처럼 보여준다
const nearDay = (day) => ({ [today()]: '오늘', [addDays(today(), 1)]: '내일' })[day];
const Ticket = ({ ride: r }) => (
  <button className="ticket" onClick={() => go(`ride-${r.id}`)}>
    <span className="top"><span>{dateText(r)} · {r.title}</span>{nearDay(r.day) && <em>{nearDay(r.day)}</em>}</span>
    <b>{korTime(r.seat.stop.time)}</b>
    <span className="where"><Icon name="pin" size={18} />{r.seat.stop.place}</span>
    <span className="foot"><Icon name="car" size={20} /><span>{[r.seat.car.name, r.seat.car.driver].filter(Boolean).join(' · ')}</span>{r.drives && <span className="st">내가 {r.drives} 운행</span>}시간표<Icon name="next" size={16} /></span>
  </button>
);

// 배정을 기다리는 인원. 화면에서 이것 하나만 진하게 칠해, 색을 구별하기 어려워도 큰 숫자로 알아보게 한다
const NeedBar = ({ people, title, sub, act, onClick }) => (
  <button className="needbar" onClick={onClick}>
    <b>{people}<small>명</small></b>
    <span><strong>{title}</strong>{sub && <span>{sub}</span>}</span>
    <i>{act}</i>
  </button>
);

// 광고 탭의 운행신청: 오늘부터의 운행을 날짜순으로 보여준다
export function Rides() {
  const { me, refreshBadges } = useApp();
  remember('rides');
  const fetch = useCallback(() => { refreshBadges(); return api.listRides(); }, [refreshBadges]);
  const { data: rides, failed, load, main } = useRemembered('rides', 'all', fetch);
  const swipe = useNewsSwipe('rides');
  return (
    <>
      <AppHeader tab="home" title="운행신청" />
      <Pull onRefresh={load} />
      <main {...main} {...swipe}>
        <NewsTabs value="rides" />
        <Wait ready={rides} failed={failed} onRetry={load} />
        {rides?.length === 0 && <div className="empty"><Icon name="car" size={40} />아직 올라온 차량 운행이 없어요.<br />{me.is_admin ? '아래 운행 등록에서 신청을 받을 수 있어요.' : '운행이 올라오면 여기에서 신청할 수 있어요.'}</div>}
        {rides?.map((r) => (
          <div key={r.id} className={r.waiting > 0 ? 'ridecard wait' : 'ridecard'}>
            {r.seat ? <Ticket ride={r} /> : (
              <>
                <button className={r.day === today() ? 'what today' : 'what'} onClick={() => go(`ride-${r.id}`)}>
                  <DateBox date={r.day} />
                  <span>
                    <span className="day1">{r.title}</span>
                    <b>{rideLine(r)}</b>
                    <span className="states"><RideState ride={r} />{r.drives && <span className="st c">내가 {r.drives} 운행</span>}{r.needs > 0 && <span className="st need">운행자 필요</span>}</span>
                  </span>
                </button>
                <RideButton ride={r} />
              </>
            )}
            {me.is_admin && <p className="asked">신청 {r.people}명{r.seat && r.needs > 0 && ' · 운행자 필요'}</p>}
            {r.waiting > 0 && <NeedBar people={r.waiting} title="배정을 기다려요" act="보기" onClick={() => go(`ride-${r.id}`)} />}
          </div>
        ))}
      </main>
      {me.is_admin && <Fab onClick={() => go('newride')}>운행 등록</Fab>}
    </>
  );
}

// 운행 하나: 내 신청, 관리자용 신청 현황, 시간표
export function Ride({ id }) {
  const { me, say, refreshBadges } = useApp();
  const { data: r, failed, load } = useLoad(() => api.getRide(id));
  const [sheet, setSheet] = useState(null);
  const [ask, setAsk] = useState(null); // 배정하려고 연 신청
  const [busy, setBusy] = useState(false);

  // 보고 있는 동안 시간표가 바뀌거나 신청이 들어오면 새로 받는다
  useEffect(() => {
    const tag = `ride-${id}`;
    clearNote(tag);
    const onShow = () => { if (document.visibilityState === 'visible') { load(); clearNote(tag); } };
    document.addEventListener('visibilitychange', onShow);
    const off = onPush((pushed) => pushed === tag && load());
    return () => { document.removeEventListener('visibilitychange', onShow); off(); };
  }, [id]);

  async function run(work, done) {
    setBusy(true);
    try {
      await work();
      setSheet(null);
      say(done);
      return true;
    } catch (e) {
      say(errorText(e));
      return false;
    } finally {
      setBusy(false);
      refreshBadges();
    }
  }
  const change = async (work, done) => { if (await run(work, done)) load(); };

  const seat = r && findStop(r.cars, r.mine?.stop);
  const canAsk = r?.is_open && !r.past;
  const unseated = (!r?.past && r?.asks?.filter((a) => !findStop(r.cars, a.stop))) || [];
  const canSeat = r?.version > 0 && r.cars.length > 0;
  return (
    <>
      <BackHeader title="차량 운행" fallback="rides">
        {me.is_admin && r && <button className="ic" aria-label="운행 메뉴" onClick={() => setSheet('menu')}><Icon name="more" /></button>}
      </BackHeader>
      <main>
        <Wait ready={!!r} failed={failed} onRetry={load} />
        {r && (
          <>
            <div className="ridetop">
              <RideState ride={r} />
              <h2>{r.title}</h2>
              <p>{dayLine(r)}</p>
              {r.note && <p className="txt">{r.note}</p>}
            </div>
            {unseated.length > 0 && (
              <NeedBar people={unseated.reduce((n, a) => n + a.people, 0)} title="배정을 기다려요" sub={`신청 ${unseated.length}건`}
                act={canSeat ? '배정하기' : r.version ? '시간표 수정' : '시간표 만들기'} onClick={() => (canSeat ? setAsk(unseated[0].id) : go(`planride-${r.id}`))} />
            )}
            {r.version > 0 && <Timetable ride={r} mine={r.mine?.stop} onDrive={(car) => setSheet({ drive: car })} onLeave={(car) => setSheet({ leave: car })} />}
            {r.mine && (
              <section className="mine">
                <h2>내 신청</h2>
                {seat ? (
                  <>
                    <strong>{korTime(seat.stop.time)}</strong>
                    <p className="at">{seat.stop.place} · {r.mine.people}명</p>
                    <p>{[seat.car.name, seat.car.driver || (seat.car.need && '운행자를 찾고 있어요')].filter(Boolean).join(' · ')} <Call phone={seat.car.phone} /></p>
                  </>
                ) : (
                  <>
                    <p className="at">{r.mine.place} · {r.mine.people}명</p>
                    <p>{r.past ? '배정된 차량이 없어요' : '탑승 시간을 정하고 있어요. 정해지면 알림으로 알려드려요.'}</p>
                  </>
                )}
                {r.mine.note && <p>남긴 말: {r.mine.note}</p>}
                {!r.past && (
                  <div className="pair">
                    {canAsk && <button className="btn g" onClick={() => go(`askride-${id}`)}>신청 바꾸기</button>}
                    <button className="btn g" onClick={() => setSheet('drop')}>신청 취소</button>
                  </div>
                )}
              </section>
            )}
            {(r.mine || me.is_admin) && !r.past && <PushCard>{me.is_admin ? '운행 신청 알림 켜기' : '운행 시간 알림 켜기'}</PushCard>}
            {me.is_admin && <Asks ride={r} load={load} open={ask} setOpen={setAsk} />}
            {!r.version && !r.mine && !me.is_admin && <p className="note">신청을 모아 시간표를 만들고 있어요.<br />확정되면 여기에서 볼 수 있어요.</p>}
          </>
        )}
      </main>
      {canAsk && !r.mine && <div className="bar"><button className={me.is_admin ? 'btn g' : 'btn done'} onClick={() => go(`askride-${id}`)}>{me.is_admin ? '나도 탑승 신청하기' : '운행 신청하기'}</button></div>}
      {sheet === 'drop' && (
        <Confirm label="신청 취소" ok="신청 취소하기" danger busy={busy} onOk={() => change(() => api.dropRideAsk(id), '신청을 취소했어요')} onClose={() => setSheet(null)}
          note={seat && `${korTime(seat.stop.time)} ${seat.stop.place} ${seat.car.name} 자리도 없어져요`}>{r.title} 운행 신청을 취소할까요?</Confirm>
      )}
      {sheet?.drive && (
        <DriveSheet car={sheet.drive} busy={busy} onClose={() => setSheet(null)} onDrive={(phone) => change(() => api.drive(id, sheet.drive.id, phone), `${sheet.drive.name} 운행을 맡았어요. 고맙습니다`)} />
      )}
      {sheet?.leave && (
        <Confirm label="운행 취소" note="이 차는 다시 '운행자 필요'가 되고, 타는 사람에게 알림이 가요" ok={sheet.leave.driver_id === me.id ? '운행 취소하기' : '운행자 빼기'} danger busy={busy}
          onOk={() => change(() => api.dropDrive(id, sheet.leave.id), sheet.leave.driver_id === me.id ? '운행을 취소했어요' : '운행자를 뺐어요')} onClose={() => setSheet(null)}>
          {sheet.leave.driver_id === me.id ? `${sheet.leave.name} 운행을 취소할까요?` : `${sheet.leave.driver}님을 ${sheet.leave.name} 운행자에서 뺄까요?`}
        </Confirm>
      )}
      {sheet === 'menu' && (
        <Sheet label="운행 메뉴" onClose={() => setSheet(null)}>
          {!r.past && <button className="btn g" onClick={() => go(`editride-${id}`)}>날짜와 안내 수정하기</button>}
          {!r.past && <button className="btn g" disabled={busy} onClick={() => change(() => api.setRideOpen(id, !r.is_open), r.is_open ? '신청을 마감했어요' : '신청을 다시 받아요')}>{r.is_open ? '신청 마감하기' : '신청 다시 받기'}</button>}
          <button className="btn g on" onClick={() => setSheet('delete')}>운행 삭제하기</button>
          <button className="btn g" onClick={() => setSheet(null)}>닫기</button>
        </Sheet>
      )}
      {sheet === 'delete' && (
        <Confirm label="운행 삭제" note={`신청과 시간표도 함께 지워지고 되돌릴 수 없어요.${!r.past && r.asks.length > 0 ? ' 신청한 사람에게는 운행이 취소되었다고 알려요.' : ''}`} ok="삭제하기" danger busy={busy}
          onOk={async () => { if (await run(() => api.deleteRide(id), '운행을 삭제했어요')) back('rides'); }} onClose={() => setSheet(null)}>이 운행을 삭제할까요?</Confirm>
      )}
    </>
  );
}

// 운행자로 자원한다. 타는 사람이 연락할 수 있게 전화번호를 받는다
function DriveSheet({ car, busy, onDrive, onClose }) {
  const [phone, setPhone] = useState('');
  return (
    <Sheet label="운행자로 자원하기" onClose={onClose}>
      <p>{[car.name, car.area].filter(Boolean).join(' · ')} 차량을 운행할까요?<span className="t">이름과 전화번호가 시간표에서 앱에 가입한 모두에게 보여요</span></p>
      <form onSubmit={(e) => { e.preventDefault(); onDrive(phone); }}>
        <label htmlFor="drivephone">전화번호 (선택)</label>
        <input className="f" id="drivephone" type="tel" maxLength={20} autoComplete="tel" placeholder="타는 사람이 연락할 번호" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button className="btn" style={{ marginTop: 14 }} disabled={busy}>운행할게요</button>
      </form>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}

// 기사님께 보낼 차량별 탑승 명단
function riderList(r) {
  const cars = r.cars.map((car) => {
    const lines = car.stops.map((s) => {
      const asks = r.asks.filter((a) => a.stop === s.id).map((a) => `${a.name} ${a.people}명${a.note ? ` [${a.note}]` : ''}`);
      return `${korTime(s.time)} ${s.place}${asks.length ? `: ${asks.join(', ')}` : ''}`;
    });
    return [`■ ${[car.name, car.area, car.driver].filter(Boolean).join(' · ')}`, ...lines].join('\n');
  });
  return [`${r.title} 차량 운행 (${dayLine(r)})`, ...cars].join('\n\n');
}

// 관리자용 신청 현황. 신청마다 한 줄이고, 누르면 호차와 시간을 골라 바로 배정한다
function Asks({ ride: r, load, open, setOpen }) {
  const { me, say, refreshBadges } = useApp();
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [car, setCar] = useState(null); // 마지막에 배정한 차량을 다음 사람에게도 먼저 보여준다
  const total = r.asks.reduce((n, a) => n + a.people, 0);
  const rows = r.asks.map((a) => ({ ...a, seat: findStop(r.cars, a.stop) }));
  const waiting = rows.filter((a) => !a.seat);
  const seated = rows.filter((a) => a.seat).sort((a, b) => r.cars.indexOf(a.seat.car) - r.cars.indexOf(b.seat.car) || a.seat.stop.time.localeCompare(b.seat.stop.time));
  const few = seated.length <= 6 || all;
  const ask = rows.find((a) => a.id === open);
  const canSeat = !r.past && r.version > 0 && r.cars.length > 0;
  const nextOf = (a) => { const i = waiting.indexOf(a); return waiting[i + 1] ?? waiting.find((x) => x !== a); };
  const copy = () => navigator.clipboard.writeText(riderList(r)).then(() => say('명단을 복사했어요'), () => say('복사하지 못했어요'));

  // 배정하면 아직 배정하지 않은 다음 사람으로 넘어간다
  async function seat(fields, words) {
    const next = !ask.seat && nextOf(ask);
    setBusy(true);
    try {
      await api.seatAsk({ id: r.id, ask: ask.id, rev: ask.rev, ...fields });
      say(words);
      setOpen(next ? next.id : null);
    } catch (e) {
      say(errorText(e));
      setOpen(null);
    }
    await load();
    refreshBadges();
    setBusy(false);
  }
  const done = (name, time) => `${ask.name}님을 ${name} ${korTime(time)}에 배정했어요`;
  const card = (a, need) => <AskCard key={a.id} {...a} need={need} onClick={() => (need && !canSeat ? go(`planride-${r.id}`) : setOpen(a.id))} />;
  return (
    <section className="news asks">
      <h2>신청 현황 <small>{total}명</small></h2>
      {rows.length === 0 && <p className="none">아직 신청한 사람이 없어요</p>}
      {waiting.length > 0 && <><h3 className="group">{r.past ? '배정하지 않은 신청' : '배정이 필요해요'} <b>{waiting.length}건</b></h3>{waiting.map((a) => card(a, !r.past))}</>}
      {seated.length > 0 && <><h3 className="group">배정 완료 <span>{seated.length}건</span></h3>{(few ? seated : seated.slice(0, 4)).map((a) => card(a, false))}</>}
      {seated.length > 6 && <button className="link" onClick={() => setAll(!all)}>{all ? '접기' : `배정 완료 ${seated.length}건 모두 보기`}</button>}
      <div className="pair">
        {!r.past && (canSeat || !waiting.length) && <button className={waiting.length ? 'btn g' : 'btn'} onClick={() => go(`planride-${r.id}`)}>{r.version ? '시간표 수정' : '시간표 만들기'}</button>}
        {r.version > 0 && <button className="btn g" onClick={copy}>탑승 명단 복사</button>}
      </div>
      {ask && (canSeat ? (
        <SeatSheet key={ask.id} place={ask.place} cars={r.cars} from={ask.seat?.stop.id} first={car} near={r.starts} left={ask.seat ? 0 : waiting.length} busy={busy}
          head={<AskHead ask={ask} />} people={(stopId) => rows.reduce((n, a) => n + (a.stop === stopId ? a.people : 0), 0)}
          onStop={(stop) => { const x = findStop(r.cars, stop); if (x) setCar(x.car.id); seat({ stop }, x ? done(x.car.name, x.stop.time) : '배정을 풀었어요'); }}
          onNew={(carId, time) => { setCar(carId); seat({ car: carId, time }, done(r.cars.find((c) => c.id === carId).name, time)); }}
          onSkip={!ask.seat && waiting.length > 1 ? () => setOpen(nextOf(ask).id) : null} onClose={() => setOpen(null)}>
          {ask.user_id !== me.id && <button type="button" className="btn g" onClick={() => go(`dm-${ask.user_id}`)}>채팅</button>}
        </SeatSheet>
      ) : (
        <Sheet label="신청 내용" onClose={() => setOpen(null)}>
          <AskHead ask={ask} />
          {ask.user_id !== me.id && <button className="btn g" onClick={() => go(`dm-${ask.user_id}`)}>채팅</button>}
          <button className="btn g" onClick={() => setOpen(null)}>닫기</button>
        </Sheet>
      ))}
    </section>
  );
}

const AskHead = ({ ask: a }) => <p><b>{a.name} {a.people}명</b><Aff>{a.aff}</Aff><span className="t">{a.place}</span>{a.note && <span className="t">“{a.note}”</span>}</p>;

// 차량마다 정류장과 그곳에서 타는 사람. 교인 모두에게 보인다
function Timetable({ ride: r, mine, onDrive, onLeave }) {
  const { me, say } = useApp();
  const copy = () => navigator.clipboard.writeText(planText(r)).then(() => say('시간표를 복사했어요. 붙여 넣어 보내세요.'), () => say('복사하지 못했어요'));
  const driving = r.cars.some((c) => c.driver_id === me.id);
  const at = (stop) => r.riders.filter((x) => x.stop === stop.id);
  const total = (car) => car.stops.flatMap(at).reduce((n, x) => n + x.people, 0);
  return (
    <>
      <div className="tthead"><h2>운행 시간표 <span className="t">{when(r.planned_at)} 바뀜</span></h2><button className="copy" onClick={copy}>시간표 복사</button></div>
      {r.cars.map((c) => (
        <section className="vehicle" key={c.id}>
          <div className="top">
            <span className="gi"><Icon name="car" /></span>
            <div><h3>{[c.name, c.area].filter(Boolean).join(' · ')}</h3>{c.need && !c.driver_id ? <span className="st need">운행자 필요</span> : <p>{c.driver} <Call phone={c.phone} /></p>}</div>
            {total(c) > 0 && <span className="st">{total(c)}명</span>}
          </div>
          {c.need && !c.driver_id && !driving && !r.past && <button className="btn soft drive" onClick={() => onDrive(c)}>운행할게요</button>}
          {c.driver_id && !r.past && (c.driver_id === me.id || me.is_admin) && <button className="btn soft drive" onClick={() => onLeave(c)}>{c.driver_id === me.id ? '내가 운행해요 · 취소하기' : '자원한 운행자 빼기'}</button>}
          <ul>{c.stops.map((s) => (
            <li key={s.id} className={s.id === mine ? 'here' : ''}><time>{korTime(s.time)}</time><span>{s.place}{at(s).length > 0 && <small>{at(s).map((x) => `${x.name}\u00a0${x.people}명`).join(', ')}</small>}</span>{s.id === mine && <b>내 자리</b>}</li>
          ))}</ul>
        </section>
      ))}
    </>
  );
}

// 교인용. 탈 곳을 직접 적거나 시간표에서 고른다
export function RideAsk({ id }) {
  const { say } = useApp();
  const { data: r, failed, load } = useLoad(() => api.getRide(id));
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(d);
  useEffect(() => {
    if (r && !d) setD(r.mine ? { ...r.mine } : { place: '', people: 1, note: '', stop: null });
  }, [r]);

  async function submit(e) {
    e.preventDefault();
    if (!d.place.trim()) return wrong.fail(r.places.length || r.cars.length ? '탈 곳을 적거나 아래에서 골라주세요' : '탈 곳을 적어주세요', 'place');
    setBusy(true);
    try {
      await api.askRide(id, { place: d.place, people: d.people, note: d.note, stop: d.stop });
      say(r.mine ? '신청을 바꿨어요' : '운행을 신청했어요');
      back(`ride-${id}`);
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  const stops = r ? allStops(r.cars) : [];
  const typed = d?.place.trim() ?? '';
  // 적는 대로 보기를 좁혀 준다. 이미 고른 곳이면 모두 보여준다
  const picked = d?.stop || [...stops.map((x) => x.stop.place), ...(r?.places ?? [])].some((place) => typed && samePlace(place, typed));
  const near = (place) => !typed || picked || place.replace(/\s/g, '').includes(typed.replace(/\s/g, ''));
  const title = r?.mine ? '운행 신청 바꾸기' : '운행 신청하기';
  const closed = r && (r.past || !r.is_open);
  return (
    <>
      <BackHeader title={title} fallback={`ride-${id}`} />
      <main>
        <Wait ready={!!r} failed={failed} onRetry={load} />
        {closed && <Empty>신청이 마감되었어요</Empty>}
        {d && !closed && (
          <form id="ask" onSubmit={submit} onKeyDown={(e) => enterMoves(e, true)}>
            <p className="ridefor"><b>{r.title}</b>{dayLine(r)}</p>
            <label htmlFor="place">어디에서 타시나요?</label>
            <input className="f" {...wrong.on('place')} maxLength={40} placeholder="예: 하양역 앞, ○○아파트 정문" value={d.place} onChange={(e) => setD({ ...d, place: e.target.value, stop: null })} />
            {wrong.why('place')}
            {stops.some((x) => near(x.stop.place)) && <p className="hint t">시간표에서 고르면 탑승 시간이 바로 정해져요</p>}
            <div className="places">
              {stops.filter((x) => near(x.stop.place)).map(({ car, stop }) => (
                <button type="button" className="chip" key={stop.id} aria-pressed={d.stop === stop.id} onClick={() => setD({ ...d, place: stop.place, stop: stop.id })}>
                  {stop.place}<small>{korTime(stop.time)} · {car.name}</small>
                </button>
              ))}
              {r.places.filter(near).map((place) => (
                <button type="button" className="chip" key={place} aria-pressed={samePlace(place, d.place)} onClick={() => setD({ ...d, place, stop: null })}>{place}</button>
              ))}
            </div>
            <p className="lab">몇 명이 타시나요?</p>
            <div className="count">
              <button type="button" aria-label="한 명 빼기" disabled={d.people <= 1} onClick={() => setD({ ...d, people: d.people - 1 })}>−</button>
              <b aria-live="polite">{d.people}명</b>
              <button type="button" aria-label="한 명 더하기" disabled={d.people >= 20} onClick={() => setD({ ...d, people: d.people + 1 })}>+</button>
            </div>
            <label htmlFor="asknote">남길 말 (선택)</label>
            <input className="f" id="asknote" maxLength={100} placeholder="예: 연락처, 휠체어, 아이 카시트" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
            <p className="note">이름과 인원은 시간표에서 교인 모두가 볼 수 있어요.<br />남길 말은 관리자만 볼 수 있어요.</p>
          </form>
        )}
      </main>
      {d && !closed && <SubmitBar form="ask" disabled={busy} note={wrong.why()}>{busy ? '보내는 중' : r.mine ? '바꾸기' : '신청하기'}</SubmitBar>}
    </>
  );
}

// 관리자용. 어떤 예배나 행사의 운행 신청을 받을지 정한다
export function RideForm({ id }) {
  const { me, say } = useApp();
  const { data: old, failed, load } = useLoad(async () => (id ? api.getRide(id) : null), [id]);
  const [d, setD] = useState(id ? null : { title: '', day: weekday(today()) ? addDays(sundayOf(today()), 7) : today(), starts: '', note: '' });
  const [busy, setBusy] = useState(false);
  const wrong = useWrong(d);
  useEffect(() => { if (old) setD({ title: old.title, day: old.day, starts: old.starts, note: old.note }); }, [old]);

  async function submit(e) {
    e.preventDefault();
    if (!d.title.trim()) return wrong.fail('예배나 행사 이름을 적어주세요', 'title');
    setBusy(true);
    try {
      const saved = await api.saveRide({ ...d, id });
      say(id ? '운행 안내를 수정했어요' : '운행 신청을 받기 시작했어요');
      if (id) back(`ride-${id}`);
      else go(`ride-${saved.id}`, { replace: true });
    } catch (err) {
      wrong.failed(err);
      setBusy(false);
    }
  }

  const set = (key) => (e) => setD({ ...d, [key]: e.target.value });
  const title = id ? '운행 안내 수정' : '운행 등록';
  if (!me.is_admin) return <><BackHeader title={title} fallback="rides" /><main><Empty>관리자만 쓸 수 있어요</Empty></main></>;
  return (
    <>
      <BackHeader title={title} fallback="rides" />
      <main>
        <Wait ready={d} failed={failed} onRetry={load} />
        {d && (
          <form id="ride" onSubmit={submit} onKeyDown={enterMoves}>
            <label htmlFor="title">예배나 행사 이름</label>
            <input className="f" {...wrong.on('title')} maxLength={40} placeholder="예: 주일 2부 예배, 성탄감사예배" value={d.title} onChange={set('title')} />
            {wrong.why('title')}
            <div className="pair">
              <div><label htmlFor="day">날짜</label><input className="f" id="day" type="date" required min={today()} value={d.day} onChange={set('day')} /></div>
              <div><label htmlFor="starts">시작 시각 (선택)</label><input className="f" id="starts" type="time" value={d.starts} onChange={set('starts')} /></div>
            </div>
            <label htmlFor="ridenote">안내 (선택)</label>
            <textarea className="f" id="ridenote" rows={3} maxLength={500} placeholder="예: 토요일 저녁까지 신청해주세요" value={d.note} onChange={set('note')} />
            <p className="note">{id ? '고치면 신청한 사람에게 알림이 가요' : '올리면 광고 탭의 운행신청에 나와요. 시간표는 신청을 보고 나서 만들 수 있어요.'}</p>
          </form>
        )}
      </main>
      {d && <SubmitBar form="ride" disabled={busy} note={wrong.why()}>{busy ? (id ? '저장하는 중' : '올리는 중') : id ? '저장' : '신청받기 시작'}</SubmitBar>}
    </>
  );
}
