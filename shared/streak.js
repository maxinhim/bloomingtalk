// 연속 기록과 메달. 서버와 화면이 함께 쓴다. 보너스와 메달 단계는 여기서만 바꾸면 된다.
// 평일(월~금)에 묵상이나 감사일기 하나를 쓰면 하루로 센다. 주말은 쉬어도 이어지고,
// 평일을 하루만 놓친 주에는 그 주 토요일이나 주일에 쓴 글이 놓친 하루를 채운다.

export const STREAK_KINDS = ['morning', 'thanks'];
export const BONUS = { every: 5, amount: 20 };
// 그림은 src/assets/items에 있다
export const MEDALS = [
  { id: 'sprout', name: '새싹', days: 5, amount: 20 },
  { id: 'tulip', name: '꽃봉오리', days: 20, amount: 40 },
  { id: 'cherry', name: '꽃', days: 60, amount: 80 },
  { id: 'grape', name: '열매', days: 120, amount: 150 },
  { id: 'crown', name: '면류관', days: 240, amount: 300 },
];
export const medalsOf = (best) => MEDALS.filter((m) => m.days <= best);
export const topMedal = (best) => medalsOf(best).at(-1);
export const nextMedal = (best) => MEDALS.find((m) => m.days > best);

// 글을 올린 뒤 메달 안내를 띄울지. 5일째까지는 날마다, 그 뒤로는 10일, 20일, 30일…의 하루 전과 보너스를 받은 날에 띄운다.
// 날수가 늘지 않는 주말 글에도 첫 5일을 채우기 전이면 띄운다. streak은 서버의 payStreak이 돌려준 것
export const isBefore10 = (count) => count % 10 === 9;
export const shouldCheer = (s) => s.bonus > 0 || (s.grew ? s.count <= 5 || isBefore10(s.count) : s.weekend && s.count < 5);

const toNumber = (date) => Date.parse(date) / 86400000;
const toDate = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const mondayOf = (n) => n - ((n + 3) % 7);

// dates는 글을 쓴 날들, today는 오늘. 모두 '2026-12-20' 글자다.
// count는 지금 이어지는 날수, start는 그 첫날, best는 가장 길었던 날수,
// week는 이번 주 월~금의 모습(done, filled, missed, today, next), rescue는 놓친 하루를 주말에 채우면 이어질 날수(채울 것이 없으면 0)
export function readStreak(dates, today) {
  const now = toNumber(today);
  const wrote = new Set(dates.map(toNumber));
  const monday = mondayOf(now);
  let run = { count: 0, start: null, best: 0 };
  let week;
  let rescue = 0;
  for (let first = mondayOf(Math.min(now, ...wrote)); first <= monday; first += 7) {
    const walk = (days) => days.reduce((r, state, i) => {
      if (state === 'missed') return { ...r, count: 0, start: null };
      if (state !== 'done' && state !== 'filled') return r;
      return { count: r.count + 1, start: r.start ?? first + i, best: Math.max(r.best, r.count + 1) };
    }, run);
    week = [0, 1, 2, 3, 4].map((i) => {
      if (wrote.has(first + i)) return 'done';
      return first + i < now ? 'missed' : first + i === now ? 'today' : 'next';
    });
    if (week.filter((x) => x === 'missed').length === 1) {
      const filled = week.map((x) => (x === 'missed' ? 'filled' : x));
      if (wrote.has(first + 5) || wrote.has(first + 6)) week = filled;
      else if (first === monday) rescue = walk(filled).count;
    }
    run = walk(week);
  }
  return { count: run.count, start: run.start && toDate(run.start), best: run.best, week, rescue, wroteToday: wrote.has(now), weekend: now > monday + 4 };
}
