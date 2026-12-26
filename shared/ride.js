// 화면과 서버가 함께 쓰는 차량 운행 계산

// '19:30' -> '오후 7:30'
export const korTime = (hm) => {
  const [h, m] = hm.split(':');
  return `${+h < 12 ? '오전' : '오후'} ${+h % 12 || 12}:${m}`;
};

// 띄어쓰기만 다른 곳은 같은 곳으로 본다
export const samePlace = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, '');

export const allStops = (cars) => cars.flatMap((car) => car.stops.map((stop) => ({ car, stop })));
export const findStop = (cars, id) => (id ? allStops(cars).find((x) => x.stop.id === id) ?? null : null);

// 이름이 같은 정류장이 하나뿐일 때만 알아서 배정한다
export const matchStop = (cars, place) => {
  const found = allStops(cars).filter((x) => samePlace(x.stop.place, place));
  return found.length === 1 ? found[0].stop.id : null;
};

// '운행자 필요'인 차량에 자원한 사람을 채운다
export const withDrivers = (cars, drivers) => cars.map((car) => {
  const d = car.need && drivers.find((x) => x.car === car.id);
  return d ? { ...car, driver: d.name, phone: d.phone, driver_id: d.user_id } : car;
});

export const seatText = ({ car, stop }) => `${korTime(stop.time)} ${stop.place} · ${car.name}`;

// '10:30'에서 분을 더한다. 하루를 벗어나면 null
export const addMin = (hm, n) => {
  const [h, m] = hm.split(':').map(Number);
  const t = h * 60 + m + n;
  return t >= 0 && t < 1440 ? `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` : null;
};
export const minGap = (from, to) => { const [a, b] = [from, to].map((x) => x.split(':').map(Number)); return (b[0] - a[0]) * 60 + b[1] - a[1]; };

// 지난 시간표의 정류장을 이번 시작 시간에 맞춰 옮긴다. 어느 쪽이든 시작 시간이 없으면 그대로 둔다
export const moveStops = (stops, from, to) => {
  const n = from && to ? minGap(from, to) : 0;
  const moved = stops.map((s) => ({ ...s, time: addMin(s.time, n) }));
  return moved.every((s) => s.time) ? moved : stops;
};

// gap이 있는 정류장은 바로 앞 정류장보다 gap분 뒤로 저절로 정해진다. 앞의 시간이 바뀌면 이어서 따라간다
export const flowTimes = (stops) => stops.reduce((done, s) => {
  const before = done.at(-1)?.time;
  const gap = s.gap ?? (s.time ? null : 0);
  return [...done, gap !== null && before ? { ...s, gap, time: addMin(before, gap) ?? before } : s];
}, []);

// 저장된 코스에서 고를 만한 정류장. 앞 정류장 다음에 서던 곳(follows)을 먼저, 걸리던 시간(gap)과 함께 준다
export const stopIdeas = (courses, cars, before) => {
  const used = allStops(cars).map((x) => x.stop.place);
  const ideas = courses.flatMap(({ car }) => car.stops.map((s, i) => {
    const last = car.stops[i - 1];
    const follows = before ? !!last && samePlace(last.place, before) : i === 0;
    return { place: s.place, follows, gap: before && follows ? minGap(last.time, s.time) : null };
  })).filter((x) => !used.some((place) => samePlace(place, x.place)));
  return [...ideas.filter((x) => x.follows), ...ideas.filter((x) => !x.follows)]
    .filter((x, i, all) => all.findIndex((y) => samePlace(y.place, x.place)) === i);
};

// 시간 순서에 맞는 자리에 정류장을 끼운다. 뒤 정류장이 새 정류장을 따라 움직이지 않게 시간을 굳힌다
export const putStop = (stops, stop) => {
  const at = stops.findIndex((s) => s.time > stop.time);
  if (at < 0) return [...stops, stop];
  return [...stops.slice(0, at), stop, { ...stops[at], gap: undefined }, ...stops.slice(at + 1)];
};

// 메신저에 붙여 넣을 시간표. 차량마다 운행자와 전화번호, 그 아래에 시간, 장소, 타는 사람을 한 줄씩 적는다
export function planText({ title, day, cars, riders }) {
  const time = (hm) => korTime(hm).split(' ')[1];
  const blocks = cars.map((c) => {
    const head = c.driver ? [c.driver, c.phone] : [c.name, c.need && '운행자 필요'];
    const lines = c.stops.map((s) => [time(s.time), s.place, ...riders.filter((x) => x.stop === s.id).map((x) => (x.people > 1 ? `${x.name}(${x.people}명)` : x.name))].join(' '));
    return [head.filter(Boolean).join(' '), ...lines].join('\n');
  });
  return `🚍 ${+day.slice(5, 7)}/${+day.slice(8)} ${title.replace(/\s*운행$/, '')} 운행 🚍\n${blocks.join('\n\n')}`;
}
