// 낚시의 규칙. 화면과 따로 두어 숫자만 고치면 된다. 구간마다 나오는 크기는 shared/fish.js에 있다
export const WAIT = [8, 18]; // 입질이 오기까지 걸리는 시간(초)
export const TIME = 10; // 입질이 온 뒤 이 시간(초)이 되는 순간의 게이지로 정한다
export const YELLOW = [.74, .86]; // 노랑 구간
export const RED = [.785, .815]; // 노랑 한가운데의 빨강 구간
const START = .3; // 입질이 왔을 때의 게이지. 0~1
const PULL = [.03, .07]; // 한 번 누르면 오르는 만큼. 누를 때마다 조금씩 다르다
const DROP = .16; // 1초에 떨어지는 만큼. 1초에 네 번쯤 누르면 제자리에 머문다
const FIGHT = .36, REST = [.5, 1.3], BURST = .3; // 물고기가 몸부림치면 BURST초 동안 이만큼 빠르게 떨어진다. REST초마다 그런다

const rnd = ([a, b]) => a + Math.random() * (b - a);
const inside = (g, [a, b]) => g >= a && g <= b;
export const zoneOf = (g) => inside(g, RED) ? 2 : inside(g, YELLOW) ? 1 : 0;
export const newReel = () => ({ g: START, t: 0, next: 1.5 });
export const tug = (r) => r.g = Math.min(1, r.g + rnd(PULL));
export const fights = (r) => r.t >= r.next;
// 10초가 되면 true
export function slip(r, dt) {
  const d = Math.min(dt, TIME - r.t);
  r.t += d;
  if (r.t > r.next + BURST) r.next = r.t + rnd(REST);
  r.g = Math.max(0, r.g - (fights(r) ? FIGHT : DROP) * d);
  return r.t >= TIME;
}
