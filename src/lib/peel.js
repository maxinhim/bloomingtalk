// 스티커 한쪽 끝이 살짝 떼져 말려 올라온 그림을 만든다. 그림마다 모양이 달라 화면에서 직접 계산한다.
const DEEP = 0.23; // 끝에서 접히는 자리까지의 길이(그림 크기에 대한 비율)
const PART = 0.095; // 말려 올라오는 넓이의 한도(스티커 넓이에 대한 비율)
const ROLL = 0.042; // 말린 정도(그림 크기에 대한 반지름)
const WAYS = 24; // 말릴 수 있는 방향의 수
const SOLID = 128;

const hash = (text) => {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
};

// 한 방향으로 말 때 접히는 자리와, 그 자리가 말기 좋은 모양인지
function foldAt(alpha, n, angle) {
  const cos = Math.cos(angle), sin = Math.sin(angle), mid = (n - 1) / 2;
  const reach = n; // 가운데에서 잰 거리를 0부터 세도록 더한다
  const rows = new Uint32Array(n * 2);
  let total = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (alpha[y * n + x] < SOLID) continue;
    rows[Math.round((x - mid) * cos + (y - mid) * sin) + reach]++;
    total++;
  }
  let tip = rows.length - 1;
  while (tip > 0 && !rows[tip]) tip--;
  let at = tip, cut = 0;
  while (at > tip - n * DEEP && cut < total * PART) cut += rows[at--];
  // 접히는 선이 그림을 한 번만 지나야 끝 한 곳만 떼진 것처럼 보인다
  const fold = at - reach;
  let runs = 0, was = false;
  for (let v = -n; v < n; v++) {
    const x = Math.round(mid + fold * cos - v * sin), y = Math.round(mid + fold * sin + v * cos);
    const on = x >= 0 && y >= 0 && x < n && y < n && alpha[y * n + x] >= SOLID;
    if (on && !was) runs++;
    was = on;
  }
  // 얕은 변이나 가느다란 끝은 말려도 잘 보이지 않는다
  const shallow = 1 - (tip - at) / (n * DEEP), thin = 1 - cut / (total * PART);
  return { cos, sin, fold, cost: Math.abs(runs - 1) + shallow * 2 + thin };
}

function blur(src, n, r) {
  let a = src;
  for (let pass = 0; pass < 4; pass++) {
    const out = new Float32Array(n * n);
    const [step, line] = pass % 2 ? [n, 1] : [1, n];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = -r; j < n; j++) {
        if (j + r < n) sum += a[i * line + (j + r) * step];
        if (j - r - 1 >= 0) sum -= a[i * line + (j - r - 1) * step];
        if (j >= 0) out[i * line + j * step] = sum / (2 * r + 1);
      }
    }
    a = out;
  }
  return a;
}

function curl(px, n, { cos, sin, fold }) {
  const mid = (n - 1) / 2, r = n * ROLL, half = Math.PI * r;
  const line = fold + r * 0.3;
  const out = new Uint8ClampedArray(n * n * 4);
  const flap = new Float32Array(n * n), shade = new Float32Array(n * n), front = new Float32Array(n * n * 4);
  const got = [0, 0, 0, 0];
  // 펼친 스티커에서 접힌 선부터 s, 선을 따라 v만큼 떨어진 곳의 색(투명도를 곱한 값)
  const pick = (s, v) => {
    const fx = mid + (line + s) * cos - v * sin, fy = mid + (line + s) * sin + v * cos;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    got.fill(0);
    for (let k = 0; k < 4; k++) {
      const x = x0 + (k & 1), y = y0 + (k >> 1);
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const i = (y * n + x) * 4;
      const w = (k & 1 ? fx - x0 : 1 - fx + x0) * (k >> 1 ? fy - y0 : 1 - fy + y0) * px[i + 3] / 255;
      for (let c = 0; c < 3; c++) got[c] += px[i + c] * w;
      got[3] += w;
    }
    return got;
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const u = (x - mid) * cos + (y - mid) * sin - line, v = (y - mid) * cos - (x - mid) * sin;
    if (u < r) {
      const turn = u > 0 ? Math.asin(u / r) : 0;
      if (u <= 0) for (let c = 0; c < 4; c++) front[i * 4 + c] = px[i * 4 + c] * (c < 3 ? px[i * 4 + 3] / 255 : 1 / 255);
      else front.set(pick(turn * r, v), i * 4);
      flap[i] = pick(u > 0 ? half - turn * r : half - u, v)[3];
      // 뒷면의 밝기: 말린 등은 어둡고, 위로 올라온 곳이 가장 밝고, 끝으로 갈수록 다시 조금 어둡다
      const t = u / r;
      shade[i] = t > 0 ? 250 - 105 * t * t : 250 - 45 * Math.min(1, -t / 2.6);
    }
  }
  // 말린 부분이 스티커와 바닥에 드리우는 그림자. 빛은 위에서 온다
  const drop = Math.round(n * 0.022);
  const cast = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    cast[i] = Math.max(flap[i], y >= drop ? flap[i - drop * n] : 0);
  }
  const dark = blur(cast, n, Math.round(n * 0.022));
  for (let i = 0; i < n * n; i++) {
    const a = front[i * 4 + 3], f = flap[i], under = dark[i] * 0.62;
    const alpha = f + (1 - f) * (a + (1 - a) * under);
    if (!alpha) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = (f * (shade[i] + (c === 2 ? 3 : 0)) + (1 - f) * front[i * 4 + c] * (1 - under)) / alpha;
    out[i * 4 + 3] = alpha * 255;
  }
  return out;
}

const done = new Map(); // 만든 그림의 주소. 같은 그림의 같은 방향은 한 번만 만든다
const shapes = new Map(); // 그림마다 읽어 둔 점과 말기 좋은 방향들

async function read(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const n = img.naturalWidth;
  const canvas = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, n, n);
  const px = ctx.getImageData(0, 0, n, n).data;
  const alpha = px.filter((_, i) => i % 4 === 3);
  const folds = Array.from({ length: WAYS }, (_, i) => foldAt(alpha, n, ((i + 0.5) / WAYS) * Math.PI * 2))
    .filter((f) => f.sin > -0.75) // 꼭대기에는 십자가, 촛불처럼 가리면 안 되는 것이 많다
    .sort((a, b) => a.cost - b.cost);
  // 비슷한 방향끼리 몰리지 않게 서로 45도 넘게 떨어진 곳을 네 곳까지 고른다. 말려도 티가 안 나는 곳은 뺀다
  const spots = [];
  for (const f of folds) if (spots.length < 4 && (spots.length < 2 || f.cost < folds[0].cost + 0.6) && spots.every((o) => o.cos * f.cos + o.sin * f.sin < 0.7)) spots.push(f);
  return { n, px, folds: spots };
}

const make = async (src, seed) => {
  if (!shapes.has(src)) shapes.set(src, read(src));
  const { n, px, folds } = await shapes.get(src);
  const way = hash(seed) % folds.length;
  const key = `${src}|${way}`;
  if (!done.has(key)) {
    done.set(key, new Promise((ok, no) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: n, height: n });
      canvas.getContext('2d').putImageData(new ImageData(curl(px, n, folds[way]), n, n), 0, 0);
      canvas.toBlob((blob) => (blob ? ok(URL.createObjectURL(blob)) : no(new Error('peel'))));
    }));
  }
  return done.get(key);
};

const ready = new Map();
export const peeled = (src, seed) => ready.get(`${src}|${seed}`);
// seed가 같으면 언제나 같은 자리가 떼진다
export async function peel(src, seed) {
  const url = await make(src, seed);
  ready.set(`${src}|${seed}`, url);
  return url;
}
