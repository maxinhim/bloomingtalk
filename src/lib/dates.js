// 날짜는 '2026-12-20' 글자로 다룬다. 휴대폰 시간대에 따라 하루가 밀리지 않게 계산은 UTC로 한다

const parse = (date) => new Date(`${date}T00:00:00Z`);
const format = (d) => d.toISOString().slice(0, 10);

export function today() {
  const d = new Date();
  return format(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
}

// 글의 날짜는 휴대폰이 어디에 있든 서버와 같이 한국 날짜로 정한다
export const koreaDay = (at) => format(new Date(new Date(at).getTime() + 9 * 3600000));
export const koreaToday = () => koreaDay(Date.now());

export function addDays(date, days) {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return format(d);
}

export const weekday = (date) => parse(date).getUTCDay();
export const sundayOf = (date) => addDays(date, -weekday(date));

const DAYS = ['주일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
// '12월 20일 주일설교', 평일이면 '12월 25일 금요일 설교'
export const sermonDay = (date) => `${dayLabel(date)}${weekday(date) ? ' ' : ''}설교`;
// 연도를 따로 보여주지 않는 곳에서는 올해가 아닐 때만 연도를 붙인다
export const sermonName = (date) => `${date.slice(0, 4) === today().slice(0, 4) ? '' : `${date.slice(0, 4)}년 `}${sermonDay(date)}`;
export const monthDay = (date) => `${+date.slice(5, 7)}월 ${+date.slice(8)}일`;
const dayLabel = (date) => `${monthDay(date)} ${DAYS[weekday(date)]}`;
// 내역을 날짜별로 묶을 때의 이름. 오늘과 어제는 말로 적는다
export function pastDay(date) {
  const now = koreaToday();
  if (date === now) return '오늘';
  if (date === addDays(now, -1)) return '어제';
  return `${date.slice(0, 4) === now.slice(0, 4) ? '' : `${date.slice(0, 4)}년 `}${dayLabel(date)}`;
}
