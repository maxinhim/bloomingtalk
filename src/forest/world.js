// 말씀의숲: 섬, 하늘, 빛, 카메라, 반짝이
import * as T from 'three';
import { build, clamp, cloud, drop, heart, mat, mix, rnd, U, V } from './models.js';

// 하늘(배경). 가진 것은 언제든 갈아 끼운다
export const SKIES = {
  spring: {
    name: '봄날',
    top: '#8fd0f5',
    low: '#e9f8ff',
    hs: '#dff2ff',
    hg: '#bfd79a',
    hi: 1.75,
    sun: '#fff0d2',
    si: 2.5,
    grass: '#8fd268',
    ever: '#4f9c58',
    leaf: '#6cbf57',
    sea: ['#a5eadf', '#55bcdc'],
    sand: '#f8e6bb',
  },
  cherry: {
    name: '벚꽃길',
    top: '#b7d3fb',
    low: '#fff0f5',
    hs: '#fbeaf6',
    hg: '#c9d69c',
    hi: 1.8,
    sun: '#fff0e2',
    si: 2.4,
    grass: '#9ad672',
    ever: '#62a86c',
    leaf: '#ffb3ce',
    sea: ['#b8ece4', '#76c3e2'],
    sand: '#fbe9cd',
    fall: ['#ffc4d8', .05, .8],
  },
  sunset: {
    name: '노을',
    top: '#7f7fc9',
    low: '#ffc59a',
    hs: '#ffd3c0',
    hg: '#b49a7a',
    hi: 1.45,
    sun: '#ffae6b',
    si: 2.9,
    grass: '#a5c563',
    ever: '#5f9058',
    leaf: '#74ad57',
    sea: ['#ffc9ae', '#8585c4'],
    sand: '#ffdcae',
    glow: .6,
  },
  autumn: {
    name: '단풍',
    top: '#93cbea',
    low: '#fff1d8',
    hs: '#fff0dc',
    hg: '#cdb27a',
    hi: 1.7,
    sun: '#ffe3b0',
    si: 2.5,
    grass: '#c7c765',
    ever: '#7f9c4c',
    leaf: '#f08a3c',
    sea: ['#b2e3d6', '#5fb0ce'],
    sand: '#f6deb0',
    fall: ['#f0913f', .07, .9],
  },
  snow: {
    name: '눈 오는 날',
    top: '#a9c3e2',
    low: '#f1f7ff',
    hs: '#eef5ff',
    hg: '#cfdcf0',
    hi: 2,
    sun: '#fff3ea',
    si: 1.75,
    grass: '#eef5fd',
    ever: '#b4d0ca',
    leaf: '#cfe3ea',
    sea: ['#cfe9f2', '#83b4d6'],
    sand: '#e8e6e6',
    fall: ['#ffffff', .045, 1.1],
  },
  night: {
    name: '별밤',
    top: '#141b47',
    low: '#48519a',
    hs: '#a3aef0',
    hg: '#5a648f',
    hi: 1.75,
    sun: '#c3cfff',
    si: 1.35,
    grass: '#74b98c',
    ever: '#46877a',
    leaf: '#5ba384',
    sea: ['#7fa6e0', '#3a4c94'],
    sand: '#cfc7e2',
    glow: 1,
    stars: 1,
  },
};

export const world = { r: 6.4, theme: SKIES.spring, paths: {}, tint: {}, pathHue: () => null };
let slow = 0, lamps, ren, scene, cam, hemi, sun, ground, water, foam, sky, clouds, tex, cx, seaTex, W, H, dist = 25;
export const GR = .75; // 길, 울타리, 소품을 놓는 칸의 크기
const TS = 2048, TW = 15.5, px = (v) => (v / TW + 1) * TS / 2;
// 섬의 가장자리. 각도마다 조금씩 울퉁불퉁하다
export const edge = (a) => world.r * (1 + .05 * Math.sin(3 * a + .8) + .035 * Math.sin(5 * a + 2) + .02 * Math.sin(8 * a));
export const inland = (x, z) => Math.hypot(x, z) / edge(Math.atan2(z, x));

export function init(canvas) {
  ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = T.PCFShadowMap;
  scene = new T.Scene();
  cam = new T.PerspectiveCamera(36, 1, 1, 160);
  hemi = new T.HemisphereLight();
  sun = new T.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.radius = 4;
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .035;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -11, near: 1, far: 60 });
  scene.add(hemi, sun, sun.target);
  lamps = Array.from({ length: 3 }, () => {
    const l = new T.PointLight('#ffbf66', 0, 5.5, 1.4);
    scene.add(l);
    return l;
  });
  const c = document.createElement('canvas');
  c.width = c.height = TS;
  cx = c.getContext('2d');
  tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const s = document.createElement('canvas');
  s.width = s.height = 256;
  const g = s.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#e9f6fb';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    const x = rnd(256), y = rnd(256), w = rnd(14, 34);
    g.lineWidth = rnd(3, 6);
    g.globalAlpha = rnd(.5, 1);
    for (const dx of [-256, 0, 256]) {
      for (const dy of [-256, 0, 256]) {
        g.beginPath();
        g.moveTo(x + dx - w, y + dy);
        g.quadraticCurveTo(x + dx, y + dy - 9, x + dx + w, y + dy);
        g.stroke();
      }
    }
  }
  seaTex = new T.CanvasTexture(s);
  seaTex.colorSpace = T.SRGBColorSpace;
  seaTex.wrapS = seaTex.wrapT = T.RepeatWrapping;
  seaTex.repeat.set(16, 16);
  clouds = new T.Group();
  [[-9, -15, -46, 1.2], [7, -13, -52, 1.4], [19, -15, -44, 1], [-24, -13, -50, 1.4], [0, -18, -56, .9]].forEach(([x, y, z, q], i) => {
    const m = new T.Mesh(build(cloud(i + 3)), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .92 }));
    m.position.set(x, y, z);
    m.scale.setScalar(q);
    clouds.add(m);
  });
  scene.add(clouds);
  initBits();
  return scene;
}
// 숲을 떠날 때 그림을 그리던 자리를 바로 비운다. 비우지 않으면 여러 번 드나드는 동안 쌓인다
export function close() {
  for (const r of [ren, tr]) {
    r?.dispose();
    r?.forceContextLoss();
  }
}
export function resize(w, h) {
  W = w;
  H = h;
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, slow ? 1.3 : 2));
  ren.setSize(w, h, false);
  cam.aspect = w / h;
  dist = clamp(8.2 / (2 * Math.tan(18 * Math.PI / 180) * cam.aspect), 17, 28);
  cam.updateProjectionMatrix();
}

// 땅 그림: 모래, 잔디, 길을 한 장에 그린다
const blob = (g, k) => {
  g.beginPath();
  for (let i = 0; i <= 120; i++) {
    const a = i / 120 * Math.PI * 2, r = edge(a) * k;
    g.lineTo(px(Math.cos(a) * r), px(Math.sin(a) * r));
  }
  g.closePath();
};
const shade = (c, l) => {
  const k = new T.Color(c);
  k.offsetHSL(0, 0, l);
  return '#' + k.getHexString();
};
export const PATHS = { dirt: ['흙길', '#e2bd85', '#cfa56c'], stone: ['돌길', '#d9d6dd', '#bdb8c6'], flower: ['꽃길', '#c9e79c', '#a9d27a'] };
export function paint() {
  const t = world.theme, g = cx, u = TS / 2 / TW, R = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
  const sd = world.tint.sand || t.sand;
  g.fillStyle = sd;
  g.fillRect(0, 0, TS, TS);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = i % 2 ? shade(sd, -.05) : shade(sd, .04);
    g.globalAlpha = .6;
    g.beginPath();
    g.arc(R() * TS, R() * TS, 1 + R() * 2.4, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  blob(g, .875);
  g.fillStyle = shade(t.grass, -.11);
  g.fill();
  g.save();
  blob(g, .86);
  g.fillStyle = t.grass;
  g.fill();
  g.clip();
  for (let i = 0; i < 34; i++) {
    g.globalAlpha = .16;
    g.fillStyle = i % 2 ? shade(t.grass, .08) : shade(t.grass, -.06);
    g.beginPath();
    g.ellipse(R() * TS, R() * TS, 60 + R() * 130, 40 + R() * 80, R() * 3, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 2600; i++) {
    const x = R() * TS, y = R() * TS, s = 4 + R() * 6;
    g.globalAlpha = .34;
    g.fillStyle = i % 3 ? shade(t.grass, -.075) : shade(t.grass, .085);
    for (let j = 0; j < 3; j++) {
      g.beginPath();
      g.ellipse(x + (j - 1) * s * .8, y - (j === 1 ? s * .55 : 0), s * .5, s * .62, (j - 1) * .5, 0, 7);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  // 길: 점들을 굵은 선으로 이으면 모퉁이가 저절로 둥글어진다
  const pg = (v) => px(v * GR), ug = u * GR;
  const P = world.paths, keys = Object.keys(P);
  for (const [w, ci] of [[1.16, 2], [1, 1]]) {
    for (const k of keys) {
      const [x, z] = k.split(',').map(Number), h = world.pathHue(k), c = h ? ci > 1 ? shade(h, -.07) : h : PATHS[P[k]][ci];
      g.strokeStyle = g.fillStyle = c;
      g.lineWidth = ug * w * .96;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(pg(x), pg(z), ug * w * .48, 0, 7);
      g.fill();
      for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        if (P[(x + dx) + ',' + (z + dz)] === P[k] && world.pathHue((x + dx) + ',' + (z + dz)) === h) {
          g.beginPath();
          g.moveTo(pg(x), pg(z));
          g.lineTo(pg(x + dx), pg(z + dz));
          g.stroke();
        }
      }
    }
  }
  for (const k of keys) {
    const [x, z] = k.split(',').map(Number), t = P[k], pc = world.pathHue(k);
    let h = Math.abs(x * 73856093 ^ z * 19349663) % 2147483646 + 1;
    const r = () => (h = (h * 16807) % 2147483647) / 2147483647;
    if (t === 'stone') {
      for (let i = 0; i < 5; i++) {
        g.fillStyle = pc ? shade(pc, [.07, -.06, .035][i % 3]) : ['#efedf2', '#c9c4d2', '#e4e0ea'][i % 3];
        g.beginPath();
        g.ellipse(pg(x + (r() - .5) * .86), pg(z + (r() - .5) * .86), ug * (.13 + r() * .07), ug * (.1 + r() * .05), r() * 3, 0, 7);
        g.fill();
      }
    }
    if (t === 'dirt') {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = pc ? shade(pc, i % 2 ? -.08 : .07) : i % 2 ? '#d1a970' : '#efd2a4';
        g.beginPath();
        g.arc(pg(x + (r() - .5) * .9), pg(z + (r() - .5) * .9), ug * (.02 + r() * .035), 0, 7);
        g.fill();
      }
    }
    if (t === 'flower') {
      for (let i = 0; i < 6; i++) {
        const a = pg(x + (r() - .5) * .9), b = pg(z + (r() - .5) * .9), q = ug * .05;
        g.fillStyle = ['#fff', '#ff9fc0', '#ffd23f'][i % 3];
        for (let j = 0; j < 5; j++) {
          g.beginPath();
          g.arc(a + Math.cos(j * 1.257) * q, b + Math.sin(j * 1.257) * q, q * .72, 0, 7);
          g.fill();
        }
        g.fillStyle = '#ffb52e';
        g.beginPath();
        g.arc(a, b, q * .6, 0, 7);
        g.fill();
      }
    }
  }
  g.restore();
  tex.needsUpdate = true;
}
export function island() {
  for (const o of [ground, water, foam]) {
    if (o) {
      scene.remove(o);
      o.geometry.dispose();
    }
  }
  const NR = 44, NA = 96, fmax = 1.32, P = [], UVs = [], K = [], I = [];
  for (let i = 0; i <= NR; i++) {
    for (let j = 0; j <= NA; j++) {
      const f = i / NR * fmax, a = j / NA * Math.PI * 2, r = edge(a) * f, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = f < .85 ? 0 : f < .885 ? -.1 * (f - .85) / .035 : f < 1 ? -.1 - .12 * (f - .885) / .115 : -.22 - (f - 1) * 2.6;
      P.push(x, y, z);
      UVs.push((x / TW + 1) / 2, 1 - (z / TW + 1) / 2);
      const c = f > 1 ? mix(1, .62, clamp((f - 1) * 5)) : 1;
      K.push(c, c, c);
      if (i < NR && j < NA) {
        const q = i * (NA + 1) + j;
        I.push(q, q + 1, q + NA + 1, q + 1, q + NA + 2, q + NA + 1);
      }
    }
  }
  let b = new T.BufferGeometry();
  b.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3));
  b.setAttribute('uv', new T.BufferAttribute(new Float32Array(UVs), 2));
  b.setAttribute('color', new T.BufferAttribute(new Float32Array(K), 3));
  b.setIndex(I);
  b.computeVertexNormals();
  ground = new T.Mesh(b, island.m ??= mat({ map: tex }));
  ground.receiveShadow = true;
  ground.frustumCulled = false;
  // 바다: 물가는 밝고 멀수록 깊다
  const w = new T.PlaneGeometry(130, 110, 90, 76);
  w.rotateX(-Math.PI / 2);
  w.translate(0, -.24, -22);
  const p = w.attributes.position,
    C = new Float32Array(p.count * 3),
    ts = world.tint.sea,
    c0 = new T.Color(ts || world.theme.sea[0]).lerp(new T.Color('#ffffff'), ts ? .45 : 0),
    c1 = new T.Color(ts || world.theme.sea[1]),
    c2 = new T.Color(world.theme.low),
    c = new T.Color();
  for (let i = 0; i < p.count; i++) c.copy(c0).lerp(c1, clamp((inland(p.getX(i), p.getZ(i)) - 1) * 1.35)).lerp(c2, .85 * clamp((-p.getZ(i) - 14) / 34)).toArray(C, i * 3);
  w.setAttribute('color', new T.BufferAttribute(C, 3));
  water = new T.Mesh(w, island.w ??= mat({ map: seaTex, transparent: true, opacity: .9 }));
  water.receiveShadow = true;
  water.frustumCulled = false;
  water.renderOrder = 1;
  const F = [], FI = [], FK = [];
  for (let j = 0; j <= 140; j++) {
    const a = j / 140 * Math.PI * 2, r = edge(a);
    for (const k of [1.0, 1.035]) {
      F.push(Math.cos(a) * r * k, -.225, Math.sin(a) * r * k);
      FK.push(1, 1, 1);
    }
    if (j < 140) {
      const q = j * 2;
      FI.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
    }
  }
  b = new T.BufferGeometry();
  b.setAttribute('position', new T.BufferAttribute(new Float32Array(F), 3));
  b.setAttribute('color', new T.BufferAttribute(new Float32Array(FK), 3));
  b.setIndex(FI);
  b.computeVertexNormals();
  foam = new T.Mesh(b, island.f ??= mat({ transparent: true, opacity: .8, depthWrite: false, side: T.DoubleSide }));
  foam.frustumCulled = false;
  foam.renderOrder = 2;
  scene.add(ground, water, foam);
}
export function tintClouds() {
  const t = world.theme;
  for (const m of clouds.children) {
    m.material.color.set(world.tint.cloud || (t.stars ? '#6f7bc4' : t === SKIES.sunset ? '#ffd9c4' : '#ffffff'));
    m.material.opacity = t.stars && !world.tint.cloud ? .5 : .92;
  }
}
// 화면에서 누른 구름
export function cloudAt(x, y) {
  for (const c of clouds.children) {
    c.getWorldPosition(v);
    const p = v.clone(), f = (d) => (v.set(p.x + d, p.y + .6, p.z).project(cam), [(v.x + 1) * W / 2, (1 - v.y) * H / 2]), a = f(0), b = f(3 * c.scale.x);
    if (Math.abs(x - a[0]) < Math.abs(b[0] - a[0]) * 1.05 && Math.abs(y - a[1]) < Math.abs(b[0] - a[0]) * .55) return c;
  }
}
export function setSky(k) {
  const t = world.theme = SKIES[k], c = document.createElement('canvas');
  c.width = t.stars ? 320 : 4;
  c.height = 512;
  const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 512);
  l.addColorStop(0, t.top);
  l.addColorStop(.42, t.low);
  l.addColorStop(1, t.low);
  g.fillStyle = l;
  g.fillRect(0, 0, c.width, 512);
  if (t.stars) {
    for (let i = 0; i < 70; i++) {
      g.globalAlpha = rnd(.35, 1);
      g.fillStyle = '#fff';
      g.beginPath();
      const r = rnd(.4, 1.3);
      g.ellipse(rnd(320), rnd(125), r, r * .75, 0, 0, 7);
      g.fill();
    }
  }
  sky?.dispose();
  sky = new T.CanvasTexture(c);
  sky.colorSpace = T.SRGBColorSpace;
  scene.background = sky;
  hemi.color.set(t.hs);
  hemi.groundColor.set(t.hg);
  hemi.intensity = t.hi;
  sun.color.set(t.sun);
  sun.intensity = t.si;
  U.rim.value = t.stars ? .32 : .2;
  tintClouds();
  island();
  paint();
  fallSet(t.fall);
}

// ── 카메라와 손가락 ──
export const eye = { x: 0, z: 0, zoom: 1 };
let first = 1;
export function look(tx, tz, dt) {
  const k = first ? 1 : 1 - Math.exp(-dt * 4.5);
  first = 0;
  eye.x += (tx - eye.x) * k;
  eye.z += (tz - eye.z) * k;
  const d = dist * eye.zoom, a = .71;
  cam.position.set(eye.x, Math.sin(a) * d + .6, eye.z + Math.cos(a) * d);
  cam.lookAt(eye.x, .6, eye.z - 1.2);
  U.f.value = eye.z;
  sun.target.position.set(eye.x, 0, eye.z - 1);
  sun.position.set(eye.x + 7, 15, eye.z + 5);
  clouds.position.set(eye.x * .7, 0, eye.z);
  cam.updateMatrixWorld();
}
const v = V();
export function toScreen(x, y, z) {
  const d = z - eye.z;
  v.set(x, y - U.k.value * d * d, z).project(cam);
  return [(v.x + 1) * W / 2, (1 - v.y) * H / 2];
}
// 저녁과 밤에는 나와 가까운 불빛 셋이 땅을 비춘다
export function light(list) {
  const g = world.theme.glow || 0;
  list.sort((a, b) => Math.hypot(a[0] - eye.x, a[2] - eye.z) - Math.hypot(b[0] - eye.x, b[2] - eye.z));
  lamps.forEach((l, i) => {
    const p = g && list[i];
    l.intensity = p ? 9 * g : 0;
    if (p) l.position.set(...p);
  });
}
export const unit = () => {
  const a = toScreen(eye.x, 0, eye.z), b = toScreen(eye.x + 1, 0, eye.z);
  return b[0] - a[0];
};
export function toGround(sx, sy) {
  v.set(sx / W * 2 - 1, 1 - sy / H * 2, .5).unproject(cam).sub(cam.position).normalize();
  const o = cam.position, k = U.k.value, q = o.z - eye.z, A = k * v.z * v.z, B = v.y + 2 * k * v.z * q, C = o.y + k * q * q, D = B * B - 4 * A * C;
  if (D < 0) return null;
  const t = (-B - Math.sqrt(D)) / (2 * A);
  return t > 0 ? [o.x + v.x * t, o.z + v.z * t] : null;
}

// ── 반짝이, 하트, 꽃잎, 비 ──
let dots, hearts, fall, rain, bits = [], fl = [], rn = [], rainT = 0;
const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s3 = V(), p3 = V(), co = new T.Color();
const inst = (g, n, o = {}) => {
  const m = new T.InstancedMesh(g, mat(o), n);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.frustumCulled = false;
  m.count = 0;
  for (let i = 0; i < n; i++) m.setColorAt(i, co.set('#fff'));
  scene.add(m);
  return m;
};
function initBits() {
  dots = inst(build(drop()), 120);
  hearts = inst(build(heart()), 30);
  fall = inst(build(drop()), 90);
  rain = inst(build(drop()), 110, { transparent: true, opacity: .85, emissive: '#a8dcff', emissiveIntensity: .7 });
  rain.castShadow = false;
}
export function burst(x, y, z, o = {}) {
  const { n = 10, c = ['#ffe27a', '#fff'], up = 2.6, sp = 1.4, size = .07, life = .8, g = 6, h = 0 } = o;
  for (let i = 0; i < n; i++) {
    const a = rnd(6.283);
    bits.push({
      x: x + Math.cos(a) * .1,
      y,
      z: z + Math.sin(a) * .1,
      vx: Math.cos(a) * rnd(sp),
      vy: rnd(up * .5, up),
      vz: Math.sin(a) * rnd(sp),
      c: c[i % c.length],
      s: size * rnd(.6, 1.2),
      t: 0,
      l: life * rnd(.8, 1.2),
      g,
      h,
    });
  }
  if (bits.length > 150) bits.splice(0, bits.length - 150);
}
export const love = (x, y, z, n = 5) => burst(x, y, z, { n, c: ['#ff7d9c', '#ffa6bb'], up: 1.5, sp: .7, size: .12, life: 1.3, g: .4, h: 1 });
function fallSet(f) {
  fl = f ? Array.from({ length: 90 }, () => ({ x: rnd(-9, 9), y: rnd(0, 11), z: rnd(-11, 8), s: rnd(.7, 1.3) * f[1], v: rnd(.6, 1.2) * f[2], a: rnd(6) })) : [];
  if (f) { for (let i = 0; i < 90; i++) fall.setColorAt(i, co.set(f[0]).offsetHSL(0, 0, rnd(-.04, .04))); }
  if (fall.instanceColor) fall.instanceColor.needsUpdate = true;
}
export function shower(sec = 2.6) {
  rainT = sec;
  rn = Array.from({ length: 110 }, () => ({ x: rnd(-8, 8), y: rnd(2, 14), z: rnd(-10, 7) }));
}
let vis = 0, avg = .016;
export function step(dt, t) {
  // 버거운 기기에서는 해상도와 그림자를 스스로 낮춘다
  avg += (dt - avg) * .02;
  if (!slow && vis > 150 && avg > .03) {
    slow = 1;
    resize(W, H);
  }
  U.t.value = t;
  seaTex.offset.set(t * .006, t * .011);
  const sc = 1 + .012 * Math.sin(t * 1.3);
  foam.scale.set(sc, 1, sc);
  island.f.opacity = .62 + .25 * Math.sin(t * 1.3 + 1);
  clouds.children.forEach((c, i) => {
    c.position.x += dt * (.16 + .05 * i);
    if (c.position.x > 40) c.position.x = -40;
  });
  let a = 0, b = 0;
  bits = bits.filter((p) => (p.t += dt) < p.l);
  for (const p of bits) {
    p.vy -= p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    const k = p.t / p.l, s = p.s * Math.min(1, k * 9) * (1 - k * k);
    const im = p.h ? hearts : dots, i = p.h ? b++ : a++;
    if (i >= (p.h ? 30 : 120)) continue;
    im.setMatrixAt(i, m4.compose(p3.set(p.x, Math.max(.03, p.y), p.z), q.setFromEuler(e.set(0, 0, p.h ? Math.sin(p.t * 5) * .3 : 0)), s3.setScalar(s)));
    im.setColorAt(i, co.set(p.c));
  }
  dots.count = Math.min(120, a);
  hearts.count = Math.min(30, b);
  for (const im of [dots, hearts]) {
    if (im.count) {
      im.instanceMatrix.needsUpdate = true;
      im.instanceColor.needsUpdate = true;
    }
  }
  fl.forEach((p, i) => {
    p.y -= p.v * dt;
    p.x += Math.sin(t + p.a) * dt * .4;
    if (p.y < 0) {
      p.y = 11;
      p.x = rnd(-9, 9);
    }
    fall.setMatrixAt(i, m4.compose(p3.set(eye.x + p.x, p.y, eye.z + p.z), q.setFromEuler(e.set(t + p.a, p.a, t * .7)), s3.set(p.s, p.s * .45, p.s * .8)));
  });
  fall.count = fl.length;
  if (fl.length) fall.instanceMatrix.needsUpdate = true;
  if ((rainT -= dt) > 0) {
    rn.forEach((p, i) => {
      p.y -= 13 * dt;
      if (p.y < 0) {
        p.y = 13;
        if (rnd() < .35) burst(eye.x + p.x, .05, eye.z + p.z, { n: 2, c: ['#c9ecff'], up: 1.1, sp: .6, size: .035, life: .3 });
      }
      rain.setMatrixAt(i, m4.compose(p3.set(eye.x + p.x, p.y, eye.z + p.z), q.identity(), s3.set(.014, .24, .014)));
      rain.setColorAt(i, co.set('#a9defa'));
    });
    rain.count = 110;
    rain.instanceMatrix.needsUpdate = true;
    rain.instanceColor.needsUpdate = true;
  } else { rain.count = 0; }
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = !(vis++ & (slow ? 3 : 1));
  ren.render(scene, cam);
}

// ── 도감과 가게에 쓰는 작은 그림: 실제 모델을 찍는다 ──
let tr, ts, tc;
const cache = {};
export const seen = (k) => cache[k],
  forget = (p) => {
    for (const k in cache) if (k.startsWith(p)) delete cache[k];
  };
// o: up 올려다보는 정도, pad 여백, px 크기, box 보여 줄 범위, cut 스티커처럼 흰 테두리
export function thumb(key, make, o = {}) {
  if (cache[key]) return cache[key];
  const N = o.px ?? 176, M = o.cut ? N * 2 : N;
  if (!tr) {
    tr = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    tr.setPixelRatio(1);
    ts = new T.Scene();
    tc = new T.PerspectiveCamera(24, 1, .1, 60);
    const s = new T.DirectionalLight('#fff3dd', 2.4);
    s.position.set(3, 6, 5);
    ts.add(new T.HemisphereLight('#f2f6ff', '#e6dccb', 2.05), s);
  }
  if (thumb.n !== M) tr.setSize(thumb.n = M, M, false);
  const x = make(),
    g = x.isObject3D ? x : new T.Mesh(build(x), thumb.m ??= new T.MeshLambertMaterial({ vertexColors: true })),
    box = o.box ?? [1 / 0, 1 / 0, 1 / 0, -1 / 0, -1 / 0, -1 / 0];
  g.updateMatrixWorld(true);
  g.traverse((m) => {
    if (!m.isMesh) return;
    if (x.isObject3D) m.material = m.material.map ? new T.MeshBasicMaterial({ map: m.material.map }) : thumb.m ??= new T.MeshLambertMaterial({ vertexColors: true });
    if (o.box) return;
    const p = m.geometry.attributes.position, w = V();
    for (let i = 0; i < p.count; i += 3) {
      w.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      [w.x, w.y, w.z].forEach((n, j) => {
        box[j] = Math.min(box[j], n);
        box[j + 3] = Math.max(box[j + 3], n);
      });
    }
  });
  const h = box[4] - box[1],
    w = Math.max(box[3] - box[0], (box[5] - box[2]) * .8),
    r = Math.max(h, w) * .5 * (o.pad ?? (o.cut ? 1.24 : 1.16)) + .02,
    cyy = (box[1] + box[4]) / 2,
    cxx = (box[0] + box[3]) / 2,
    czz = (box[2] + box[5]) / 2,
    d = r / Math.tan(12 * Math.PI / 180) + .2;
  tc.position.set(cxx + d * .3, cyy + d * (o.up ?? .34), czz + d * .9);
  tc.lookAt(cxx, cyy, czz);
  ts.add(g);
  tr.render(ts, tc);
  ts.remove(g);
  const c = document.createElement('canvas');
  c.width = c.height = M;
  const cx = c.getContext('2d');
  cx.drawImage(tr.domElement, 0, 0);
  g.traverse((m) => m.isMesh && m.geometry.dispose());
  if (!o.cut) return cache[key] = c.toDataURL();
  // 스티커: 그림 크기에 맞추어 잘라 칸을 고르게 채우고 흰 테두리를 두른다
  const a = cx.getImageData(0, 0, M, M).data;
  let x0 = M, y0 = M, x1 = 0, y1 = 0;
  for (let y = 0; y < M; y += 2) {
    for (let x = 0; x < M; x += 2) {
      if (a[(y * M + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const e = document.createElement('canvas');
  e.width = e.height = N;
  const k = e.getContext('2d'),
    q = N * .036,
    bw = x1 - x0 + 6,
    bh = y1 - y0 + 6,
    f = Math.min(1.5, (N - q * 2 - 2) / Math.max(bw, bh)),
    put = (dx, dy) => k.drawImage(c, x0 - 3, y0 - 3, bw, bh, (N - bw * f) / 2 + dx, (N - bh * f) / 2 + dy, bw * f, bh * f);
  for (let i = 0; i < 24; i++) put(Math.cos(i * .2618) * q, Math.sin(i * .2618) * q);
  k.globalCompositeOperation = 'source-in';
  k.fillStyle = '#fff';
  k.fillRect(0, 0, N, N);
  k.globalCompositeOperation = 'source-over';
  put(0, 0);
  return cache[key] = e.toDataURL();
}
