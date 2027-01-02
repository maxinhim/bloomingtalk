// 말씀의숲의 소리. 한 파일에 담아 자리로 찾아 쓴다. 모두 CC0이다. 악기 녹음은 VCSL과 VSCO 2 CE, 동전과 발걸음과 물은 Kenney, 나뭇잎과 종이는 OpenGameArt, 빗소리는 NiceToDev(합성)
import { fx, holiday, laidback, night, snow, wish } from './files.js';

const KEY = 'forest', rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const M = {
  mar: [[0.6, 0.899, 55], [1.619, 0.899, 65], [2.637, 0.799, 72], [3.556, 0.599, 79], [4.275, 0.498, 89]],
  glo: [[4.893, 1.494, 84], [6.507, 1.299, 91], [7.926, 1.194, 96]],
  piz: [[9.24, 0.42, 62], [9.78, 0.419, 69], [10.319, 0.42, 76]],
  cla: [[10.859, 0.5, 65]],
  flu: [[11.479, 0.5, 72]],
  bel: [[12.099, 3.6, 64]],
  pop: [[15.819, 0.157]],
  coin: [[16.096, 0.62]],
  step: [[16.836, 0.2], [17.156, 0.2], [17.476, 0.2], [17.796, 0.2]],
  water: [[18.116, 0.85]],
  drip: [[19.086, 0.135]],
  leaf: [[19.341, 0.8], [20.261, 0.78]],
  paper: [[21.161, 0.55], [21.831, 0.498]],
  rain: [[22.449, 4.6]],
}; // 이름: [[시작, 길이, 음]]
// 배경 음악. PeriTune(peritune.com)이 만든 곡이고 CC BY 4.0이다. root: 단추 소리를 그 곡의 조에 맞추려고 옮길 반음
const SONGS = [
  { f: holiday, name: 'Holiday3', root: 0 }, // 우쿨렐레, 기타, 휘파람, 리코더
  { f: wish, name: 'Wish5', root: -5 }, // 하프 왈츠
  { f: laidback, name: 'Laid Back', root: 2 }, // 리코더, 마림바, 아코디언
  { f: night, name: 'Nocturnal Bloom', root: 1 }, // 밤의 숲
  { f: snow, name: 'Powder Snow', root: 5 }, // 눈 내린 마을
];
// 하늘에 맞는 곡
const POOL = { night: [3, 4], snow: [4, 3] }, DAY = [0, 1, 2];
const REST = 7; // 한 곡이 끝나면 잠깐 쉰다
const get = (k) => {
    try {
      return localStorage.getItem(KEY + k);
    } catch {
      return null;
    }
  },
  put = (k, v) => {
    try {
      localStorage.setItem(KEY + k, v);
    } catch {}
  };
const on = { music: get('-music') !== '0', fx: get('-fx') !== '0' };
let ac, fxG, muG, bank, skew = 0, n = 0, row = -1, root = 0, sky = 'spring';
// 단추 소리는 미리 받아 두고, 첫 손길에 켠다
const early = fetch(fx).then((r) => r.ok ? r.arrayBuffer() : Promise.reject()).catch(() => null);
function wake() {
  if (!ac) {
    const C = self.AudioContext || self.webkitAudioContext;
    if (!C) return;
    try {
      navigator.audioSession.type = 'ambient';
    } catch {}
    ac = new C(); // 아이폰: 무음 스위치를 따르고, 듣던 음악을 끊지 않는다
    fxG = ac.createGain();
    muG = ac.createGain();
    fxG.connect(ac.destination);
    muG.connect(ac.destination);
    fxG.gain.value = 1.9;
    muG.gain.value = .5;
    early.then((b) => b && ac.decodeAudioData(b)).then((b) => {
      if (!b) return;
      const d = b.getChannelData(0), e = Math.floor(b.sampleRate * .3);
      let m = 0;
      for (let i = 1; i < e; i++) if (Math.abs(d[i]) > Math.abs(d[m])) m = i;
      skew = m / b.sampleRate - .051;
      bank = b;
    }).catch(() => {});
    song.start();
  }
  if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
}
for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, wake, { passive: true, capture: true });
document.addEventListener('visibilitychange', () => {
  if (ac) document.hidden ? ac.suspend() : ac.resume().catch(() => {});
});
const play = (s, { v = .2, rate = 1, at = 0, len = s?.[1], fade = .05 } = {}) => {
  if (!on.fx || !bank || !s || ac.state !== 'running') return;
  const t = ac.currentTime + at, d = len / rate, q = ac.createBufferSource(), g = ac.createGain();
  q.buffer = bank;
  q.playbackRate.value = rate;
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, t + Math.max(0, d - fade));
  g.gain.linearRampToValueAtTime(0, t + d);
  q.connect(g).connect(fxG);
  q.start(t, skew + s[0], len + .02);
};
const note = (k, m, o = {}) => {
  m += root;
  const s = M[k].reduce((p, q) => Math.abs(q[2] - m) < Math.abs(p[2] - m) ? q : p);
  play(s, { ...o, rate: 2 ** ((m - s[2]) / 12) });
};
const UP = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93], mar = (m, v, at = 0, len = .34) => note('mar', m, { v, at, len, fade: len * .8 });
const one = (f) => (...a) => {
  n++;
  f(...a);
};
export const snd = {
  tap: one(() => mar(row < 0 ? 79 : UP[row % 10], .17)), // 나란히 놓인 단추는 오른쪽으로 갈수록 음이 높아진다
  open: one(() => {
    mar(72, .15);
    mar(79, .17, .075);
  }),
  close: one(() => {
    mar(79, .13);
    mar(72, .13, .075);
  }),
  pop: one(() => {
    play(M.pop[0], { v: .13, rate: rnd(.94, 1.06) });
    note('piz', 72, { v: .16, at: .02 });
  }),
  dye: one(() => {
    play(M.drip[0], { v: .16, rate: rnd(.9, 1.05) });
    note('glo', 84, { v: .07, at: .07 });
    note('glo', 91, { v: .05, at: .15 });
  }),
  coin: one(() => {
    play(M.coin[0], { v: .04 });
    note('glo', 91, { v: .09, at: .04 });
    note('glo', 96, { v: .09, at: .13 });
  }),
  yay: one(() => {
    [72, 76, 79, 84].forEach((m, i) => mar(m, .19, i * .105, .6));
    note('piz', 60, { v: .14 });
    note('glo', 96, { v: .07, at: .42 });
  }),
  bonk: one(() => {
    mar(55, .26, 0, .2);
    mar(55, .2, .13, .2);
  }),
  step: one(() => play(pick(M.step), { v: .042, rate: rnd(.92, 1.1) })),
  water: one(() => {
    play(M.water[0], { v: .13, rate: rnd(.95, 1.08) });
    play(M.drip[0], { v: .13, at: .5, rate: rnd(.95, 1.15) });
  }),
  drip: one(() => play(M.drip[0], { v: .13, rate: rnd(.95, 1.15) })),
  bite: one(() => {
    play(M.water[0], { v: .16, rate: 1.15 });
    [76, 84, 88].forEach((m, i) => mar(m, .2, i * .08));
  }),
  // 마지막 3초를 센다
  count: one((n) => mar(n > 1 ? 72 : 79, .26)),
  // 빨간 구간에서 낚았을 때
  rush: one(() => [67, 72, 76, 79, 84].forEach((m, i) => mar(m, .2, i * .06))),
  // 줄이 감길수록 음이 높아진다
  reel: one((g) => mar(64 + Math.round(g * 24), .1, 0, .12)),
  leaf: one(() => play(pick(M.leaf), { v: .085, rate: rnd(.92, 1.04) })),
  paper: one(() => play(pick(M.paper), { v: .11, rate: rnd(.96, 1.06) })),
  // 춤과 합주에 쓰는 음 하나. 배경 음악의 조를 따르지 않는다
  tune: (k, m, v = .15) => note(k, m - root, { v, len: k === 'mar' ? .5 : k === 'glo' ? 1.1 : .42, fade: .2 }),
  beat: () => note('piz', 72 - root, { v: .1, len: .12 }),
  rain: one(() => play(M.rain[0], { v: .085 })),
  bell: one(() => note('bel', 64, { v: .17 })),
  // 말소리 대신 관악기 몇 음. p가 클수록 목소리가 높다
  chat: one((p = 1) => {
    let i = Math.max(1, UP.findIndex((m) => m >= 71 + Math.round(24 * Math.log2(p))));
    const k = p < .9 ? 'cla' : 'flu', low = p < .9 ? -12 : 0;
    for (let j = 0; j < 5; j++) {
      note(k, UP[i] + low, { v: .1, at: j * .115, len: .17, fade: .07 });
      i = Math.min(6, Math.max(0, i + pick([-1, 1, 1, -2, 2])));
    }
  }),
};
const pool = () => POOL[sky] || DAY,
  after = (i) => {
    const l = pool();
    return l[(l.indexOf(i) + 1) % l.length];
  },
  last = () => +(get('-song') ?? -1);
const song = {
  id: 0,
  i: after(last()),
  src: null,
  g: null,
  tm: 0, // 지난번에 듣던 곡의 다음 곡부터
  async start(i = song.i, out = .4) {
    if (!on.music || !ac) return;
    const id = ++song.id, s = SONGS[song.i = i];
    clearTimeout(song.tm);
    song.stop(out);
    for (const o of SONGS) if (o !== s) delete o.buf;
    try {
      const b = s.buf || await fetch(s.f).then((r) => r.ok ? r.arrayBuffer() : Promise.reject()).then((b) => ac.decodeAudioData(b));
      if (id !== song.id || !on.music) return;
      s.buf = b;
    } catch {
      if (id === song.id) song.tm = setTimeout(() => song.start(after(song.i)), REST * 4000);
      return;
    }
    root = s.root;
    put('-song', i);
    const q = song.src = ac.createBufferSource(), g = song.g = ac.createGain(), t = ac.currentTime + .05;
    q.buffer = s.buf;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 1.8);
    q.connect(g).connect(muG);
    q.start(t);
    q.onended = () => {
      if (song.src === q) {
        song.src = null;
        song.tm = setTimeout(() => song.start(after(song.i)), REST * 1000);
      }
    };
  },
  stop(d = .6) {
    const q = song.src, g = song.g;
    song.src = null;
    if (!q) return;
    const t = ac.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + d);
    try {
      q.stop(t + d + .05);
    } catch {}
  },
};
export const sound = {
  on,
  count: () => n,
  row: (i) => row = i,
  // 춤추는 동안 배경 음악을 줄인다
  duck(low) {
    const v = low ? .06 : .5;
    if (ac && muG.v !== v) muG.gain.setTargetAtTime(muG.v = v, ac.currentTime, .3);
  },
  // 하늘이 바뀌면 그 하늘에 맞는 곡으로 천천히 넘어간다
  sky(k) {
    if (k === sky) return;
    sky = k;
    if (!ac) return song.i = after(last());
    clearTimeout(song.sk);
    song.sk = setTimeout(() => {
      if (!pool().includes(song.i)) on.music ? song.start(after(-1), 1.6) : song.i = after(-1);
    }, 900);
  },
  // 숲을 떠날 때 소리를 끄고 자리를 비운다
  close() {
    song.id++;
    clearTimeout(song.tm);
    ac?.close().catch(() => {});
  },
  toggle(k) {
    on[k] = !on[k];
    put('-' + k, on[k] ? '1' : '0');
    if (k === 'music') {
      if (on.music) { song.start(); }
      else {
        song.id++;
        clearTimeout(song.tm);
        song.stop();
      }
    }
  },
};
