import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { monthDay } from '../lib/dates.js';
import { errorText } from '../lib/format.js';
import { back } from '../lib/router.js';
import { addMin, allStops, findStop, flowTimes, korTime, matchStop, moveStops, samePlace, stopIdeas } from '../../shared/ride.js';
import { BackHeader, Empty, Failed, Icon, Sheet, SubmitBar, useApp, useLoad } from '../ui.jsx';
import { BookSheet, courseSub, Ideas, TimePick } from './RideParts.jsx';

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
const newStop = (place = '', gap) => ({ id: newId(), place, time: '', gap });
// 아직 쓰지 않은 가장 앞 번호를 붙인다
const newCar = (cars) => {
  let n = 1;
  while (cars.some((c) => c.name === `${n}호차`)) n += 1;
  return { id: newId(), name: `${n}호차`, area: '', driver: '', phone: '', need: false, stops: [] };
};

// 확정하기 전에 화면을 나가도 적던 것을 이 기기에 남겨 둔다
const draftKey = (id) => `rideplan-${id}`;
function readDraft(r) {
  try {
    const kept = JSON.parse(localStorage.getItem(draftKey(r.id)));
    return kept?.version === r.version ? kept : null;
  } catch {
    return null;
  }
}

// 관리자용. 신청을 정류장에 배정하고 차량별 시간표를 확정한다
export default function RidePlan({ id }) {
  const { me, say } = useApp();
  const { data, failed, load } = useLoad(async () => {
    const [ride, old, book] = await Promise.all([api.getRide(id), api.oldPlans(id), api.rideBook()]);
    // 이름이 같은 예배의 코스를 먼저 보여준다
    const same = (x) => samePlace(x.title, ride.title);
    setBook({ ...book, courses: [...book.courses.filter(same), ...book.courses.filter((x) => !same(x))] });
    return { ride, old };
  });
  // seats는 신청 번호마다 배정한 정류장. rev는 그 신청을 본 때를 뜻해, 그사이 바뀐 신청은 다시 배정하게 한다
  const [plan, setPlan] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [placing, setPlacing] = useState(null);
  const [book, setBook] = useState({ people: [], courses: [] });
  const [listing, setListing] = useState(false);
  // 자동완성을 보여줄 칸(정류장이나 차량의 id)과 시간을 고르는 정류장
  const [active, setActive] = useState(null);
  const [timing, setTiming] = useState(null);
  const [busy, setBusy] = useState(false);
  const r = data?.ride;

  useEffect(() => {
    if (!r?.asks) return;
    const kept = readDraft(r);
    const base = kept ?? r;
    const seats = r.asks.map((a) => {
      const was = kept?.seats.find((s) => s.id === a.id && s.rev === a.rev);
      return { id: a.id, rev: a.rev, stop: was ? was.stop : a.stop };
    });
    setPlan({ cars: base.cars, seats });
    setDirty(!!kept);
    if (kept) say('확정하지 않은 시간표를 이어서 써요');
  }, [r]);
  useEffect(() => {
    if (dirty && plan) localStorage.setItem(draftKey(id), JSON.stringify({ version: r.version, ...plan }));
  }, [plan, dirty]);

  const update = (change) => { setDirty(true); setPlan((p) => ({ ...p, ...change(p) })); };
  const setCar = (carId, change) => update((p) => ({ cars: p.cars.map((c) => (c.id === carId ? { ...c, ...change(c) } : c)) }));
  const setStop = (carId, stopId, change) => setCar(carId, (c) => ({ stops: flowTimes(c.stops.map((s) => (s.id === stopId ? { ...s, ...change } : s))) }));
  const addStop = (carId) => {
    const stop = newStop();
    setCar(carId, (c) => ({ stops: flowTimes([...c.stops, stop]) }));
    setTiming(null);
    setActive({ id: stop.id, focus: true });
  };
  // 아직 배정하지 않은 신청 가운데 이름이 같은 정류장이 새로 생긴 것을 배정한다. 일부러 배정을 푼 신청은 두고 본다
  const seatNew = (cars, was, seats) => seats.map((s) => {
    const { place } = r.asks.find((a) => a.id === s.id);
    const had = allStops(was).some((x) => samePlace(x.stop.place, place));
    return had || findStop(cars, s.stop) ? s : { ...s, stop: matchStop(cars, place) };
  });
  const putCars = (change) => update((p) => { const cars = change(p.cars); return { cars, seats: seatNew(cars, p.cars, p.seats) }; });
  // 고른 곳을 정류장에 넣는다. stopId가 없으면 맨 뒤에 새로 넣는다
  function pickStop(carId, stopId, { place, gap }) {
    const fill = (s) => ({ ...s, place, ...(!s.time || s.gap !== undefined ? { gap: gap ?? s.gap } : {}) });
    putCars((cars) => cars.map((c) => (c.id !== carId ? c : { ...c, stops: flowTimes(stopId ? c.stops.map((s) => (s.id === stopId ? fill(s) : s)) : [...c.stops, newStop(place, gap ?? undefined)]) })));
    setActive(null);
  }
  const fresh = (car, starts) => ({ ...car, id: newId(), stops: moveStops(car.stops, starts, r.starts).map((s) => ({ ...s, id: newId() })) });
  function addCourse(course) {
    putCars((cars) => [...cars, fresh(course.car, course.starts)]);
    setActive(null);
  }
  const seat = (askIds, stopId) => update((p) => ({ seats: p.seats.map((s) => (askIds.includes(s.id) ? { ...s, stop: stopId } : s)) }));
  const undoDraft = () => {
    localStorage.removeItem(draftKey(id));
    setDirty(false);
    setPlan(null);
    load();
  };

  function copyOld(old) {
    const cars = old.cars.map((c) => fresh(c, old.starts));
    // 신청한 곳과 이름이 같은 정류장이 있으면 알아서 배정한다
    const seats = plan.seats.map((s) => ({ ...s, stop: matchStop(cars, r.asks.find((a) => a.id === s.id).place) }));
    update(() => ({ cars, seats }));
    const n = seats.filter((s) => s.stop).length;
    say(n ? `시간표를 가져오고 신청 ${n}건을 배정했어요` : '시간표를 가져왔어요. 시간을 확인해주세요');
  }

  async function submit(e) {
    e.preventDefault();
    // 추가만 하고 비워 둔 줄은 뺀다
    const cars = plan.cars.map((c) => ({ ...c, stops: c.stops.filter((s) => s.place.trim() || (s.time && s.gap === undefined)) }));
    if (!cars.length) return say('차량을 하나 이상 넣어주세요');
    if (cars.some((c) => !c.name.trim())) return say('이름이 빈 차량이 있어요');
    if (allStops(cars).some(({ stop }) => !stop.place.trim() || !stop.time)) return say('장소나 시간이 빈 정류장이 있어요');
    setBusy(true);
    try {
      const { told } = await api.savePlan({ id, version: r.version, seats: plan.seats, cars });
      localStorage.removeItem(draftKey(id));
      say(told ? `시간표를 올리고 ${told}명에게 알렸어요` : '시간표를 올렸어요');
      back(`ride-${id}`);
    } catch (err) {
      say(errorText(err));
      setBusy(false);
    }
  }

  const title = r?.version ? '시간표 고치기' : '시간표 만들기';
  if (!me.is_admin) return <><BackHeader title={title} fallback={`ride-${id}`} /><main><Empty>관리자만 쓸 수 있어요.</Empty></main></>;

  const stopOf = (a) => findStop(plan.cars, plan.seats.find((s) => s.id === a.id)?.stop)?.stop.id;
  // 같은 곳에서 타는 신청은 한 번에 배정한다
  const waiting = [];
  if (plan && r) {
    for (const a of r.asks.filter((x) => !stopOf(x))) {
      const same = waiting.find((w) => samePlace(w.place, a.place));
      if (same) same.asks.push(a);
      else waiting.push({ place: a.place, asks: [a] });
    }
  }
  const sameOld = data?.old.find((o) => samePlace(o.title, r.title));
  const planned = plan?.cars ?? [];
  const personIdeas = (c) => {
    const typed = c.driver.trim();
    if (c.need || (typed && active?.id !== c.id)) return [];
    return book.people.filter((x) => x.name.includes(typed) && !planned.some((o) => o.driver === x.name && (o.id !== c.id || o.phone === x.phone)))
      .map((x) => ({ ...x, key: x.id, text: x.name, sub: x.phone }));
  };
  const placeIdeas = (c, s) => {
    const typed = s.place.replace(/\s/g, '');
    const i = c.stops.indexOf(s);
    const asked = waiting.map((w) => ({ place: w.place, sub: `신청 ${w.asks.reduce((n, a) => n + a.people, 0)}명` }));
    const others = planned.map((o) => ({ ...o, stops: o.stops.filter((x) => x.id !== s.id) }));
    return [...asked, ...stopIdeas(book.courses, others, c.stops[i - 1]?.place).filter((x) => !asked.some((a) => samePlace(a.place, x.place)))]
      .filter((x) => x.place.replace(/\s/g, '').includes(typed) && x.place !== s.place).slice(0, 12).map((x) => ({ ...x, key: x.place, text: x.place }));
  };
  // 저장된 코스에서 마지막 정류장 다음에 서던 곳. 한 번 누르면 시간까지 들어간다
  const nextIdeas = (c) => {
    const last = c.stops.at(-1);
    if (!last?.place.trim() || !last.time || c.stops.length >= 40) return [];
    return stopIdeas(book.courses, planned, last.place).filter((x) => x.follows).slice(0, 4)
      .map((x) => ({ ...x, key: x.place, text: `+ ${x.place}`, sub: korTime(addMin(last.time, x.gap) ?? last.time) }));
  };
  const courseIdeas = planned.length >= 20 ? [] : book.courses.filter((x) => !planned.some((c) => c.name === x.car.name && c.area === x.car.area))
    .map((x) => ({ ...x, key: x.id, text: [x.car.name, x.car.area].filter(Boolean).join(' '), sub: courseSub(x) }));
  const names = (asks) => asks.map((a) => `${a.name} ${a.people}명`).join(', ');

  return (
    <>
      <BackHeader title={title} fallback={`ride-${id}`} />
      <main>
        {failed && <Failed onRetry={load} />}
        {plan && r.past && <Empty>지난 날짜의 운행이에요.</Empty>}
        {plan && !r.past && (
          <form id="plan" onSubmit={submit}>
            <p className="ridefor"><b>{r.title}</b>{monthDay(r.day)}{r.starts && ` ${korTime(r.starts)}`}</p>
            {dirty && r.version > 0 && <button type="button" className="link" onClick={undoDraft}>고친 것 되돌리기</button>}
            {waiting.length > 0 && (
              <section className="news waiting">
                <h2>배정할 신청 <small>{waiting.reduce((n, w) => n + w.asks.length, 0)}건</small></h2>
                <ul>{waiting.map((w) => (
                  <li key={w.asks[0].id}><div><h3>{w.place}</h3><p>{names(w.asks)}</p></div><button type="button" className="edit" aria-label={`${w.place} 배정하기`} onClick={() => setPlacing(w)}>배정</button></li>
                ))}</ul>
              </section>
            )}
            {!plan.cars.length && data.old.length > 0 && (
              <>
                {sameOld && <button type="button" className="btn soft again" onClick={() => copyOld(sameOld)}>지난 {sameOld.title} 시간표 그대로 쓰기<small>{monthDay(sameOld.day)} · 차량 {sameOld.cars.length}대</small></button>}
                <label htmlFor="old">지난 시간표에서 시작하기</label>
                <select className="f" id="old" value="" onChange={(e) => copyOld(data.old.find((o) => o.id === Number(e.target.value)))}>
                  <option value="">가져올 운행을 골라주세요</option>
                  {data.old.map((o) => <option key={o.id} value={o.id}>{monthDay(o.day)} {o.title}</option>)}
                </select>
              </>
            )}
            {plan.cars.map((c) => (
              <fieldset className="car" key={c.id}>
                <legend className="sr">{c.name || '차량'}</legend>
                <div className="line1">
                  <input className="cname" aria-label="차량 이름" placeholder="1호차" maxLength={20} value={c.name} onChange={(e) => setCar(c.id, () => ({ name: e.target.value }))} />
                  <input aria-label={`${c.name} 방면`} placeholder="방면 (예: 하양)" maxLength={30} value={c.area} onChange={(e) => setCar(c.id, () => ({ area: e.target.value }))} />
                  <button type="button" onClick={() => update((p) => ({ cars: p.cars.filter((x) => x.id !== c.id) }))} aria-label={`${c.name} 빼기`}>빼기</button>
                </div>
                <button type="button" className="needs" role="switch" aria-checked={!!c.need} onClick={() => setCar(c.id, () => (c.driver_id ? { need: false, driver: '', phone: '', driver_id: null } : { need: !c.need }))}><span>운행자 필요</span><i className="sw" /></button>
                {c.need && <p className="t">{c.driver_id ? `${c.driver}님이 운행하기로 했어요. 끄면 자원이 취소돼요.` : "교인이 '운행할게요'를 눌러 자원할 수 있어요."}</p>}
                {!c.need && <div className="line1">
                  <input aria-label={`${c.name} 기사님`} placeholder="기사님" maxLength={20} value={c.driver} onFocus={() => setActive({ id: c.id })} onChange={(e) => setCar(c.id, () => ({ driver: e.target.value }))} />
                  <input type="tel" aria-label={`${c.name} 전화번호`} placeholder="전화번호" maxLength={20} value={c.phone} onChange={(e) => setCar(c.id, () => ({ phone: e.target.value }))} />
                </div>}
                <Ideas label="저장된 운행자" list={personIdeas(c)} onPick={(x) => { setCar(c.id, () => ({ driver: x.name, phone: x.phone })); setActive(null); }} />
                {c.stops.map((s, i) => {
                  const riders = r.asks.filter((a) => stopOf(a) === s.id);
                  return (
                    <div className="stop" key={s.id}>
                      <button type="button" className={`time${s.gap === undefined ? '' : ' auto'}`} aria-label={`${s.place || '정류장'} 시간 ${s.time ? korTime(s.time) : '고르기'}`} aria-expanded={timing === s.id} onClick={() => setTiming(timing === s.id ? null : s.id)}>{s.time ? korTime(s.time) : '시간'}</button>
                      <input aria-label="정류장 장소" placeholder="장소" maxLength={40} value={s.place} autoFocus={active?.focus && active.id === s.id} enterKeyHint="next"
                        onFocus={() => { setTiming(null); if (active?.id !== s.id) setActive({ id: s.id }); }} onChange={(e) => setStop(c.id, s.id, { place: e.target.value })}
                        onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; e.preventDefault(); if (s.place.trim() && s === c.stops.at(-1) && c.stops.length < 40) addStop(c.id); }} />
                      <button type="button" className="ic" aria-label={`${s.place || '정류장'} 빼기`} onClick={() => setCar(c.id, (x) => ({ stops: flowTimes(x.stops.filter((y) => y.id !== s.id)) }))}><Icon name="close" size={18} /></button>
                      {active?.id === s.id && <Ideas label="저장된 장소" list={placeIdeas(c, s)} onPick={(x) => pickStop(c.id, s.id, x)} />}
                      {timing === s.id && (
                        <TimePick label={`${s.place || '정류장'} 시간 고르기`} value={s.time} near={c.stops[i - 1]?.time || r.starts} onChange={(time) => setStop(c.id, s.id, { time, gap: undefined })}
                          onNext={c.stops[i + 1] && (() => setTiming(c.stops[i + 1].id))} onClose={() => setTiming(null)} />
                      )}
                      {riders.length > 0 && (
                        <div className="riders">{riders.map((a) => (
                          <button type="button" key={a.id} aria-label={`${a.name} 배정 바꾸기`} onClick={() => setPlacing({ place: a.place, asks: [a], from: s.id })}>{a.name} {a.people}명</button>
                        ))}</div>
                      )}
                    </div>
                  );
                })}
                {c.stops.length < 40 && <button type="button" className="addstop" onClick={() => addStop(c.id)}><Icon name="plus" size={18} />정류장 추가</button>}
                <Ideas label="다음에 서던 곳" list={nextIdeas(c)} onPick={(x) => pickStop(c.id, null, x)} />
              </fieldset>
            ))}
            {courseIdeas.length > 0 && <div className="courses"><h2>저장된 코스 넣기</h2><Ideas label="저장된 코스" list={courseIdeas} onPick={addCourse} /></div>}
            {plan.cars.length < 20 && <button type="button" className="btn soft" onClick={() => update((p) => ({ cars: [...p.cars, { ...newCar(p.cars), stops: [newStop()] }] }))}><Icon name="plus" size={22} />차량 추가</button>}
            {(book.people.length > 0 || book.courses.length > 0) && <button type="button" className="link" onClick={() => setListing(true)}>저장된 운행자·코스 관리</button>}
          </form>
        )}
      </main>
      {plan && !r.past && <SubmitBar form="plan" disabled={busy || (r.version > 0 && !dirty)}>{busy ? '올리는 중' : r.version ? '바뀐 시간표 알리기' : '시간표 확정하고 알리기'}</SubmitBar>}
      {listing && <BookSheet book={book} onClose={() => setListing(false)}
        onDrop={(kind, id) => setBook((b) => (kind === 'person' ? { ...b, people: b.people.filter((x) => x.id !== id) } : { ...b, courses: b.courses.filter((x) => x.id !== id) }))} />}
      {placing && (
        <PlaceSheet placing={placing} cars={plan.cars} onClose={() => setPlacing(null)}
          onStop={(stopId) => { seat(placing.asks.map((a) => a.id), stopId); setPlacing(null); }}
          onNew={(carId) => {
            const stop = newStop(placing.place);
            update((p) => ({
              cars: carId ? p.cars.map((c) => (c.id === carId ? { ...c, stops: flowTimes([...c.stops, stop]) } : c)) : [...p.cars, { ...newCar(p.cars), stops: [stop] }],
              seats: p.seats.map((s) => (placing.asks.some((a) => a.id === s.id) ? { ...s, stop: stop.id } : s)),
            }));
            setTiming(stop.id);
            say('정류장을 넣었어요. 시간을 골라주세요');
            setPlacing(null);
          }} />
      )}
    </>
  );
}

// 신청한 사람을 어느 정류장에서 태울지 고른다
function PlaceSheet({ placing, cars, onStop, onNew, onClose }) {
  return (
    <Sheet label="정류장 배정" onClose={onClose}>
      <p>{placing.place}<span className="t">{placing.asks.map((a) => a.name).join(', ')}님을 어디에서 태울까요?</span></p>
      <div className="scroll">
        {cars.map((c) => (
          <div className="pickcar" key={c.id}>
            <h3>{[c.name, c.area].filter(Boolean).join(' · ')}</h3>
            {c.stops.filter((s) => s.place.trim()).map((s) => (
              <button key={s.id} type="button" aria-pressed={s.id === placing.from} onClick={() => onStop(s.id)}><span>{s.place}</span><small>{s.time ? korTime(s.time) : '시간 없음'}</small></button>
            ))}
            <button type="button" className="new" onClick={() => onNew(c.id)}><Icon name="plus" size={18} /><span>'{placing.place}' 정류장 새로 넣기</span></button>
          </div>
        ))}
        {cars.length < 20 && <button type="button" className="btn soft" onClick={() => onNew(null)}><Icon name="plus" size={20} />새 차량에 넣기</button>}
        {placing.from && <button type="button" className="btn g" onClick={() => onStop(null)}>배정 풀기</button>}
      </div>
      <button className="btn g" onClick={onClose}>닫기</button>
    </Sheet>
  );
}
