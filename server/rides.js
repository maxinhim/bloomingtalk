import { allStops, findStop, matchStop, seatText } from '../shared/ride.js';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { AFF } from './posts.js';
import { notify } from './push.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TODAY = "(now() at time zone 'Asia/Seoul')::date";
const dayText = (day) => `${+day.slice(5, 7)}월 ${+day.slice(8)}일`;

// 메인 화면: 오늘부터의 운행과 내 신청. 신청한 사람의 수는 관리자에게만 보인다
export async function rides(_a, me) {
  const rows = await db.rows(`select r.id, r.title, r.day, r.starts, r.is_open, r.version, r.cars, a.place, a.stop,
      n.asks, n.people, n.waiting
    from rides r left join ride_asks a on a.ride_id = r.id and a.user_id = $1
    left join lateral (select count(*) as asks, coalesce(sum(people), 0) as people, count(*) filter (where stop is null) as waiting
      from ride_asks where ride_id = r.id) n on $2
    where r.day >= ${TODAY} order by r.day, r.starts, r.id`, [me.id, me.is_admin]);
  return rows.map(({ cars, stop, ...r }) => ({ ...r, seat: findStop(cars, stop) }));
}

export async function ride(a, me) {
  const r = await db.one(`select id, title, day, starts, note, is_open, cars, back, version, planned_at, day < ${TODAY} as past from rides where id = $1`, [id(a.id)]);
  need(r, 'gone', 404);
  const [mine, asks, old] = await Promise.all([
    db.one('select place, people, goes_home, note, stop from ride_asks where ride_id = $1 and user_id = $2', [r.id, me.id]),
    me.is_admin ? db.rows(`select a.id, a.user_id, a.place, a.people, a.goes_home, a.note, a.stop, a.rev, u.name, u.avatar, c.name || '-' || f.name as aff
      from ride_asks a join users u on u.id = a.user_id ${AFF} where a.ride_id = $1 order by a.id`, [r.id]) : undefined,
    r.version ? [] : db.rows('select cars from rides where version > 0 order by day desc, id desc limit 3'),
  ]);
  // 시간표가 나오기 전에는 지난 운행에서 섰던 곳을 보기로 보여준다
  const places = [...new Set(old.flatMap((o) => allStops(o.cars).map((x) => x.stop.place)))].slice(0, 60);
  return { ...r, mine, asks, places };
}

// 시간표를 고치는 일과 신청이 겹쳐도 어긋나지 않게 운행 한 줄을 잠그고 바꾼다
async function lockRide(q, rideId) {
  const r = await q.one(`select *, day < ${TODAY} as past from rides where id = $1 for update`, [id(rideId)]);
  need(r, 'gone', 404);
  need(!r.past, 'ride_past');
  return r;
}

// 신청이 들어오거나 바뀌거나 취소되면 다른 관리자 모두에게 알린다
async function tellAdmins(q, r, me, words) {
  const rows = await q.rows(`insert into notifications (user_id, actor_id, ride_id, kind, item)
    select id, $1, $2, 'ride_ask', $3 from users where is_admin and status = 'approved' and id <> $1 returning user_id`, [me.id, r.id, words]);
  return () => notify(rows.map((x) => x.user_id), { title: `${r.title} 운행`, body: `${me.name}님이 ${words}`, tag: `ride-${r.id}` });
}

// 신청한 사람에게 알린다. 아직 읽지 않은 같은 운행의 알림은 새 것으로 바꿔 쌓이지 않게 한다
async function tellRider(q, r, me, user, words) {
  if (user === me.id) return null;
  await q.run("delete from notifications where user_id = $1 and ride_id = $2 and kind = 'ride_plan' and not is_read", [user, r.id]);
  await q.run("insert into notifications (user_id, actor_id, ride_id, kind, item) values ($1, $2, $3, 'ride_plan', $4)", [user, me.id, r.id, words]);
  return () => notify([user], { title: `${r.title} 운행`, body: words, tag: `ride-${r.id}` });
}

const sendAll = (sends) => sends.forEach((send) => send?.());

export async function askRide(a, me) {
  const place = text(a.place);
  const note = text(a.note);
  need(place && place.length <= 40 && note.length <= 100 && Number.isInteger(a.people) && a.people >= 1 && a.people <= 20 && typeof a.goes_home === 'boolean');
  const send = await tx(async (q) => {
    const r = await lockRide(q, a.id);
    need(r.is_open, 'ride_closed');
    const old = await q.one('select * from ride_asks where ride_id = $1 and user_id = $2', [r.id, me.id]);
    // 시간표에서 고른 정류장이면 바로 배정하고, 장소를 그대로 두었으면 관리자가 배정한 곳을 지킨다
    const picked = findStop(r.cars, a.stop);
    const stop = picked ? picked.stop.id : old?.place === place ? old.stop : matchStop(r.cars, place);
    if (old && old.place === place && old.people === a.people && old.goes_home === a.goes_home && old.note === note && old.stop === stop) return null;
    await q.run(`insert into ride_asks (ride_id, user_id, place, people, goes_home, note, stop) values ($1, $2, $3, $4, $5, $6, $7)
      on conflict (ride_id, user_id) do update set place = excluded.place, people = excluded.people, goes_home = excluded.goes_home,
        note = excluded.note, stop = excluded.stop, rev = ride_asks.rev + 1`, [r.id, me.id, place, a.people, a.goes_home, note, stop]);
    return tellAdmins(q, r, me, `운행 신청을 ${old ? '바꿨어요' : '했어요'}. ${place} · ${a.people}명`);
  });
  send?.();
}

export async function dropRideAsk(a, me) {
  const send = await tx(async (q) => {
    const r = await lockRide(q, a.id);
    const old = await q.one('delete from ride_asks where ride_id = $1 and user_id = $2 returning place, people', [r.id, me.id]);
    return old && tellAdmins(q, r, me, `운행 신청을 취소했어요. ${old.place} · ${old.people}명`);
  });
  send?.();
}

// 관리자 -------------------------------------------------------------------

export async function saveRide(a, me) {
  const f = { title: text(a.title), day: text(a.day), starts: text(a.starts), note: text(a.note) };
  need(f.title && f.title.length <= 40 && /^\d{4}-\d\d-\d\d$/.test(f.day) && (!f.starts || TIME.test(f.starts)) && f.note.length <= 500);
  const values = [f.title, f.day, f.starts, f.note];
  const { saved, sends } = await tx(async (q) => {
    need((await q.one(`select $1::date >= ${TODAY} as ok`, [f.day])).ok, 'ride_past');
    if (!a.id) return { saved: await q.one('insert into rides (title, day, starts, note) values ($1, $2, $3, $4) returning id', values), sends: [] };
    const old = await lockRide(q, a.id);
    await q.run('update rides set title = $1, day = $2, starts = $3, note = $4 where id = $5', [...values, old.id]);
    const changed = ['title', 'day', 'starts', 'note'].some((k) => old[k] !== f[k]);
    const riders = changed ? await q.rows('select user_id from ride_asks where ride_id = $1', [old.id]) : [];
    const words = old.day === f.day ? '운행 안내가 바뀌었어요. 확인해주세요' : `운행 날짜가 ${dayText(f.day)}로 바뀌었어요`;
    const list = [];
    for (const x of riders) list.push(await tellRider(q, { ...old, ...f }, me, x.user_id, words));
    return { saved: { id: old.id }, sends: list };
  });
  sendAll(sends);
  return saved;
}

export async function setRideOpen(a) {
  need(typeof a.on === 'boolean');
  need(await db.run('update rides set is_open = $2 where id = $1', [id(a.id), a.on]), 'gone', 404);
}

export async function deleteRide(a, me) {
  const { r, users } = await tx(async (q) => {
    const found = await q.one(`select id, title, day, day < ${TODAY} as past from rides where id = $1 for update`, [id(a.id)]);
    need(found, 'gone', 404);
    const told = found.past ? [] : await q.rows(`insert into notifications (user_id, actor_id, kind, item)
      select user_id, $2, 'ride_off', $3 from ride_asks where ride_id = $1 and user_id <> $2 returning user_id`, [found.id, me.id, `${dayText(found.day)} ${found.title}`]);
    await q.run('delete from rides where id = $1', [found.id]);
    return { r: found, users: told.map((x) => x.user_id) };
  });
  if (users.length) notify(users, { title: `${r.title} 운행`, body: `${dayText(r.day)} 운행이 취소되었어요`, tag: 'home' });
}

function readCars(list) {
  need(Array.isArray(list) && list.length && list.length <= 20);
  const seen = new Set();
  const key = (v) => { need(typeof v === 'string' && /^[\w-]{1,20}$/.test(v) && !seen.has(v)); seen.add(v); return v; };
  const short = (v, max) => { const s = text(v); need(s.length <= max); return s; };
  return list.map((c) => {
    need(Array.isArray(c?.stops) && c.stops.length <= 40);
    const car = { id: key(c.id), name: short(c.name, 20), area: short(c.area, 30), driver: short(c.driver, 20), phone: short(c.phone, 20) };
    need(car.name);
    const stops = c.stops.map((s) => {
      const stop = { id: key(s?.id), place: short(s.place, 40), time: text(s.time) };
      need(stop.place && TIME.test(stop.time));
      return stop;
    });
    return { ...car, stops: stops.sort((x, y) => x.time.localeCompare(y.time)) };
  });
}

// jsonb는 키 순서를 지키지 않으므로 내용만 견준다
const flat = (cars) => JSON.stringify(cars.map((c) => [c.name, c.area, c.driver, c.phone, c.stops.map((s) => [s.place, s.time])]));
const seatKey = (x) => (x ? JSON.stringify([x.car.name, x.car.driver, x.car.phone, x.stop.place, x.stop.time]) : '');

function riderWords(before, after, place, first, changed) {
  if (after && !before) return `탑승 시간이 정해졌어요. ${seatText(after)}`;
  if (after && seatKey(before) !== seatKey(after)) return `내 탑승 안내가 바뀌었어요. ${seatText(after)}`;
  if (!after && before) return `탑승 시간을 다시 정하고 있어요. 신청한 곳: ${place}`;
  if (!changed) return null;
  if (after) return `시간표가 바뀌었어요. 내 시간은 그대로예요. ${seatText(after)}`;
  return `${first ? '시간표가 나왔어요' : '시간표가 바뀌었어요'}. 내 탑승 시간은 아직 정하는 중이에요`;
}

// 시간표를 확정하거나 고친다. seats는 화면에서 배정한 [{id, rev, stop}]이고, 그사이 바뀌거나 새로 온 신청은 건드리지 않는다
export async function savePlan(a, me) {
  const cars = readCars(a.cars);
  const back = text(a.back);
  need(back.length <= 300 && Number.isInteger(a.version) && Array.isArray(a.seats) && a.seats.length <= 1000);
  const { sends, told } = await tx(async (q) => {
    const r = await lockRide(q, a.id);
    need(r.version === a.version, 'ride_stale', 409);
    const changed = !r.version || flat(r.cars) !== flat(cars) || r.back !== back;
    await q.run('update rides set cars = $2, back = $3, version = version + 1, planned_at = case when $4 then now() else planned_at end where id = $1',
      [r.id, JSON.stringify(cars), back, changed]);
    const list = [];
    for (const ask of await q.rows('select * from ride_asks where ride_id = $1 order by id', [r.id])) {
      const seat = a.seats.find((s) => s?.id === ask.id && s.rev === ask.rev);
      const after = findStop(cars, seat ? seat.stop : ask.stop);
      const stop = after?.stop.id ?? null;
      if (stop !== ask.stop) await q.run('update ride_asks set stop = $2 where id = $1', [ask.id, stop]);
      const words = riderWords(findStop(r.cars, ask.stop), after, ask.place, !r.version, changed);
      if (words) list.push(await tellRider(q, r, me, ask.user_id, words));
    }
    return { sends: list, told: list.filter(Boolean).length };
  });
  sendAll(sends);
  return { told };
}

// 새 시간표를 만들 때 불러올 지난 시간표
export const oldPlans = (a) => db.rows('select id, title, day, cars, back from rides where version > 0 and id <> $1 order by day desc, id desc limit 12', [id(a.id)]);
