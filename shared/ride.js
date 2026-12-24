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
