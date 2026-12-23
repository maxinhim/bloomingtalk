// 날짜는 '2026-12-20' 글자로 다룬다. 휴대폰 시간대에 따라 하루가 밀리지 않게 계산은 UTC로 한다

const parse = (date) => new Date(`${date}T00:00:00Z`);
const format = (d) => d.toISOString().slice(0, 10);

export function today() {
  const d = new Date();
  return format(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
}

export function addDays(date, days) {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return format(d);
}

export const weekday = (date) => parse(date).getUTCDay();
export const sundayOf = (date) => addDays(date, -weekday(date));

// 달은 '2026-12'
export const monthOf = (date) => date.slice(0, 7);
export function addMonths(month, n) {
  const d = parse(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return format(d).slice(0, 7);
}

// 그 달이 걸친 주들을 일요일부터 이레씩
export function weeksOf(month) {
  const weeks = [];
  for (let day = sundayOf(`${month}-01`); day < `${addMonths(month, 1)}-01`; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
  }
  return weeks;
}

const DAYS = ['주일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
// '12월 20일 주일설교', 평일이면 '12월 25일 금요일 설교'
export const sermonDay = (date) => `${dayLabel(date)}${weekday(date) ? ' ' : ''}설교`;
// 연도를 따로 보여주지 않는 곳에서는 올해가 아닐 때만 연도를 붙인다
export const sermonName = (date) => `${date.slice(0, 4) === today().slice(0, 4) ? '' : `${date.slice(0, 4)}년 `}${sermonDay(date)}`;
export const monthDay = (date) => `${+date.slice(5, 7)}월 ${+date.slice(8)}일`;
export const dayLabel = (date) => `${monthDay(date)} ${DAYS[weekday(date)]}`;
