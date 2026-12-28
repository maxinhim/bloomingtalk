import { randomBytes } from 'node:crypto';
import { allStops, findStop, matchStop, putStop, samePlace, seatText, withDrivers } from '../shared/ride.js';
import { db, tx } from './db.js';
import { need } from './fail.js';
import { AFF, AFF_NAME } from './posts.js';
import { notify } from './push.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const id = (v) => { const n = Number(v); need(Number.isSafeInteger(n) && n > 0); return n; };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TODAY = "(now() at time zone 'Asia/Seoul')::date";
const dayText = (day) => `${+day.slice(5, 7)}월 ${+day.slice(8)}일`;

// 광고 탭의 운행신청: 오늘부터의 운행과 내 신청. 신청한 사람의 수는 관리자에게만 보인다
export async function rides(_a, me) {
  const rows = await db.rows(`select r.id, r.title, r.day, r.starts, r.is_open, r.version, r.cars, a.place, a.stop, d.car as drives,
      array(select car from ride_drivers where ride_id = r.id) as taken, n.asks, n.people, n.waiting
    from rides r left join ride_asks a on a.ride_id = r.id and a.user_id = $1
    left join ride_drivers d on d.ride_id = r.id and d.user_id = $1
    left join lateral (select count(*) as asks, coalesce(sum(people), 0) as people, coalesce(sum(people) filter (where stop is null), 0) as waiting
      from ride_asks where ride_id = r.id) n on $2
    where r.day >= ${TODAY} order by r.day, r.starts, r.id`, [me.id, me.is_admin]);
  return rows.map(({ cars, stop, taken, drives, ...r }) => ({
    ...r, seat: findStop(cars, stop), needs: cars.filter((c) => c.need && !taken.includes(c.id)).length, drives: cars.find((c) => c.id === drives)?.name,
  }));
}

const driversOf = (q, rideId) => q.rows('select d.car, d.user_id, d.phone, u.name from ride_drivers d join users u on u.id = d.user_id where d.ride_id = $1', [rideId]);

export async function ride(a, me) {
  const r = await db.one(`select id, title, day, starts, note, is_open, cars, version, planned_at, day < ${TODAY} as past from rides where id = $1`, [id(a.id)]);
  need(r, 'gone', 404);
  const [mine, drivers, riders, asks, old] = await Promise.all([
    db.one('select place, people, note, stop from ride_asks where ride_id = $1 and user_id = $2', [r.id, me.id]),
    driversOf(db, r.id),
    // 시간표에 함께 보이는 이름과 인원. 남긴 말과 아직 배정하지 않은 신청은 관리자에게만 준다
    db.rows('select a.stop, a.people, u.name from ride_asks a join users u on u.id = a.user_id where a.ride_id = $1 and a.stop is not null order by a.id', [r.id]),
    me.is_admin ? db.rows(`select a.id, a.user_id, a.place, a.people, a.note, a.stop, a.rev, u.name, u.avatar, ${AFF_NAME}
      from ride_asks a join users u on u.id = a.user_id ${AFF} where a.ride_id = $1 order by a.id`, [r.id]) : undefined,
    r.version ? [] : db.rows('select cars from rides where version > 0 order by day desc, id desc limit 3'),
  ]);
  // 시간표가 나오기 전에는 지난 운행에서 섰던 곳을 보기로 보여준다
  const places = [...new Set(old.flatMap((o) => allStops(o.cars).map((x) => x.stop.place)))].slice(0, 60);
  return { ...r, cars: withDrivers(r.cars, drivers), mine, riders, asks, places };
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
  need(place && place.length <= 40 && note.length <= 100 && Number.isInteger(a.people) && a.people >= 1 && a.people <= 20);
  const send = await tx(async (q) => {
    const r = await lockRide(q, a.id);
    need(r.is_open, 'ride_closed');
    const old = await q.one('select * from ride_asks where ride_id = $1 and user_id = $2', [r.id, me.id]);
    // 시간표에서 고른 정류장이면 바로 배정하고, 장소를 그대로 두었으면 관리자가 배정한 곳을 지킨다
    const picked = findStop(r.cars, a.stop);
    const stop = picked ? picked.stop.id : old?.place === place ? old.stop : matchStop(r.cars, place);
    if (old && old.place === place && old.people === a.people && old.note === note && old.stop === stop) return null;
    await q.run(`insert into ride_asks (ride_id, user_id, place, people, note, stop) values ($1, $2, $3, $4, $5, $6)
      on conflict (ride_id, user_id) do update set place = excluded.place, people = excluded.people,
        note = excluded.note, stop = excluded.stop, rev = ride_asks.rev + 1`, [r.id, me.id, place, a.people, note, stop]);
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

// 운행자 자원 ---------------------------------------------------------------

// 그 차에 타는 사람들에게 운행자가 바뀐 것을 알린다
async function tellCar(q, r, me, car, words) {
  const sends = [];
  for (const ask of await q.rows('select user_id, stop from ride_asks where ride_id = $1 and stop = any($2::text[])', [r.id, car.stops.map((s) => s.id)])) {
    sends.push(await tellRider(q, r, me, ask.user_id, `${words} ${seatText(findStop([car], ask.stop))}`));
  }
  return sends;
}

export async function drive(a, me) {
  const phone = text(a.phone);
  need(phone.length <= 20);
  sendAll(await tx(async (q) => {
    const r = await lockRide(q, a.id);
    const car = r.cars.find((c) => c.id === a.car);
    need(car?.need, 'ride_no_need');
    const drivers = await driversOf(q, r.id);
    need(!drivers.some((d) => d.car === car.id), 'ride_taken', 409);
    need(!drivers.some((d) => d.user_id === me.id), 'ride_driving', 409);
    await q.run('insert into ride_drivers (ride_id, car, user_id, phone) values ($1, $2, $3, $4)', [r.id, car.id, me.id, phone]);
    return [await tellAdmins(q, r, me, `${car.name} 운행자로 자원했어요`), ...await tellCar(q, r, me, car, `운행자가 정해졌어요(${me.name}).`)];
  }));
}

// 자원한 사람이 취소하거나 관리자가 뺀다
export async function dropDrive(a, me) {
  sendAll(await tx(async (q) => {
    const r = await lockRide(q, a.id);
    const car = r.cars.find((c) => c.id === a.car);
    const old = car && await q.one('delete from ride_drivers where ride_id = $1 and car = $2 and (user_id = $3 or $4) returning user_id', [r.id, car.id, me.id, me.is_admin]);
    need(old, 'gone', 404);
    const riders = await tellCar(q, r, me, car, '운행자를 다시 찾고 있어요.');
    return old.user_id === me.id
      ? [await tellAdmins(q, r, me, `${car.name} 운행을 취소했어요. 운행자가 다시 필요해요.`), ...riders]
      : [...riders, await tellRider(q, r, me, old.user_id, `${car.name} 운행자에서 빠졌어요`)];
  }));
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
    const riders = changed ? await q.rows('select user_id from ride_asks where ride_id = $1 union select user_id from ride_drivers where ride_id = $1', [old.id]) : [];
    const words = old.day === f.day ? '운행 안내가 바뀌었어요. 확인해주세요.' : `운행 날짜가 ${dayText(f.day)}로 바뀌었어요`;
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
      select user_id, $2, 'ride_off', $3 from (select user_id from ride_asks where ride_id = $1 union select user_id from ride_drivers where ride_id = $1) x
      where user_id <> $2 returning user_id`, [found.id, me.id, `${dayText(found.day)} ${found.title}`]);
    await q.run('delete from rides where id = $1', [found.id]);
    return { r: found, users: told.map((x) => x.user_id) };
  });
  if (users.length) notify(users, { title: `${r.title} 운행`, body: `${dayText(r.day)} 운행이 취소되었어요`, tag: 'rides' });
}

function readCars(list) {
  need(Array.isArray(list) && list.length && list.length <= 20);
  const seen = new Set();
  const key = (v) => { need(typeof v === 'string' && /^[\w-]{1,20}$/.test(v) && !seen.has(v)); seen.add(v); return v; };
  const short = (v, max) => { const s = text(v); need(s.length <= max); return s; };
  return list.map((c) => {
    need(Array.isArray(c?.stops) && c.stops.length <= 40);
    const car = { id: key(c.id), name: short(c.name, 20), area: short(c.area, 30), driver: '', phone: '', need: c.need === true };
    if (!car.need) Object.assign(car, { driver: short(c.driver, 20), phone: short(c.phone, 20) });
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
const flat = (cars) => JSON.stringify(cars.map((c) => [c.name, c.area, c.driver, c.phone, !!c.need, c.stops.map((s) => [s.place, s.time])]));
const seatKey = (x) => (x ? JSON.stringify([x.car.name, x.car.driver, x.car.phone, x.stop.place, x.stop.time]) : '');

function riderWords(before, after, place, first, changed) {
  if (after && !before) return `탑승 시간이 정해졌어요. ${seatText(after)}`;
  if (after && seatKey(before) !== seatKey(after)) return `내 탑승 안내가 바뀌었어요. ${seatText(after)}`;
  if (!after && before) return `탑승 시간을 다시 정하고 있어요. 신청한 곳: ${place}`;
  if (!changed) return null;
  if (after) return `시간표가 바뀌었어요. 내 시간은 그대로예요. ${seatText(after)}`;
  return `${first ? '시간표가 나왔어요' : '시간표가 바뀌었어요'}. 내 탑승 시간은 아직 정하는 중이에요.`;
}

// 다음에 빨리 짤 수 있게 운행자와 코스를 남긴다. 이름이나 방면을 고친 차량은 예전 코스를 새것으로 바꾼다
async function keepBook(q, r, cars) {
  await q.run("select pg_advisory_xact_lock(hashtext('ride_book'))");
  for (const c of cars) {
    if (c.driver) {
      const known = !c.phone && await q.one("select 1 from ride_people where name = $1 and phone <> ''", [c.driver]);
      if (!known) await q.run('insert into ride_people (name, phone) values ($1, $2) on conflict (name, phone) do update set used_at = now()', [c.driver, c.phone]);
      if (c.phone) await q.run("delete from ride_people where name = $1 and phone = ''", [c.driver]);
    }
    const old = r.cars.find((x) => x.id === c.id);
    if (old && (old.name !== c.name || old.area !== c.area)) await q.run('delete from ride_courses where title = $1 and name = $2 and area = $3', [r.title, old.name, old.area]);
  }
  for (const c of cars.filter((x) => x.stops.length)) {
    await q.run(`insert into ride_courses (title, name, area, starts, car) values ($1, $2, $3, $4, $5)
      on conflict (title, name, area) do update set starts = excluded.starts, car = excluded.car, used_at = now()`, [r.title, c.name, c.area, r.starts, JSON.stringify(c)]);
  }
}

export async function rideBook() {
  const [people, courses] = await Promise.all([
    db.rows('select id, name, phone from ride_people order by used_at desc, id limit 100'),
    db.rows('select id, title, starts, car from ride_courses order by used_at desc, id limit 60'),
  ]);
  return { people, courses };
}

export async function dropRideBook(a) {
  need(['person', 'course'].includes(a.kind));
  await db.run(`delete from ${a.kind === 'person' ? 'ride_people' : 'ride_courses'} where id = $1`, [id(a.id)]);
}

// 시간표를 확정하거나 고친다. seats는 화면에서 배정한 [{id, rev, stop}]이고, 그사이 바뀌거나 새로 온 신청은 건드리지 않는다
export async function savePlan(a, me) {
  const cars = readCars(a.cars);
  need(Number.isInteger(a.version) && Array.isArray(a.seats) && a.seats.length <= 1000);
  const { sends, told } = await tx(async (q) => {
    const r = await lockRide(q, a.id);
    need(r.version === a.version, 'ride_stale', 409);
    const drivers = await driversOf(q, r.id);
    const was = withDrivers(r.cars, drivers);
    const now = withDrivers(cars, drivers);
    const changed = !r.version || flat(was) !== flat(now);
    await q.run('update rides set cars = $2, version = version + 1, planned_at = case when $3 then now() else planned_at end where id = $1',
      [r.id, JSON.stringify(cars), changed]);
    if (changed) await keepBook(q, r, cars);
    const list = [];
    for (const ask of await q.rows('select * from ride_asks where ride_id = $1 order by id', [r.id])) {
      const seat = a.seats.find((s) => s?.id === ask.id && s.rev === ask.rev);
      const after = findStop(now, seat ? seat.stop : ask.stop);
      const stop = after?.stop.id ?? null;
      if (stop !== ask.stop) await q.run('update ride_asks set stop = $2 where id = $1', [ask.id, stop]);
      const words = riderWords(findStop(was, ask.stop), after, ask.place, !r.version, changed);
      if (words) list.push(await tellRider(q, r, me, ask.user_id, words));
    }
    // 자원한 운행자에게는 자기 차가 바뀌거나 빠졌을 때만 알린다
    for (const d of drivers) {
      const before = was.find((c) => c.id === d.car);
      const after = now.find((c) => c.id === d.car && c.need);
      if (!after) await q.run('delete from ride_drivers where ride_id = $1 and car = $2', [r.id, d.car]);
      if (!after) list.push(await tellRider(q, r, me, d.user_id, `${before.name} 운행자에서 빠졌어요`));
      else if (flat([before]) !== flat([after])) list.push(await tellRider(q, r, me, d.user_id, `운행할 ${after.name}의 시간표가 바뀌었어요. 확인해주세요.`));
    }
    return { sends: list, told: list.filter(Boolean).length };
  });
  sendAll(sends);
  return { told };
}

// 신청 한 건을 바로 배정한다. stop은 시간표에 있는 정류장, time은 신청한 곳에 새로 서는 시간이고, 둘 다 없으면 배정을 푼다.
// 탑승 시간이 바뀌는 본인과, 정류장이 늘어난 차의 자원한 운행자에게만 알린다
export async function seatAsk(a, me) {
  sendAll(await tx(async (q) => {
    const r = await lockRide(q, a.id);
    const ask = await q.one('select * from ride_asks where id = $1 and ride_id = $2', [id(a.ask), r.id]);
    need(ask && ask.rev === a.rev, 'ask_stale', 409);
    const drivers = await driversOf(q, r.id);
    const sends = [];
    let { cars } = r;
    let stop = a.stop ?? null;
    if (a.time) {
      need(TIME.test(a.time));
      const car = cars.find((c) => c.id === a.car);
      need(car, 'ride_stale', 409);
      stop = car.stops.find((s) => s.time === a.time && samePlace(s.place, ask.place))?.id;
      if (!stop) {
        need(car.stops.length < 40);
        stop = randomBytes(6).toString('hex');
        const next = { ...car, stops: putStop(car.stops, { id: stop, place: ask.place, time: a.time }) };
        cars = cars.map((c) => (c === car ? next : c));
        await q.run('update rides set cars = $2, version = version + 1, planned_at = now() where id = $1', [r.id, JSON.stringify(cars)]);
        await keepBook(q, r, [next]);
        const driver = car.need && drivers.find((d) => d.car === car.id);
        if (driver) sends.push(await tellRider(q, r, me, driver.user_id, `운행할 ${car.name}의 시간표가 바뀌었어요. 확인해주세요.`));
      }
    }
    const now = withDrivers(cars, drivers);
    need(!stop || findStop(now, stop), 'ride_stale', 409);
    if (stop === ask.stop) return sends;
    // rev를 올려, 이 신청을 예전에 불러온 화면이 배정을 되돌리지 못하게 한다
    await q.run('update ride_asks set stop = $2, rev = rev + 1 where id = $1', [ask.id, stop]);
    sends.push(await tellRider(q, r, me, ask.user_id, riderWords(findStop(withDrivers(r.cars, drivers), ask.stop), findStop(now, stop), ask.place, false, true)));
    return sends;
  }));
}

// 새 시간표를 만들 때 불러올 지난 시간표
export const oldPlans = (a) => db.rows('select id, title, day, starts, cars from rides where version > 0 and id <> $1 order by day desc, id desc limit 12', [id(a.id)]);
