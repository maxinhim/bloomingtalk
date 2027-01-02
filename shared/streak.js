// 연속 기록. 서버와 화면이 함께 쓴다.
// 묵상과 감사일기를 따로 센다. 평일(월~금)에 쓴 날을 하루로 세고, 주말은 쉬어도 이어지고,
// 평일을 하루만 놓친 주에는 그 주 토요일이나 주일에 쓴 글이 놓친 하루를 채운다.

export const STREAK_KINDS = { morning: '묵상', thanks: '감사일기' };
// 이어지는 날마다 5개씩 늘어난다. 기본 50개와 더하면 2일째 55개, 3일째 60개, 4일째 65개가 되고,
// 9일째부터는 90개(보너스 40개)에서 더 늘지 않는다. 묵상과 감사일기에 각각 적용한다
export const BONUS = 5;
export const BONUS_MAX = 40;
export const bonusAt = (count) => Math.min(BONUS_MAX, BONUS * Math.max(0, count - 1));

// 오늘 쓰면 며칠 연속이 되는지. 주말에는 놓친 하루를 채울 때만 늘어난다. 오늘 쓴 글을 지웠으면 다시 써도 날수는 그대로다. s는 readStreak의 결과다
export const nextCount = (s) => (s.weekend ? s.rescue : s.wroteToday ? s.count : s.count + 1);
// 오늘 쓰면 받을 연속 보너스. 주말에 쓴 글은 놓친 하루를 채워도 보너스가 없다
export const nextBonus = (s) => (s.weekend ? 0 : bonusAt(nextCount(s)));

const toNumber = (date) => Date.parse(date) / 86400000;
const mondayOf = (n) => n - ((n + 3) % 7);

// dates는 글을 쓴 날들, today는 오늘. 모두 '2026-12-20' 글자다.
// count는 지금 이어지는 날수,
// week는 이번 주 월~금의 모습(done, filled, missed, today, next), rescue는 놓친 하루를 주말에 채우면 이어질 날수(채울 것이 없으면 0)
export function readStreak(dates, today) {
  const now = toNumber(today);
  const wrote = new Set(dates.map(toNumber));
  const monday = mondayOf(now);
  let count = 0;
  let week;
  let rescue = 0;
  for (let first = mondayOf(Math.min(now, ...wrote)); first <= monday; first += 7) {
    const walk = (days) => days.reduce((n, state) => (state === 'missed' ? 0 : ['done', 'filled'].includes(state) ? n + 1 : n), count);
    week = [0, 1, 2, 3, 4].map((i) => {
      if (wrote.has(first + i)) return 'done';
      return first + i < now ? 'missed' : first + i === now ? 'today' : 'next';
    });
    if (week.filter((x) => x === 'missed').length === 1) {
      const filled = week.map((x) => (x === 'missed' ? 'filled' : x));
      if (wrote.has(first + 5) || wrote.has(first + 6)) week = filled;
      else if (first === monday) rescue = walk(filled);
    }
    count = walk(week);
  }
  return { count, week, rescue, wroteToday: wrote.has(now), weekend: now > monday + 4 };
}
