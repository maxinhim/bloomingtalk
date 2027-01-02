// 낚시의 규칙. 화면과 따로 두어 숫자만 고치면 된다
export const WAIT = [8, 18]; // 입질이 오기까지 걸리는 시간(초)
const START = .25; // 입질이 왔을 때 줄이 감긴 만큼. 1이면 잡고 0이면 놓친다
const PULL = .014; // 한 번 누르면 감기는 만큼
const SLIP = [.035, .045, .055]; // 초록, 노랑, 빨강 구간에서 1초에 풀리는 만큼. 끝으로 갈수록 세게 버틴다
export const ZONE = [.45, .75]; // 노랑과 빨강이 시작되는 곳
const LIMIT = 30; // 이 시간(초) 안에 감지 못하면 놓친다. 1초에 대여섯 번은 눌러야 잡힌다
const SLOW = 5, FAST = 11; // 1초에 누른 수가 SLOW면 가장 작고 FAST면 가장 큰 것이 잡힌다

export const zoneOf = (g) => g < ZONE[0] ? 0 : g < ZONE[1] ? 1 : 2;
export const newReel = () => ({ g: START, t: 0, n: 0, first: 0, last: 0 });
export function tug(r) {
  if (!r.n++) r.first = r.t;
  r.last = r.t;
  r.g = Math.min(1, r.g + PULL);
}
// 잡으면 1, 놓치면 -1, 아직이면 0
export function slip(r, dt) {
  if (r.g >= 1) return 1;
  r.t += dt;
  r.g -= SLIP[zoneOf(r.g)] * dt;
  return r.g <= 0 || r.t >= LIMIT ? -1 : 0;
}
// 얼마나 빠르게 눌렀는지 0~1
export const speedOf = (r) => Math.min(1, Math.max(0, ((r.n - 1) / Math.max(.5, r.last - r.first) - SLOW) / (FAST - SLOW)));
// 0~1의 크기를 cm와 염료의 수로 바꾼다
export const cmOf = ([min, max], q) => Math.round((min + (max - min) * q) * 10) / 10;
export const dyesOf = (q) => q < .35 ? 1 : q < .7 ? 2 : 3;
