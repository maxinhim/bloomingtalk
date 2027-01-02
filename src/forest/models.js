// 말씀의숲: 모양 만들기. 모든 물건은 색을 입힌 부품을 하나로 합친 메시라서 휴대폰에서도 가볍다.
import * as T from 'three';
import { priceOf } from '../../shared/forest.js';

export const U = { k: { value: .0095 }, f: { value: 0 }, t: { value: 0 }, rim: { value: .22 } };
const U0 = undefined;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// 멀어질수록 땅이 둥글게 넘어가는 재질. 바람이 있으면 위쪽이 살랑인다
export function mat(o = {}, wind = 0, rim = 1) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uK: U.k, uF: U.f, uT: U.t, uR: rim ? U.rim : { value: 0 } });
    s.vertexShader = 'uniform float uK;uniform float uF;uniform float uT;varying float vRim;\n' + s.vertexShader.replace(
      '#include <project_vertex>',
      `
      vec4 w4=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      w4=instanceMatrix*w4;
      #endif
      w4=modelMatrix*w4;
      ${wind ? `float h=max(0.,w4.y);w4.x+=sin(uT*1.7+w4.x*.9+w4.z*.6)*${wind.toFixed(3)}*h;w4.z+=cos(uT*1.3+w4.x*.7)*${(wind * .5).toFixed(3)}*h;` : ''}
      float dz=w4.z-uF;w4.y-=uK*dz*dz;
      vec4 mvPosition=viewMatrix*w4;gl_Position=projectionMatrix*mvPosition;
      vRim=pow(1.-clamp(abs(dot(normalize(transformedNormal),normalize(-mvPosition.xyz))),0.,1.),2.5);`,
    );
    s.fragmentShader = 'uniform float uR;varying float vRim;\n'
      + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vRim*uR;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'hill' + wind;
  return m;
}
export const M = mat(), MW = mat({}, .035), MG = mat({ transparent: true, opacity: .55, depthWrite: false });

// ── 기본 도형 ──
const geos = {};
const geo = (k, f) => geos[k] ??= f();
const S = () => geo('s', () => new T.SphereGeometry(1, 18, 13)), SS = () => geo('ss', () => new T.SphereGeometry(1, 9, 7));
const C = (a = 1, b = 1) => geo('c' + a + '_' + b, () => new T.CylinderGeometry(a, b, 1, 16));
const CO = () => geo('co', () => new T.ConeGeometry(1, 1, 16));
const TO = (r = .3, a = Math.PI * 2) => geo('t' + r + '_' + a, () => new T.TorusGeometry(1, r, 8, 22, a));
const LE = (a = 10, b = 8) =>
  geo('leaf' + (a === 10 ? '' : a), () => {
    const g = new T.SphereGeometry(1, a, b), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = (y + 1) / 2;
      p.setX(i, p.getX(i) * (.35 + .9 * Math.sin(Math.PI * Math.min(1, t * .86 + .05))));
      p.setY(i, t);
      p.setZ(i, p.getZ(i) * .16 + t * t * .28);
    }
    const ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) ao[i] = 1.05 - .2 * Math.exp(-Math.pow(p.getX(i) * 5, 2));
    g.setAttribute('ao', new T.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    return g;
  });
export const BALL = () => S(), HS = () => geo('hs', () => new T.SphereGeometry(1, 24, 17));
export const RB = (w, h, d, r = .08) => geo(`r${w}_${h}_${d}_${r}`, () => {
  const lo = Math.max(w, h, d) < .55, sg = lo ? 3 : 5, g = new T.BoxGeometry(w, h, d, sg, sg, sg), p = g.attributes.position, n = g.attributes.normal, v = V(), c = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const q = (a, s) => {
      const u = a / s;
      if (lo) return Math.abs(u) > .3 ? a : Math.sign(u) * (s / 2 - r);
      return Math.sign(u) * (Math.abs(u) > .29 ? .5 - (.5 - Math.abs(u)) / .21 * (r / s) : Math.abs(u) / .29 * (.5 - r / s)) * s;
    };
    v.set(q(v.x, w), q(v.y, h), q(v.z, d));
    c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c);
    if (v.lengthSq() < 1e-9) v.fromBufferAttribute(n, i);
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(r).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
});
const LA = (k, pts) => geo('la' + k, () => new T.LatheGeometry(pts.map((p) => new T.Vector2(...p)), 16));
const PR = (w, h, d) =>
  geo(`p${w}_${h}_${d}`, () => {
    const s = new T.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 3 });
    g.translate(0, 0, -d / 2);
    return g;
  });

// 부품 [도형, 색, [x,y,z], [sx,sy,sz]|s, [rx,ry,rz], 명암]
const tmp = new T.Matrix4(), q4 = new T.Quaternion(), e3 = new T.Euler(), nm = new T.Matrix3(), col = new T.Color(), co2 = new T.Color();
const ball2 = () => geo('s2', () => new T.SphereGeometry(1, 12, 9)),
  ball3 = () => geo('s3', () => new T.SphereGeometry(1, 8, 6)),
  ring2 = (g, k) =>
    geo(k + 'lo', () => {
      const p = g.parameters;
      return new T.TorusGeometry(1, p.tube, 6, 14, p.arc);
    });
const lite = (g, s) => {
  const m = Array.isArray(s) ? Math.max(...s) : s;
  if (g === S()) return m < .1 ? ball3() : m < .36 ? ball2() : g;
  if (g === SS()) return m < .05 ? ball3() : g;
  if (g === CO() && m >= .5) return geo('co30', () => new T.ConeGeometry(1, 1, 30));
  if (g.type === 'CylinderGeometry' && g.parameters.radialSegments === 16 && Array.isArray(s) && Math.max(s[0], s[2]) >= .3)
    return geo('c32_' + g.parameters.radiusTop + '_' + g.parameters.radiusBottom, () => new T.CylinderGeometry(g.parameters.radiusTop, g.parameters.radiusBottom, 1, 32));
  if (g === LE()) return m < .12 ? LE(5, 4) : m < .75 ? LE(7, 5) : g;
  if (g.type === 'CylinderGeometry' && Array.isArray(s) && Math.max(s[0], s[2]) < .07)
    return geo('c8_' + g.parameters.radiusTop + '_' + g.parameters.radiusBottom, () => new T.CylinderGeometry(g.parameters.radiusTop, g.parameters.radiusBottom, 1, 8));
  if (g === CO() && m < .25) return geo('co8', () => new T.ConeGeometry(1, 1, 8));
  if (g.type === 'TorusGeometry' && m < .45) return ring2(g, 't' + g.uuid);
  return g;
};
const h1 = {}, h2 = {}, hc = new T.Color(), nearTo = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < .035;
const shadeOf = (p, m) => {
  const a = new T.Color(p), b = new T.Color(m);
  for (const [z, q] of [['#ffffff', .32], ['#5a2a2a', .2]]) {
    const w = new T.Color(z);
    for (let t = 0; t <= q; t += .04) if (nearTo(a, hc.copy(b).lerp(w, t))) return 1;
  }
  return 0;
};
export function dyed(parts, mains, c) {
  if (!c || !mains) return parts;
  hc.set(c).getHSL(h2);
  const H = { ...h2 },
    memo = {},
    out = parts.map((p) => {
      const k = p[1];
      if (!(k in memo)) {
        const m = mains.find((m) => shadeOf(k, m));
        if (!m) { memo[k] = k; }
        else {
          const a = new T.Color(k).getHSL(h1).l, b = new T.Color(m).getHSL({}).l;
          memo[k] = '#' + new T.Color().setHSL(H.h, H.s, clamp(H.l + (a - b) * .8, .06, .97)).getHexString();
        }
      }
      return memo[k] === k ? p : [p[0], memo[k], ...p.slice(2)];
    });
  if (parts.fine) out.fine = 1;
  return out;
}
export function build(ps) {
  const parts = ps.map((p) => {
    const g = ps.fine && p[0] === LE() ? LE(8, 6) : lite(p[0], p[3] ?? 1);
    return g === p[0] ? p : [g, ...p.slice(1)];
  });
  let nv = 0, ni = 0;
  for (const [g] of parts) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), K = new Float32Array(nv * 3), I = new Uint32Array(ni), v = V(), own = new Uint16Array(nv);
  let o = 0, oi = 0;
  const B = [];
  parts.forEach(([g, c, p = [0, 0, 0], s = 1, r = [0, 0, 0], sh = .16, c2], pi) => {
    const gw = c2 && g.attributes.mixw;
    if (c2) co2.set(c2);
    tmp.compose(v.set(...p).clone(), q4.setFromEuler(e3.set(r[0], r[1], r[2], r[3] || 'XYZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
    nm.getNormalMatrix(tmp);
    col.set(c);
    const gp = g.attributes.position, gn = g.attributes.normal, ga = g.attributes.ao;
    g.boundingBox ?? g.computeBoundingBox();
    const bb = g.boundingBox, lo = bb.min.y, hi = bb.max.y - lo || 1;
    for (let i = 0; i < gp.count; i++) {
      const k = (1 - sh + sh * 1.35 * (gp.getY(i) - lo) / hi) * (ga ? ga.getX(i) : 1);
      v.fromBufferAttribute(gp, i).applyMatrix4(tmp).toArray(P, (o + i) * 3);
      v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize().toArray(N, (o + i) * 3);
      const w = gw ? gw.getX(i) : 0;
      K[(o + i) * 3] = mix(col.r, co2.r, w) * k;
      K[(o + i) * 3 + 1] = mix(col.g, co2.g, w) * k;
      K[(o + i) * 3 + 2] = mix(col.b, co2.b, w) * k;
      own[o + i] = pi;
    }
    const h = [0, 1, 2].map((j) => {
      const m = ['x', 'y', 'z'][j];
      return (bb.max[m] - bb.min[m]) / 2;
    });
    v.set((bb.max.x + bb.min.x) / 2, lo + hi / 2, (bb.max.z + bb.min.z) / 2).applyMatrix4(tmp);
    const S3 = Array.isArray(s) ? s : [s, s, s], rr = Math.cbrt(h[0] * Math.abs(S3[0]) * h[1] * Math.abs(S3[1]) * h[2] * Math.abs(S3[2]));
    if (rr > .045) B.push([v.x, v.y, v.z, rr * rr, pi]);
    if (g.index) { for (let i = 0; i < g.index.count; i++) I[oi++] = g.index.getX(i) + o; }
    else { for (let i = 0; i < gp.count; i++) I[oi++] = i + o; }
    o += gp.count;
  });
  if (B.length > 1 && !ps.flat3) {
    for (let i = 0; i < nv; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2];
      let f = 0;
      for (const q of B) {
        if (q[4] === own[i]) continue;
        const dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > q[3] * 9) continue;
        const d = Math.sqrt(d2) + 1e-4, co = (a * dx + b * dy + c * dz) / d;
        if (co > -.2) f += (co + .2) * Math.min(1, q[3] / d2) * .5;
      }
      const t = Math.min(.62, f * .62);
      K[i * 3] *= 1 - t * .82;
      K[i * 3 + 1] *= 1 - t;
      K[i * 3 + 2] *= 1 - t * .86;
    }
  }
  const b = new T.BufferGeometry();
  b.setAttribute('position', new T.BufferAttribute(P, 3));
  b.setAttribute('normal', new T.BufferAttribute(N, 3));
  b.setAttribute('color', new T.BufferAttribute(K, 3));
  b.setIndex(new T.BufferAttribute(I, 1));
  return b;
}
export function mesh(parts, m = M) {
  const o = new T.Mesh(parts.isBufferGeometry ? parts : build(parts), m);
  o.castShadow = o.receiveShadow = true;
  o.frustumCulled = false;
  return o;
}

const DARK = '#3b2a35', CHEEK = '#ff9d9d';
const face = (
  z,
  y = 0,
  w = .13,
  s = 1,
  c = DARK,
) => [
  [SS(), c, [-w, y, z], [.036 * s, .055 * s, .02 * s], [0, -.3, 0], 0],
  [SS(), c, [w, y, z], [.036 * s, .055 * s, .02 * s], [0, .3, 0], 0],
  [SS(), '#fff', [-w + .012 * s, y + .022 * s, z + .016 * s], .012 * s, , 0],
  [SS(), '#fff', [w + .012 * s, y + .022 * s, z + .016 * s], .012 * s, , 0],
  [SS(), CHEEK, [-w - .075 * s, y - .075 * s, z - .035 * s], [.045 * s, .028 * s, .012 * s], [0, -.5, 0], 0],
  [SS(), CHEEK, [w + .075 * s, y - .075 * s, z - .035 * s], [.045 * s, .028 * s, .012 * s], [0, .5, 0], 0],
];
const smile = (z, y, s = 1) => [[TO(.28, Math.PI), '#b8504f', [0, y, z], [.032 * s, .026 * s, .02 * s], [0, 0, Math.PI], 0]];

// 두 점을 잇는 막대
const rod = (a, b, r, c, sh) => {
  const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
    l = d.length(),
    e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return [C(), c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [r, l, r], [e.x, e.y, e.z], sh];
};
// 주름이 잡힌 천: 아래로 갈수록 주름이 깊어진다
const FD = (k, pts, f0 = 0, f1 = Math.PI * 2, m = .06) =>
  geo('fd' + k, () => {
    const g = new T.LatheGeometry(pts.map((q) => new T.Vector2(...q)).reverse(), 44, f0, f1), p = g.attributes.position, ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        a = Math.atan2(x, z),
        q = Math.pow(clamp(1 - y / .62), 1.1),
        w = Math.cos(a * 9 + Math.sin(a * 2) * .6),
        r = 1 + m * w * q;
      p.setXYZ(i, x * r, y, z * r);
      ao[i] = (1 + .13 * (w - .5) * q) * (y > .5 ? .86 : 1);
    }
    g.setAttribute('ao', new T.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    return g;
  });
const jar = (
  c,
  t,
  p,
  s,
) => [
  [LA('wj', [[0, 0], [.3, 0], [.48, .3], [.5, .55], [.3, .9], [.22, 1], [.3, 1.14], [.2, 1.14], [0, 1.02]]), c, p, s],
  [TO(.07), t, [p[0], p[1] + s * .55, p[2]], [s * .5, s * .5, s * .9], [1.571, 0, 0], 0],
  [TO(.2, Math.PI), c, [p[0] + s * .4, p[1] + s * .82, p[2]], [s * .18, s * .2, s * .2], [0, 0, -1.571]],
  [TO(.2, Math.PI), c, [p[0] - s * .4, p[1] + s * .82, p[2]], [s * .18, s * .2, s * .2], [0, 0, 1.571]],
];

// ── 작물 ──
export const CROPS = { // rest: 물을 준 뒤 쉬는 시간(시간), dye: 거두면 나오는 염료. 모두 우리나라 마트에서 쉽게 살 수 있는 것
  potato: { name: '감자', rest: 8, h: .5, leaf: '#6fb552', seed: '#e6c48c', col: '#e2b472', ask: '개', dye: 'cream' },
  onion: { name: '양파', rest: 8, h: .42, leaf: '#74c063', seed: '#e2a868', col: '#d9934a', ask: '개', dye: 'brown' },
  cucumber: { name: '오이', rest: 16, h: .95, leaf: '#4fa64a', seed: '#c4dd8a', col: '#58b045', ask: '개', dye: 'green' },
  tomato: { name: '토마토', rest: 16, h: .95, leaf: '#58a84a', seed: '#f0a08c', col: '#ee4a36', ask: '개', dye: 'red' },
  berry: { name: '딸기', rest: 24, h: .3, leaf: '#58ab4b', seed: '#ffb3bd', col: '#f43f52', ask: '개', dye: 'pink' },
  grape: { name: '포도', rest: 32, h: 1.05, leaf: '#64b04b', seed: '#a889d6', col: '#7a4fc0', ask: '송이', dye: 'purple' },
};
const lerpC = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), clamp(t)).getHexString();
const RIB = (n, d, w) =>
  geo(`rib${n}_${d}_${w}`, () => {
    const g = new T.SphereGeometry(1, n * 3, 11), p = g.attributes.position, ao = new Float32Array(p.count), mw = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        q = Math.hypot(x, z),
        c = q > .01 ? Math.cos(Math.atan2(x, z) * n) : 0,
        f = (1 - c) / 2,
        k = 1 - d * Math.pow(f, 3) * Math.min(1, q * 2);
      p.setXYZ(i, x * k, y - (1 - Math.min(1, q * 3)) * .05 * Math.sign(y), z * k);
      ao[i] = 1.04 - .1 * f;
      mw[i] = Math.pow(f, w) * Math.min(1, q * 1.6);
    }
    g.setAttribute('ao', new T.BufferAttribute(ao, 1));
    g.setAttribute('mixw', new T.BufferAttribute(mw, 1));
    g.computeVertexNormals();
    return g;
  });
export function fruit(k, r = 1, p = [0, 0, 0], t = 1, rot = [0, 0, 0]) {
  const c = lerpC('#b9d978', CROPS[k].col, t),
    at = (x, y, z) => {
      const v = V(x * r, y * r, z * r).applyEuler(new T.Euler(...rot));
      return [p[0] + v.x, p[1] + v.y, p[2] + v.z];
    };
  if (k === 'cucumber') {
    return [
      [RIB(7, .07, 1.6), c, at(0, 1, 0), [r * .37, r * 1.02, r * .37], rot, .2, lerpC(c, '#d4f0a6', .62 * t)],
      ...(r < .3 ? [] : [0, 1, 2, 3, 4, 5, 6, 7]).map((
        i,
      ) => [
        SS(),
        lerpC(c, '#2f7a2c', .3),
        at(Math.cos(i * 2.4) * .35 * Math.sqrt(1 - (i / 8 - .45) ** 2), .5 + i * .14, Math.sin(i * 2.4) * .35 * Math.sqrt(1 - (i / 8 - .45) ** 2)),
        r * .032,
        U0,
        0,
      ]),
      [C(.5, 1), '#4d9c45', at(0, 2.02, 0), [r * .1, r * .18, r * .1], rot],
      [SS(), '#ffe06a', at(0, .02, 0), r * .09],
    ];
  }
  if (k === 'potato') {
    const d = lerpC(c, '#8a5a2c', .42);
    return [
      [S(), c, at(0, .72, 0), [r * .86, r * .7, r * .7], [rot[0], rot[1], rot[2] + .16]],
      [S(), c, at(-.3, .82, .02), [r * .55, r * .56, r * .6], rot],
      ...(r < .2 ? [] : [[-.46, .98, .5], [.34, 1.06, .52], [.6, .62, .42], [-.12, .3, .56], [-.62, .6, .4]]).map((
        [x, y, z],
        i,
      ) => [SS(), d, at(x, y, z), [r * .075, r * .035, r * .05], [0, x * .8, i % 2 ? .3 : -.2], 0]),
      [S(), lerpC(c, '#ffffff', .38), at(-.34, 1.2, .38), [r * .17, r * .08, r * .06], [-.7, -.4, .25], 0],
    ];
  }
  if (k === 'onion') {
    return [
      [RIB(14, .012, 5), c, at(0, .74, 0), [r * .84, r * .74, r * .84], rot, .2, lerpC(c, '#9c5626', .26 * t)],
      [LA('oni', [[.56, -.16], [.42, 0], [.27, .1], [.16, .22], [.1, .4], [.12, .52], [.04, .6], [0, .6]]), lerpC(c, '#c98a4c', .3), at(0, 1.3, 0), r, rot],
      [LE(), lerpC(c, '#f6d296', .5), at(.02, 1.66, 0), [r * .08, r * .34, r * .12], [.25, .6, .2]],
      [S(), lerpC(c, '#ffffff', .5), at(-.4, 1.04, .6), [r * .09, r * .16, r * .05], [-.35, -.5, -.3], 0],
      ...[0, 1, 2, 3, 4].map((i) => [CO(), '#f3e4c4', at(Math.cos(i * 1.257) * .1, .0, Math.sin(i * 1.257) * .1), [r * .03, r * .14, r * .03], [3.14, 0, 0], 0]),
    ];
  }
  if (k === 'tomato') {
    return [
      [RIB(5, .07, 2), c, at(0, .7, 0), [r * .86, r * .7, r * .86], rot, .2, lerpC(c, '#c42a22', .4 * t)],
      ...[0, 1, 2, 3, 4].map((i) => [LE(), i % 2 ? '#4d9c45' : '#5fb04c', at(0, 1.35, 0), [r * .17, r * .62, r * .3], [1.35, i * 1.257 + .3, 0, 'YXZ']]),
      [C(.6, 1), '#4d9c45', at(0, 1.48, 0), [r * .07, r * .3, r * .07], [.15, 0, .15]],
      [S(), '#ffffff', at(-.38, 1.0, .6), [r * .09, r * .15, r * .05], [-.35, -.5, -.3], 0],
    ];
  }
  if (k === 'berry') {
    const P = [[0, 0], [.2, .06], [.44, .38], [.64, .85], [.68, 1.15], [.54, 1.42], [.24, 1.52], [0, 1.52]];
    const wide = (y) => {
      const i = P.findIndex((q) => q[1] >= y), a = P[i - 1], b = P[i];
      return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
    };
    return [
      [LA('ber', P), c, at(0, 0, 0), r, rot],
      ...(r < .12 ? [] : Array.from({ length: r < .3 ? 10 : 24 }, (_, i, n = r < .3 ? 10 : 24) => {
        const y = .28 + 1.02 * (i + .5) / n, a = i * 2.39996, w = wide(y) * 1.0;
        return [SS(), lerpC(c, '#ffe08a', .85 * t), at(Math.cos(a) * w, y, Math.sin(a) * w), [r * .035, r * .055, r * .035], rot, 0];
      })),
      ...[0, 1, 2, 3, 4, 5].map((i) => [LE(), i % 2 ? '#4d9c45' : '#69b852', at(0, 1.5, 0), [r * .22, r * .66, r * .3], [1.5, i * 1.047 + .2, 0, 'YXZ']]),
      [C(.6, 1), '#69b852', at(0, 1.66, 0), [r * .06, r * .34, r * .06], [.15, 0, .2]],
    ];
  }
  return Array.from({ length: 14 }, (_, i) => {
    const l = i < 5 ? 0 : i < 9 ? 1 : i < 12 ? 2 : 3, n = [5, 4, 3, 2][l], a = i * 6.283 / n + l, q = [.42, .34, .24, .1][l];
    return [SS(), i % 3 ? c : lerpC(c, '#a583e0', .35 * t), at(Math.cos(a) * q, 1.5 - l * .42, Math.sin(a) * q), r * .32, rot];
  }).concat([[C(), '#7b5a3c', at(0, 1.95, 0), [r * .05, r * .4, r * .05]]]);
}
// 룻이 주는 곡식 단
function sheaf(r, p, rot = [0, 0, 0]) {
  const o = [],
    at = (x, y, z) => {
      const v = V(x * r, y * r, z * r).applyEuler(new T.Euler(...rot));
      return [p[0] + v.x, p[1] + v.y, p[2] + v.z];
    };
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, q = i ? .16 + .045 * i : 0, l = q * .55, X = Math.cos(a), Z = Math.sin(a);
    o.push(
      [C(), '#e3b24c', at(X * q * .5, .75, Z * q * .5), [r * .05, r * 1.4, r * .05], [Z * l, 0, -X * l]],
      [S(), i % 2 ? '#f2bd42' : '#f8cd6e', at(X * q * 1.35, 1.72, Z * q * 1.35), [r * .14, r * .36, r * .14], [Z * l, 0, -X * l]],
      [CO(), '#f7cf6b', at(X * q * 1.5, 2.1, Z * q * 1.5), [r * .05, r * .3, r * .05], [Z * l, 0, -X * l], 0],
    );
  }
  return [...o, [C(), '#c1673f', at(0, .78, 0), [r * .3, r * .16, r * .3]]];
}
export function crop(k, n) {
  const o = CROPS[k], R = seeded(k.length * 991 + 7), out = [[S(), '#8b5d43', [0, .02, 0], [.4, .13, .36]]];
  if (n === 0) {
    return [
      ...out,
      [S(), o.seed, [0, .27, 0], [.19, .23, .18]],
      [LE(), lerpC(o.seed, '#fff', .35), [0, .44, 0], [.05, .13, .08], [.2, 0, .2]],
      ...face(.17, .29, .07, .8),
      ...smile(.18, .235, .7),
    ];
  }
  const g = clamp((n - 1) / 13), H = mix(.1, o.h, Math.pow(g, .8)), fr = clamp((n - 16) / 4), bl = n >= 12 && n < 17;
  if ((k === 'cucumber' || k === 'tomato') && n > 2) out.push([C(), '#c79a63', [.06, .55, -.05], [.025, 1.15, .025]]);
  if (k === 'grape' && n > 2) {
    out.push(
      [C(), '#b88655', [-.42, .6, 0], [.04, 1.25, .04]],
      [C(), '#b88655', [.42, .6, 0], [.04, 1.25, .04]],
      [C(), '#c99763', [0, 1.18, 0], [.035, 1.02, .035], [0, 0, 1.571]],
    );
  }
  if (k !== 'onion') out.push([C(.7, 1), lerpC(o.leaf, '#3f7d38', .35), [0, H / 2 + .05, 0], [mix(.02, .045, g), H + .06, mix(.02, .045, g)]]);
  const leaves = 2 + Math.floor(n * (k === 'onion' ? .4 : .75)), flat = k === 'berry';
  for (let i = 0; i < Math.min(leaves, 14); i++) {
    const a = i * 2.4 + .4,
      u = i / Math.max(3, leaves),
      s = mix(.13, .3, g) * (flat ? 1.1 : 1) * mix(1, .72, u),
      y = k === 'onion' ? .1 : .08 + H * (flat ? .5 * u : .16 + .84 * u);
    if (k === 'onion') {
      out.push([
        LE(),
        i % 2 ? o.leaf : lerpC(o.leaf, '#a5df76', .35),
        [Math.cos(a) * .05, .1, Math.sin(a) * .05],
        [.09, mix(.16, .62, g) * mix(1, .8, R()), .2],
        [.15 + .5 * R(), -a + 1.57, 0],
      ]);
    } else if (k === 'grape' && n > 4) {
      out.push([
        LE(),
        i % 2 ? o.leaf : lerpC(o.leaf, '#a5df76', .35),
        [mix(-.45, .45, R()), mix(.85, 1.22, R()) * Math.min(1, H + .15), mix(-.12, .12, R())],
        [s * .95, s * 1.1, s],
        [.6 + .8 * R(), a, 0, 'YXZ'],
      ]);
    } else { out.push([LE(), i % 2 ? o.leaf : lerpC(o.leaf, '#a5df76', .35), [0, y, 0], [s * .66, s * 1.3, s], [flat ? 1.05 : .9 - .35 * u, a, 0, 'YXZ']]); }
  }
  if (k !== 'onion' && (bl || (fr > 0 && fr < .5))) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + .3, w = (k === 'grape' ? .3 : .2) * (k === 'grape' ? Math.cos(a) * 1.3 : 1);
      const y = k === 'grape' ? 1.02 : flat ? H + .05 : k === 'potato' ? H + .14 : H * (.5 + .16 * i);
      const c = k === 'potato' || k === 'berry' ? '#fffaf0' : k === 'grape' ? '#f3f0c4' : '#ffd84d';
      for (let j = 0; j < 5; j++)
        out.push([SS(), c, [Math.cos(a) * w + Math.cos(j * 1.257) * .04, y, Math.sin(a) * .2 + Math.sin(j * 1.257) * .04], [.04, .02, .04], , 0]);
      out.push([SS(), '#ffb92e', [Math.cos(a) * w, y + .015, Math.sin(a) * .2], .025, , 0]);
    }
  }
  if (k === 'onion' && n >= 8) {
    const q = mix(.35, 1, (n - 8) / 12);
    out.push(...fruit(k, .3 * q, [0, .04 - .02 * q, .04], q));
  }
  if (fr > 0) {
    if (k === 'potato') {
      for (let i = 0; i < 4; i++)
        out.push(...fruit(k, mix(.06, .16, fr), [[-.25, .01, .12], [.03, .01, .24], [.26, .01, .08], [.1, .01, -.24]][i], fr * 1.1 - .1, [0, i * 1.1, 0]));
    }
    if (k === 'tomato') {
      for (let i = 0; i < 5; i++) {
        const a = i * 2.2 + .6;
        out.push(...fruit(k, mix(.06, .16, fr), [Math.cos(a) * .25, .16 + i * .16, Math.sin(a) * .23 + .1], fr * 1.1 - .1));
      }
    }
    if (k === 'cucumber') {
      for (let i = 0; i < 5; i++) {
        const a = i * 2.2 + .6;
        out.push(...fruit(k, mix(.1, .23, fr), [Math.cos(a) * .27, .1 + i * .12, Math.sin(a) * .25 + .12], fr * 1.1 - .1));
      }
    }
    if (k === 'berry') {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + .3;
        out.push(...fruit(k, mix(.08, .19, fr), [Math.cos(a) * .32, .02, Math.sin(a) * .28 + .06], fr * 1.1 - .1));
      }
    }
    if (k === 'grape') { for (let i = 0; i < 3; i++) out.push(...fruit(k, mix(.09, .2, fr), [-.28 + i * .28, mix(.88, .7, fr), .1], fr * 1.1 - .1)); }
  }
  return out;
}
// 나무 열매. 아이콘과 나무에 달린 열매가 함께 쓰는 납작한 정도
const SQ = { apple: [1, .92], pear: [1, .98], tangerine: [1.04, .8], peaches: [1, .96] };
export const ball = (k, c) => {
  const [w, h] = SQ[k], top = .92 * h;
  const o = k === 'peaches'
    ? [
      [S(), c, [-.13, .47, 0], [.4, .46, .46]],
      [S(), lerpC(c, '#ff6f7d', .38), [.13, .46, 0], [.4, .455, .455]],
      [CO(), lerpC(c, '#ff6f7d', .25), [.02, .06, .1], [.1, .16, .1], [3.14, 0, 0]],
    ]
    : k === 'apple'
    ? [[
      LA('app', [
        [0, .08],
        [.1, .01],
        [.2, 0],
        [.3, .05],
        [.39, .16],
        [.46, .31],
        [.505, .48],
        [.51, .62],
        [.475, .76],
        [.39, .87],
        [.28, .925],
        [.17, .91],
        [.08, .85],
        [0, .81],
      ]),
      c,
      [0, 0, 0],
      1,
    ]]
    : [[S(), c, [0, .5 * h, 0], [.5 * w, .5 * h, .5 * w]]];
  if (k === 'pear' || k === 'tangerine') {
    for (let i = 0; i < 26; i++) {
      const y = .86 - 1.66 * (i + .5) / 26, q = Math.sqrt(1 - y * y), a = i * 2.39996;
      o.push([
        SS(),
        lerpC(c, k === 'pear' ? '#fff3cf' : '#e06a10', .5),
        [Math.cos(a) * q * .494 * w, .5 * h + y * .494 * h, Math.sin(a) * q * .494 * w],
        [.011, .011, .011],
        ,
        0,
      ]);
    }
  }
  if (k === 'tangerine') { for (let i = 0; i < 5; i++) o.push([LE(), '#4d9c45', [0, top * .86, 0], [.07, .16, .1], [1.4, i * 1.257, 0, 'YXZ']]); }
  return [
    ...o,
    [S(), '#ffffff', [-.22, .66 * h, .4], [.055, .09, .035], [-.3, -.5, -.3], 0],
    [C(), '#7b5a3c', [0, top + .06, 0], [.028, k === 'tangerine' ? .1 : .26, .028], [.1, 0, .12]],
    ...(k === 'pear' ? [] : [[LE(), '#5fae4c', [.02, top + .02, 0], [.14, .42, .2], [.9, 1.2, 0]]]),
  ];
};
const GIANT = {
  potato: [1.2, .86, 1.06, .88, .5],
  onion: [1.2, .99, 1.06, .88, .5],
  cucumber: [1.15, .47, 1.35, 1.2, .2],
  tomato: [1.2, 1.03, 1.02, .84, .5],
  berry: [1.15, .76, 1.22, 1.05, .4],
  grape: [.95, .63, 1.3, 1.17, .6],
}; // 크기, 얼굴 앞, 눈높이, 입높이
export const giant = (k) => {
  const [r, z, y, m] = GIANT[k];
  return [...fruit(k, r, [0, .05, 0]), ...face(z, y, .17, 1.5), ...smile(z + .005, m, 1.5)];
};
export const soil = (wet, c) => {
  const a = c ? wet ? lerpC(c, '#4a3328', .42) : c : wet ? '#7d5540' : '#b5815c', b = c ? lerpC(a, '#5a3a2a', .24) : wet ? '#5f3f31' : '#9c6b4d';
  return [[RB(1.12, .2, 1.12, .09), a, [0, .02, 0]], ...[-.34, 0, .34].map((z) => [RB(.94, .12, .2, .05), b, [0, .1, z], , , .25])];
}; // 물을 머금으면 흙이 짙어진다

// ── 꽃: 하얗게 피고, 염료를 주면 그 색이 된다 ──
export const FLOWERS = {
  white: ['하양', '#fffaf2'],
  red: ['빨강', '#f04a55'],
  orange: ['주황', '#ff9238'],
  yellow: ['노랑', '#ffd23f'],
  green: ['초록', '#8fd36a'],
  sky: ['하늘', '#8fd4f7'],
  blue: ['파랑', '#4a86e8'],
  purple: ['보라', '#9a5fd6'],
  lilac: ['연보라', '#cdb0f5'],
  pink: ['분홍', '#ff9fc0'],
  peach: ['살구', '#ffb48f'],
  cream: ['크림', '#ffe39a'],
  brown: ['갈색', '#a8754c'],
  black: ['검정', '#41424f'],
  gray: ['회색', '#aaa8b6'],
  navy: ['남색', '#42569f'],
  teal: ['청록', '#2aa3a6'],
  mint: ['민트', '#8fe0c6'],
  lime: ['연두', '#c3e062'],
  gold: ['금빛', '#e2ab35'],
};
export const DYE = Object.keys(FLOWERS);
export const dye = (c) => {
  const f = FLOWERS[c][1];
  return [
    [LA('jar', [[0, 0], [.34, 0], [.42, .1], [.44, .42], [.36, .62], [.17, .74], [.17, .86], [.22, .9], [0, .9]]), f, [0, 0, 0], 1, , .24],
    [C(), lerpC(f, '#ffffff', .72), [0, .36, 0], [.448, .17, .448], , 0],
    [C(.92, 1), '#b9794f', [0, .98, 0], [.15, .2, .15]],
    [S(), '#ffffff', [-.2, .56, .27], [.045, .09, .03], [0, -.5, .3], 0],
    [SS(), f, [0, .37, .44], [.07, .09, .03], , 0],
  ];
};
export function flower(c) {
  const f = FLOWERS[c][1], o = [];
  for (const [x, z, h, s] of [[-.22, .06, .44, 1.5], [.2, .17, .38, 1.35], [.04, -.19, .58, 1.6]]) {
    o.push(
      [C(), '#5aa647', [x, h / 2, z], [.018, h, .018]],
      [LE(), '#69b852', [x, .02, z], [.08, .32, .14], [.5, x * 9, 0]],
      [LE(), '#7cc75f', [x, .02, z], [.07, .28, .14], [.5, x * 9 + 2.6, 0]],
    );
    o.push([S(), f, [x, h + .055 * s, z], [.082 * s, .095 * s, .082 * s], , .3]);
    for (let i = 0; i < 3; i++) {
      o.push([
        S(),
        lerpC(f, '#ffffff', .2),
        [x + Math.sin(i * 2.094 + .5) * .042 * s, h + .1 * s, z + Math.cos(i * 2.094 + .5) * .042 * s],
        [.052 * s, .1 * s, .052 * s],
        [.18 * Math.cos(i * 2.094 + .5), 0, -.18 * Math.sin(i * 2.094 + .5)],
        .3,
      ]);
    }
  }
  return o;
}

// ── 나무 ──
const TRUNK = () =>
  geo('trunk', () => {
    const g = new T.LatheGeometry([[.36, -.02], [.27, .04], [.2, .14], [.165, .32], [.15, .6], [.14, .85], [.12, 1.1]].map((q) => new T.Vector2(...q)), 20),
      p = g.attributes.position,
      ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), w = Math.cos(a * 5 + y * 1.5), r = 1 + (.06 + .22 * Math.pow(clamp(1 - y / .3), 2)) * w;
      p.setXYZ(i, x * r, y, z * r);
      ao[i] = .93 + .11 * w;
    }
    g.setAttribute('ao', new T.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    return g;
  });
// 올록볼록한 잎 뭉치. 골은 어둡게, 볼록한 곳은 밝게
const FO = (a = 24, b = 16, n = 40) =>
  geo('fo' + a, () => {
    const g = new T.SphereGeometry(1, a, b),
      p = g.attributes.position,
      ao = new Float32Array(p.count),
      Q = Array.from({ length: n }, (_, i) => {
        const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(1 - y * y), t = i * 2.39996;
        return V(Math.cos(t) * q, y, Math.sin(t) * q);
      }),
      R = 1.9 / Math.sqrt(n) * 1.12,
      v = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      let d = 9;
      for (const q of Q) d = Math.min(d, v.distanceTo(q));
      const f = Math.sqrt(Math.max(0, 1 - (d / R) ** 2)), k = .9 + .13 * f;
      p.setXYZ(i, v.x * k, v.y * k, v.z * k);
      ao[i] = .76 + .32 * f;
    }
    g.setAttribute('ao', new T.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    const N = g.attributes.normal, h = a + 1;
    for (let j = 0; j <= b; j++) {
      const l = j * h, r = l + a;
      v.set(N.getX(l) + N.getX(r), N.getY(l) + N.getY(r), N.getZ(l) + N.getZ(r)).normalize();
      N.setXYZ(l, v.x, v.y, v.z);
      N.setXYZ(r, v.x, v.y, v.z);
    }
    return g;
  });
export function tree(leaf, fr, frc, k) {
  const [fw, fh] = SQ[k] ?? [1, 1],
    o = [
      [TRUNK(), '#9a6b4a', [0, 0, 0], 1],
      [C(.4, 1), '#9a6b4a', [.16, .95, .02], [.06, .4, .06], [0, 0, -.7]],
      [C(.4, 1), '#9a6b4a', [-.15, .98, .05], [.05, .36, .05], [.2, 0, .75]],
      [TO(.3), '#83583b', [.03, .5, .152], [.045, .06, .04], , 0],
      ...[0, 1, 2, 3, 4].map((
        i,
      ) => [LE(), i % 2 ? '#79c25c' : '#69b04f', [Math.sin(i * 1.35 + .3) * .3, -.02, Math.cos(i * 1.35 + .3) * .3], [.07, .17, .12], [.5, i * 1.35 + .3, 0, 'YXZ']]),
    ],
    l = lerpC(leaf, '#ffffff', .16),
    d = lerpC(leaf, '#2d5c3d', .1);
  const B = [[0, 1.62, 0, .74, leaf], [-.46, 1.38, .14, .5, d], [.48, 1.42, .1, .52, leaf], [.08, 1.32, .46, .5, l], [-.05, 2.1, -.02, .5, l], [.05, 1.5, -.42, .5, d]];
  B.forEach(([x, y, z, s, c], i) => o.push([FO(), c, [x, y, z], [s * 1.04, s * .93, s * 1.04], [0, i * 1.3, 0], .3]));
  for (let i = 0; i < fr; i++) {
    const [x, y, z] = [[-.42, 1.32, .6], [.44, 1.36, .58], [.04, 1.78, .74]][i];
    o.push(
      [S(), frc, [x, y, z], [.145 * fw, .14 * fh, .145 * fw]],
      [SS(), lerpC(frc, '#ffffff', .55), [x - .05, y + .05, z + .105], [.028, .036, .015], [0, -.4, .4], 0],
      [LE(), '#4d9c45', [x, y + .1, z], [.04, .13, .07], [.6, 1, 0]],
      [LE(), '#69b852', [x, y + .1, z], [.035, .11, .07], [.6, 3.6, 0]],
      [C(), '#7b5a3c', [x, y + .14, z], [.012, .1, .012]],
    );
  }
  return o;
}
const FR = () =>
  geo('fr', () => {
    const g = new T.SphereGeometry(1, 8, 22), p = g.attributes.position, ao = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = (y + 1) / 2, x = p.getX(i), j = Math.round(Math.acos(clamp(y, -1, 1)) / Math.PI * 22), k = j % 2 ? 1.16 : .72;
      ao[i] = 1.06 - .26 * Math.exp(-Math.pow(x * 3.2, 2));
      p.setX(i, x * (.3 + .95 * Math.sin(Math.PI * Math.min(1, t * .86 + .05))) * (Math.abs(x) > .3 ? k : 1));
      p.setY(i, t);
      p.setZ(i, p.getZ(i) * .07 + t * t * .3 - Math.abs(x) * .1);
    }
    g.setAttribute('ao', new T.BufferAttribute(ao, 1));
    g.computeVertexNormals();
    return g;
  });
const frond = (l, n, y, x = 0, z = 0, k = 1) =>
  Array.from(
    { length: n },
    (
      _,
      i,
    ) => [FR(), i % 2 ? l : lerpC(l, '#ffffff', .14), [x, y, z], [.24 * k, (1.15 + .12 * (i % 3)) * k, 1.1 * k], [1.02 + .3 * (i % 2), i * 6.283 / n + .3, 0, 'YXZ'], .3],
  );
function palm(leaf, fr, frc) { // 종려나무
  const l = lerpC(leaf, '#7cc35a', .3), o = [];
  for (let i = 0; i < 7; i++) o.push([C(.86, 1.12), i % 2 ? '#b58a5e' : '#a47a50', [.035 * i * i * .12, .16 + i * .27, 0], [.15 - .008 * i, .29, .15 - .008 * i]]);
  o.push(...frond(l, 9, 2.02, .2), [S(), lerpC(l, '#ffffff', .1), [.2, 2.06, 0], [.17, .15, .17]]);
  for (let i = 0; i < fr; i++) {
    const a = i * 1.1 - .4;
    for (let j = 0; j < 7; j++) {
      o.push([
        SS(),
        j % 2 ? frc : lerpC(frc, '#ffd08a', .35),
        [.2 + Math.sin(a) * .3 + Math.cos(j * 2.4) * .07, 1.88 - j * .045, Math.cos(a) * .3 + Math.sin(j * 2.4) * .07],
        [.06, .075, .06],
      ]);
    }
  }
  return o;
}
export const TREE = {
  apple: (l, n, c) => tree(l, n, c, 'apple'),
  pear: (l, n, c) => tree(l, n, c, 'pear'),
  peaches: (l, n, c) => tree(l, n, c, 'peaches'),
  tangerine: (l, n, c, e) => tree(e, n, c, 'tangerine'), // 귤나무는 늘 푸르다
};
// 숲을 두르는 나무들: 0 상수리나무, 1 백향목, 2 종려나무
export function grove(list, leaf, ever = leaf) {
  const o = [];
  for (const [x, z, k, s] of list) {
    const l = k ? ever : leaf, P = (g, c, p, q, r) => o.push([g, c, [x + p[0] * s, p[1] * s - .05, z + p[2] * s], q.map((v) => v * s), r, .34]);
    if (k === 2) {
      for (const q of palm(ever, 0, '#000')) o.push([q[0], q[1], [x + q[2][0] * s, q[2][1] * s - .05, z + q[2][2] * s], q[3].map((v) => v * s), q[4], q[5]]);
    } else {
      P(C(.7, 1), '#8f6446', [0, .35, 0], [.13, .8, .13]);
      if (k) { for (let i = 0; i < 4; i++) P(CO(), i % 2 ? l : lerpC(l, '#2d5c3d', .12), [0, 1 + i * .5, 0], [.78 - .16 * i, .85, .78 - .16 * i]); }
      else {
        for (const [a, b, c, q, w] of [[0, 1.5, 0, .72, 0], [-.42, 1.2, .12, .48, 1], [.44, 1.28, .08, .5, 0], [.02, 2.0, 0, .46, 2]])
          P(SS(), w ? w > 1 ? lerpC(l, '#ffffff', .14) : lerpC(l, '#2d5c3d', .12) : l, [a, b, c], [q, q * .88, q]);
      }
    }
  }
  return o;
}
export function mustard(n, leaf) { // 겨자씨 나무 0~100
  if (n < 3) {
    return [
      [S(), '#8b5d43', [0, .03, 0], [.5, .14, .45]],
      [C(), '#6cb653', [0, .18, 0], [.025, .26, .025]],
      ...[0, 1, 2, 3].slice(0, 2 + (n > 0) + (n > 1)).map((i) => [LE(), '#8fd36a', [0, .26 - .04 * (i > 1), 0], [.11, .24, .18], [.8, i * 3.14 + (i > 1 ? 1.57 : 0), 0]]),
    ];
  }
  const g = n / 100,
    h = mix(.5, 2.5, Math.pow(g, .75)),
    r = mix(.05, .34, g),
    o = [[C(.62, 1), '#8f6446', [0, h / 2, 0], [r, h, r]], [C(.8, 1.5), '#8f6446', [0, .08, 0], [r, .22, r]]],
    R = seeded(77);
  const m = 3 + Math.round(g * 11), w = mix(.26, 1.65, g);
  for (let i = 0; i < m; i++) {
    const a = i * 2.4, q = i ? w * .72 * Math.sqrt(i / m) : 0, s = mix(.2, .86, g) * mix(1, .78, R());
    const P = [Math.cos(a) * q, h + mix(.12, .62, g) * (1.25 - q / w * .9) + (i ? 0 : .3 * g), Math.sin(a) * q];
    o.push([FO(), i % 3 ? i % 3 > 1 ? lerpC(leaf, '#ffffff', .14) : leaf : lerpC(leaf, '#2d5c3d', .12), P, [s * 1.04, s * .9, s * 1.04], [0, i * 1.7, 0], .32]);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + .4;
    o.push([S(), '#8f6446', [Math.cos(a) * r * 1.15, .03, Math.sin(a) * r * 1.15], [r * .75, r * .4, r * .42], [0, -a, 0]]);
  }
  for (let i = 0; i < Math.floor(g * 26); i++) {
    const a = i * 1.9, q = w * mix(.86, 1, R()), y = h + mix(.05, .55, R()) * g;
    for (let j = 0; j < 4; j++)
      o.push([SS(), '#ffe04a', [Math.cos(a) * q + Math.cos(j * 1.57) * .05, y, Math.sin(a) * q + Math.sin(j * 1.57) * .05], [.045, .03, .045], , 0]);
  }
  if (n >= 25) o.push(...bird([-w * .72, h + .75 * g + .42, .62 * w], '#6db6e8'));
  if (n >= 50) {
    o.push(
      [C(), '#8f6446', [w * .55, h * .72, .18], [.06, w * 1.1, .06], [0, 0, 1.35]],
      [TO(.36), '#c79a63', [w * .95, h * .83, .18], [.2, .2, .24], [1.57, 0, 0]],
      [S(), '#fff6e6', [w * .95 - .05, h * .83 + .05, .2], [.08, .1, .08]],
      [S(), '#fff6e6', [w * .95 + .08, h * .83 + .05, .16], [.08, .1, .08]],
    );
  }
  if (n >= 75) {
    o.push(
      [C(), '#e9d3a4', [-w * .55 - .2, h * .52, .5], [.018, h * .86, .018]],
      [C(), '#e9d3a4', [-w * .55 + .2, h * .52, .5], [.018, h * .86, .018]],
      [RB(.56, .07, .24, .03), '#c98a55', [-w * .55, .42, .5]],
    );
  }
  if (n >= 100) o.push(...bird([w * .5, h + 1.28, .42 * w], '#ffb84d'), ...bird([.05, h + 1.62, .1], '#ffffff'));
  return o;
}
const bird = (
  [x, y, z],
  c,
) => [
  [S(), c, [x, y, z], [.13, .12, .16]],
  [S(), c, [x, y + .13, z + .06], .095],
  [CO(), '#ff9f2e', [x, y + .12, z + .17], [.03, .07, .03], [1.57, 0, 0]],
  [SS(), DARK, [x - .05, y + .15, z + .13], .015, , 0],
  [SS(), DARK, [x + .05, y + .15, z + .13], .015, , 0],
  [LE(), lerpC(c, '#22344c', .25), [x, y, z - .1], [.05, .17, .05], [-1.9, 0, 0]],
];

// ── 보좌: 동산 한가운데에 늘 비어 있다. 구름 위에 놓인 흰 가죽과 금빛 조각의 의자 ──
const TU = (k, pts, r = 1, n = 36, m = 8) => geo('tu' + k, () => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, m));
// 단추를 눌러 박은 마름모 누빔 등받이. 접힌 골은 어둡게 칠한다
const TUFT = () => geo('tuft', () => {
  const nx = 44, ny = 56, g = new T.PlaneGeometry(2, 1, nx, ny), p = g.attributes.position, ao = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      t = p.getY(i) + .5,
      w = mix(.335, .45, Math.pow(t, .8)) - .05 * Math.pow(clamp((t - .86) / .14), 2),
      y = t * 1.14 + .09 * (1 - u * u) * Math.pow(t, 3),
      A = u * 2 + t * 3.5,
      B = u * 2 - t * 3.5,
      e = Math.min(1, (1 - Math.abs(u)) * 5) * Math.min(1, (1 - t) * 9) * Math.min(1, t * 12);
    const f = Math.pow(Math.abs(Math.sin(Math.PI * A) * Math.sin(Math.PI * B)), .42) * clamp((t - .12) * 6) + (1 - clamp((t - .12) * 6)) * .8;
    p.setXYZ(i, u * w, y, (.07 * f + .05 * (1 - u * u)) * Math.pow(e, .5));
    ao[i] = mix(.74, 1.04, f) * mix(.8, 1, e);
  }
  g.setAttribute('ao', new T.BufferAttribute(ao, 1));
  g.computeVertexNormals();
  return g;
});
const puffs = (R, n, r0, r1, y0, y1, sd, c = '#ffffff') =>
  Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996 + R(), q = Math.sqrt((i + .5) / n) * r1 + r0 * 0, s = mix(.27, .15, q / r1) * mix(.8, 1.45, R());
    return [
      ball2(),
      R() < .3 ? '#fff6ea' : c,
      [Math.cos(a) * q, mix(y1, y0, Math.pow(q / r1, 1.6)) - s * .35, Math.sin(a) * q],
      [s * 1.18, s * .86, s * 1.08],
      [0, a, 0],
      .2,
    ];
  });
export const throne = () => {
  const W = '#fffdf8', Q = '#f6ecd6', G = '#e2bd72', D = '#c99a4c', R = seeded(31), o = [...puffs(R, 74, 0, 1.24, .02, .4)], Y = .4;
  const at = (g, c, p, s, r, sh) => o.push([g, c, [p[0], p[1] + Y, p[2]], s, r, sh]),
    two = (f) => {
      for (const s of [-1, 1]) f(s);
    };
  const tube = (k, pts, r, c, n) => two((s) => at(TU(k + s, pts.map(([x, y, z]) => [x * s, y, z]), r, n || 40, 8), c, [0, 0, 0], 1, [0, 0, 0], 0));
  // 앞다리와 뒷다리
  tube('leg', [[.5, .42, .42], [.56, .32, .5], [.54, .18, .5], [.5, .06, .47], [.55, 0, .54]], .05, Q, 20);
  two((s) => {
    at(S(), G, [s * .55, .02, .54], [.07, .05, .07]);
    at(LE(), G, [s * .545, .22, .545], [.055, .2, .05], [.25, 0, 0]);
    at(C(.7, 1), Q, [s * .44, .16, -.36], [.05, .4, .05], [-.12, 0, s * .05]);
  });
  // 앉는 자리: 테두리, 금 장식, 도톰한 방석
  at(RB(1.06, .15, .92, .06), Q, [0, .4, .05]);
  at(RB(1.08, .03, .94, .01), G, [0, .475, .05], U0, U0, 0);
  at(RB(.98, .23, .88, .1), W, [0, .6, .09], U0, U0, .1);
  at(RB(1, .025, .9, .012), '#e9e0cf', [0, .575, .09], U0, U0, 0);
  at(S(), G, [0, .37, .53], [.085, .07, .04]);
  for (let i = 0; i < 5; i++) at(LE(), i % 2 ? G : D, [0, .36, .53], [.045, .13, .05], [.25, 0, (i - 2) * .62 + Math.PI]);
  two((s) => {
    at(TO(.24, 4.4), G, [s * .17, .375, .53], [.06, .05, .06], [0, 0, s > 0 ? .4 : 2.3], 0);
    at(TO(.24, 4.4), G, [s * .29, .39, .52], [.045, .04, .06], [0, 0, s > 0 ? 3.4 : 5.4], 0);
    at(LE(), G, [s * .33, .4, .52], [.035, .12, .05], [.2, 0, -s * 1.5]);
  });
  // 등받이: 누빔, 옆날개, 금 테
  at(RB(.78, 1.1, .12, .05), W, [0, 1.2, -.36], U0, [-.12, 0, 0], .08);
  at(TUFT(), W, [0, .66, -.26], 1, [-.12, 0, 0], .04);
  for (let a = -3; a <= 6; a++) {
    for (let b = -6; b <= 3; b++) {
      const u = (a + b) / 4, t = (a - b) / 7;
      if (Math.abs(u) > .86 || t < .2 || t > .95) continue;
      const w = mix(.335, .45, Math.pow(t, .8)), y = t * 1.14 + .09 * (1 - u * u) * t ** 3, z = .05 * (1 - u * u) + .004;
      at(SS(), '#efe6d4', [u * w, .66 + y * .993 + z * .12, -.26 + z * .993 - y * .1197], .017, U0, 0);
    }
  }
  two((s) => {
    at(S(), W, [s * .45, 1.22, -.2], [.1, .52, .17], [-.12, s * .15, -s * .16], .12);
  });
  const B = [
    [.42, .66, -.2],
    [.44, .95, -.2],
    [.475, 1.25, -.24],
    [.535, 1.55, -.28],
    [.575, 1.76, -.32],
    [.52, 1.885, -.35],
    [.41, 1.86, -.36],
    [.3, 1.875, -.37],
    [.17, 1.95, -.385],
    [0, 1.985, -.39],
  ];
  tube('fr', B, .052, Q, 60);
  tube('fg', B.map(([x, y, z]) => [x * .93, y - .012 * (y > 1.8 ? 1.6 : 0), z + .045]), .016, G, 60);
  two((s) => {
    at(TO(.3, 5), G, [s * .525, 1.8, -.27], [.07, .07, .07], [0, 0, s > 0 ? -1 : 1], 0);
    at(S(), G, [s * .525, 1.8, -.27], .03, U0, 0);
    at(LE(), G, [s * .55, 1.45, -.225], [.045, .2, .06], [.1, 0, s * .12]);
    at(LE(), D, [s * .47, 1.05, -.17], [.035, .15, .05], [.1, 0, -s * .05]);
  });
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * .36;
    at(LE(), i % 2 ? D : G, [Math.sin(a) * .03, 1.93, -.345], [.05, .24 - .02 * Math.abs(i - 4), .07], [.05, 0, -a]);
  }
  at(S(), '#fff3cf', [0, 1.965, -.3], [.045, .05, .035], U0, 0);
  two((s) => {
    at(TO(.26, 4.7), G, [s * .2, 1.97, -.34], [.07, .06, .07], [0, 0, s > 0 ? -.3 : 3.4], 0);
    at(TO(.26, 4.7), G, [s * .315, 1.92, -.335], [.05, .045, .06], [0, 0, s > 0 ? 2.6 : .5], 0);
    at(LE(), G, [s * .36, 1.91, -.335], [.035, .14, .05], [.1, 0, -s * 1.75]);
  });
  // 둥글게 말린 팔걸이와 앞의 장미 장식
  two((s) => {
    at(RB(.17, .42, .74, .06), W, [s * .53, .8, .07], U0, U0, .12);
    at(C(), W, [s * .56, 1.02, .05], [.125, .76, .125], [1.571, 0, 0], .06);
    at(S(), W, [s * .56, 1.02, -.33], [.125, .125, .06]);
    at(C(), Q, [s * .56, 1.02, .43], [.135, .05, .135], [1.571, 0, 0], 0);
    at(TO(.16), G, [s * .56, 1.02, .455], [.118, .118, .12], U0, 0);
    for (let i = 0; i < 7; i++) at(S(), i % 2 ? G : D, [s * .56 + Math.cos(i * .898) * .06, 1.02 + Math.sin(i * .898) * .06, .465], [.035, .035, .02], U0, 0);
    at(S(), '#fff3cf', [s * .56, 1.02, .475], [.034, .034, .025], U0, 0);
  });
  tube('arm', [[.61, .93, .45], [.655, .82, .46], [.6, .66, .47], [.545, .54, .48], [.55, .42, .49]], .036, Q, 24);
  two((s) => {
    at(LE(), G, [s * .635, .72, .485], [.04, .2, .06], [.12, 0, s * .2]);
    at(LE(), D, [s * .6, .74, .49], [.035, .15, .05], [.12, 0, Math.PI - s * .2]);
  });
  o.fine = 1;
  return o;
};
// ── 집 ──
// 겹겹이 얹은 기와
const roof = (d, h, w, y, z, c, n = 5, k = 1) => {
  const a = Math.atan2(h, d / 2), L = Math.hypot(h, d / 2), o = [];
  for (const q of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const t = (i + .45) / n;
      o.push([
        RB(w + .12 - .004 * i, .09 * k, L / n * 1.32, .035 * k),
        i % 2 ? c : lerpC(c, '#ffffff', .13),
        [0, y + h * t + .07 * k, z + q * (d / 2) * (1 - t) + q * .05 * k],
        U0,
        [q * (a - .1), 0, 0],
        .1,
      ]);
      if (!i) {
        for (let j = 0; j < 9; j++) {
          o.push([
            SS(),
            lerpC(c, '#ffffff', j % 2 ? .06 : .2),
            [(j - 4) * (w + .02) / 9, y + .02 * k, z + q * (d / 2 + .09 * k)],
            [(w + .02) / 18, .075 * k, .09 * k],
            [q * .4, 0, 0],
          ]);
        }
      }
    }
  }
  o.push(
    [C(), lerpC(c, '#5a2a2a', .16), [0, y + h + .1 * k, z], [.075 * k, w + .18 * k, .075 * k], [0, 0, 1.571]],
    [S(), lerpC(c, '#5a2a2a', .16), [-(w / 2 + .09 * k), y + h + .1 * k, z], .09 * k],
    [S(), lerpC(c, '#5a2a2a', .16), [w / 2 + .09 * k, y + h + .1 * k, z], .09 * k],
  );
  return o;
};
// 둥근 지붕의 겹기와, 널문, 창틀
const cap = (R, h, y, c, n = 4) => [
  ...Array.from({ length: n }, (_, i) => {
    const a = 1 - i / n, b = Math.max(.001, 1 - (i + 1.25) / n);
    return [
      C(+b.toFixed(2) / a > 0 ? +(b / a).toFixed(2) : .01, 1),
      i % 2 ? lerpC(c, '#ffffff', .14) : c,
      [0, y + h * (i + .6) / n, 0],
      [R * a * (i ? 1.07 : 1), h / n * 1.25, R * a * (i ? 1.07 : 1)],
      U0,
      .12,
    ];
  }),
  ...Array.from(
    { length: 14 },
    (
      _,
      i,
    ) => [SS(), i % 2 ? lerpC(c, '#ffffff', .2) : c, [Math.sin(i * .4488) * R * .98, y + .0, Math.cos(i * .4488) * R * .98], [R * .23, .07, R * .12], [0, i * .4488, 0]],
  ),
];
const door = (w, h, y, z, rx = 0) =>
  [
    [RB(w + .12, h + .08, .1, .05), '#8a5a3a', [0, y + .02, z], U0, [rx, 0, 0]],
    ...[-1, 0, 1].map((i) => [RB(w / 3 + .01, h - .04, .09, .03), i ? '#a86f48' : '#b87d54', [i * w / 3, y, z + .03], U0, [rx, 0, 0]]),
    ...[-.28, .28].map((k) => [RB(w - .03, .045, .03, .012), '#6b4735', [0, y + h * k, z + .085 - k * h * rx * -1], U0, [rx, 0, 0]]),
    [SS(), '#ffd66b', [w * .33, y - .02, z + .09], .032, , 0],
  ].map((q) => q.map((v) => v === undefined ? U0 : v));
export const shell = (
  c,
) => [...[0, 1, 2, 3, 4].map((i) => [LE(), i % 2 ? c : lerpC(c, '#fff', .4), [0, .05, .05], [.055, .2, .09], [.9, (i - 2) * .42 + 3.14, 0]]), [
  SS(),
  c,
  [0, .06, .05],
  [.06, .04, .04],
]];
export const SHELLS = { pinkshell: ['분홍 조개', '#ffa9b8'], goldshell: ['노란 조개', '#ffd77a'], blueshell: ['푸른 조개', '#9fd0ee'] };
export const grass = (c) =>
  [0, 1, 2, 3, 4].map((i) => [LE(), i % 2 ? c : lerpC(c, '#ffffff', .18), [(i - 2) * .035, -.02, 0], [.05, mix(.1, .17, (i % 3) / 2), .08], [.25, i * 1.3, 0]]);
// 돌: 0 조약돌, 1 둥근 바위, 2 큰 바위
export const rock = (k, c = '#c9ccd2') =>
  k === 2
    ? [
      [S(), c, [0, .15, 0], [.36, .27, .3], [0, .3, .08]],
      [S(), lerpC(c, '#ffffff', .2), [-.13, .3, .03], [.2, .14, .17]],
      [S(), lerpC(c, '#4a4458', .12), [.3, .08, .12], [.17, .14, .15]],
      [S(), lerpC(c, '#ffffff', .1), [-.27, .06, .17], [.13, .1, .11]],
    ]
    : k
    ? [
      [S(), c, [0, .1, 0], [.26, .19, .22], [0, .4, .06]],
      [S(), lerpC(c, '#ffffff', .2), [-.07, .2, .03], [.14, .09, .12]],
      [S(), lerpC(c, '#4a4458', .1), [.21, .05, .1], [.12, .09, .1]],
    ]
    : [[S(), c, [0, .05, 0], [.2, .13, .16]], [S(), lerpC(c, '#ffffff', .35), [.2, .03, .08], [.11, .08, .09]]];

// ── 장식 ──
export const MAIN = {
  bench: ['#c98a55', '#d99c66'],
  lamp: ['#5b5470'],
  picnic: ['#f08b8b', '#f7b3ad'],
  fire: ['#b9b5b2', '#cfcac5'],
  well: ['#d98a62'],
  pond: ['#cfd2d6', '#b8bcc2'],
  arch: ['#ff9fc0', '#fff0f4', '#f97d9d'],
  swing: ['#f2b84b'],
  fountain: ['#dcd6e6', '#ece7f3', '#f3eff9', '#cfc7de'],
  windmill: ['#e27a5f'],
  bell: ['#7a5bb0'],
  greenhouse: ['#d8a98a', '#e6bfa2', '#c9957a'],
  snowman: ['#e0525e'],
  hive: ['#ffd25e', '#f7bd3c'],
  sheaf: ['#c1673f'],
  harp: ['#e0a653', '#d99c4f', '#c98a3a'],
  ark: ['#c1673f'],
  jars: ['#cf8156', '#e2a06c'],
  flourjar: ['#c79a63', '#8aa25a', '#6f8746'],
  scroll: ['#a86f48', '#8a5f42'],
  dyecloth: ['#8a4fc0', '#4a86e8', '#e0525e'],
  tea: ['#c6b0f2'],
};
export const DECO = {
  bench: {
    name: '나무 벤치',
    w: 2,
    sit: 1,
    p: () => [
      [RB(1.5, .1, .5, .04), '#c98a55', [0, .42, .02]],
      ...[.6, .82].map((y) => [RB(1.5, .15, .07, .03), '#d99c66', [0, y, -.24], , [-.12, 0, 0]]),
      ...[-.6, .6].flatMap((x) => [[RB(.1, .44, .44, .04), '#8a5f42', [x, .21, 0]], [RB(.09, .6, .08, .03), '#8a5f42', [x, .65, -.28], , [-.12, 0, 0]]]),
    ],
  },
  lamp: {
    name: '가로등',
    w: 1,
    glow: 1.62,
    p: () => [
      [C(.7, 1), '#5b5470', [0, .08, 0], [.17, .16, .17]],
      [C(), '#5b5470', [0, .75, 0], [.045, 1.4, .045]],
      [S(), '#ffeeb0', [0, 1.62, 0], [.19, .21, .19], , 0],
      [CO(), '#5b5470', [0, 1.86, 0], [.25, .17, .25]],
      [SS(), '#5b5470', [0, 1.97, 0], .045],
    ],
  },
  picnic: {
    name: '소풍 자리',
    w: 2,
    sit: 1,
    p: () => [
      [RB(1.7, .05, 1.4, .02), '#fff5e6', [0, .03, 0]],
      ...[-.6, -.2, .2, .6].map((x) => [RB(.18, .055, 1.41, .02), '#f08b8b', [x, .034, 0]]),
      ...[-.45, 0, .45].map((z) => [RB(1.71, .054, .16, .02), '#f7b3ad', [0, .035, z]]),
      [RB(.5, .26, .36, .09), '#c99a5f', [-.4, .2, -.25]],
      [TO(.12, Math.PI), '#a87a45', [-.4, .32, -.25], [.2, .22, .2]],
      ...fruit('grape', .13, [-.5, .27, -.2]),
      ...fruit('berry', .15, [-.3, .27, -.24]),
      [C(), '#fff', [.35, .08, .2], [.2, .03, .2]],
      [C(.9, 1), '#f6c56f', [.35, .13, .2], [.15, .1, .15]],
      [SS(), '#ee3f4d', [.35, .2, .2], .05],
    ],
  },
  fire: {
    name: '모닥불',
    w: 1,
    glow: .4,
    smoke: 1,
    p: () => [
      ...Array.from({ length: 8 }, (_, i) => [S(), i % 2 ? '#b9b5b2' : '#cfcac5', [Math.cos(i * .785) * .4, .07, Math.sin(i * .785) * .4], [.13, .1, .13]]),
      ...[0, 1, 2].map((i) => [C(), '#8a5f42', [0, .14, 0], [.065, .6, .065], [1.2, i * 1.047, 0]]),
      [LE(), '#ff8a2b', [0, .12, 0], [.2, .62, .3]],
      [LE(), '#ffc53d', [.04, .12, .07], [.14, .44, .25], [0, .6, 0]],
      [LE(), '#fff0a8', [0, .12, .12], [.08, .28, .18]],
    ],
  },
  topiary: {
    name: '양 모양 나무',
    w: 1,
    p: (l) => [
      [RB(.62, .3, .5, .07), '#e9a27a', [0, .15, 0]],
      ...Array.from({ length: 12 }, (_, i) => {
        const a = i * 2.4;
        return [S(), i % 2 ? l : lerpC(l, '#ffffff', .16), [Math.cos(a) * .24, .55 + i * .028, Math.sin(a) * .2], .2];
      }),
      [S(), l, [0, 1.02, .2], [.23, .22, .2], , .3],
      [S(), lerpC(l, '#ffffff', .2), [0, 1.2, .12], [.2, .12, .16]],
      [S(), l, [-.27, 1.04, .16], [.11, .06, .07], [0, 0, .4]],
      [S(), l, [.27, 1.04, .16], [.11, .06, .07], [0, 0, -.4]],
      ...face(.4, 1.02, .08, .8),
    ],
  },
  well: {
    name: '우물',
    w: 2,
    p: () => [
      ...Array.from({ length: 30 }, (_, i) => {
        const l = Math.floor(i / 10), a = (i + l * .5) * .628;
        return [RB(.36, .24, .24, .07), ['#d8d2cb', '#c4bdb6', '#e6e1da'][i % 3], [Math.cos(a) * .56, .13 + l * .2, Math.sin(a) * .56], , [0, 1.571 - a, 0]];
      }),
      [C(), '#6fcbe4', [0, .42, 0], [.5, .04, .5], , 0],
      ...[-.62, .62].map((x) => [RB(.11, 1.5, .11, .03), '#a06d4a', [x, 1.05, 0]]),
      [C(), '#8a5f42', [0, 1.5, 0], [.05, 1.3, .05], [0, 0, 1.571]],
      [C(), '#efe1c3', [.12, 1.2, 0], [.015, .6, .015]],
      [C(1, .8), '#c98a55', [.12, .86, 0], [.14, .22, .14]],
      [PR(1.05, .46, 1.45), '#e8d3b4', [0, 1.76, 0], 1, [0, 1.571, 0], .2],
      ...roof(1.25, .54, 1.6, 1.76, 0, '#d98a62', 4, .6),
      [TO(.16), '#8a5f42', [-.72, 1.5, 0], [.1, .1, .1], [0, 1.571, 0]],
      [TO(.2), '#efe1c3', [.12, 1.5, 0], [.07, .07, .13], [0, 1.571, 0]],
      [TO(.09, Math.PI), '#7d8290', [.12, .95, 0], [.12, .14, .12]],
      [TO(.12), '#8a5f42', [.12, .86, 0], [.134, .134, .14], [1.571, 0, 0], 0],
    ],
  },
  pond: {
    name: '연못',
    w: 2,
    flat: 1,
    p: () => [
      ...Array.from({ length: 14 }, (_, i) => {
        const a = i * .449;
        return [S(), i % 3 ? '#cfd2d6' : '#b8bcc2', [Math.cos(a) * .86, .05, Math.sin(a) * .72], [.2, .13, .17], [0, a, 0]];
      }),
      [C(), '#6fcbe4', [0, .05, 0], [.84, .06, .7], , 0],
      [C(), '#a8e6f2', [-.15, .085, -.1], [.42, .01, .26], , 0],
      [C(), '#6fbf5a', [.36, .1, .25], [.17, .02, .15]],
      [C(), '#7fcb68', [.1, .1, .42], [.12, .02, .11]],
      ...[0, 1, 2, 3, 4].map((i) => [LE(), '#ffb3cd', [.36, .1, .25], [.05, .15, .08], [.6, i * 1.257, 0]]),
    ],
  },
  arch: {
    name: '꽃 아치',
    w: 2,
    pass: 1,
    p: () => [
      ...[-.72, .72].flatMap((x) => [[C(), '#fff', [x, .75, -.12], [.045, 1.5, .045]], [C(), '#fff', [x, .75, .12], [.045, 1.5, .045]]]),
      [TO(.06, Math.PI), '#fff', [0, 1.45, -.12], .72],
      [TO(.06, Math.PI), '#fff', [0, 1.45, .12], .72],
      ...Array.from({ length: 22 }, (_, i) => {
        const t = i / 21 * Math.PI * 1.7 - .55,
          x = t < 0 ? .72 : t > Math.PI ? -.72 : Math.cos(t) * .74,
          y = t < 0 ? 1.45 + t * 2.2 : t > Math.PI ? 1.45 - (t - Math.PI) * 2.2 : 1.45 + Math.sin(t) * .74;
        return [S(), ['#6fbf5a', '#ff9fc0', '#7fcb68', '#fff0f4', '#6fbf5a', '#f97d9d'][i % 6], [x, y, (i % 3 - 1) * .13], i % 2 ? .12 : .15];
      }),
    ],
  },
  swing: {
    name: '그네',
    w: 2,
    sit: 1,
    p: () => [
      ...[-.75, .75].flatMap((x) => [[C(), '#c98a55', [x, .95, -.3], [.05, 2, .05], [.3, 0, 0]], [C(), '#c98a55', [x, .95, .3], [.05, 2, .05], [-.3, 0, 0]]]),
      [C(), '#b9794f', [0, 1.86, 0], [.055, 1.7, .055], [0, 0, 1.571]],
      [C(), '#efe1c3', [-.35, 1.2, 0], [.018, 1.35, .018]],
      [C(), '#efe1c3', [.35, 1.2, 0], [.018, 1.35, .018]],
      [RB(.86, .08, .36, .03), '#f2b84b', [0, .52, 0]],
    ],
  },
  fountain: {
    name: '분수',
    w: 2,
    water: 1.5,
    p: () => [
      [C(1, 1.05), '#dcd6e6', [0, .16, 0], [.85, .32, .85]],
      [C(), '#7fd4ea', [0, .3, 0], [.74, .06, .74], , 0],
      [C(.7, 1), '#ece7f3', [0, .6, 0], [.13, .7, .13]],
      [C(1, .5), '#dcd6e6', [0, .98, 0], [.42, .14, .42]],
      [C(), '#9be2f2', [0, 1.05, 0], [.36, .03, .36], , 0],
      [S(), '#ece7f3', [0, 1.2, 0], [.11, .16, .11]],
      [TO(.06), '#f3eff9', [0, .33, 0], [.8, .8, .9], [1.571, 0, 0]],
      [TO(.07), '#f3eff9', [0, 1.05, 0], [.4, .4, .45], [1.571, 0, 0]],
      [TO(.2), '#f3eff9', [0, .42, 0], [.13, .13, .2], [1.571, 0, 0]],
      ...Array.from({ length: 12 }, (_, i) => [S(), '#cfc7de', [Math.sin(i * .5236) * .87, .15, Math.cos(i * .5236) * .87], [.07, .1, .04], [0, i * .5236, 0]]),
      ...Array.from(
        { length: 6 },
        (
          _,
          i,
        ) => [
          S(),
          '#c8f0fa',
          [Math.sin(i * 1.047) * .41, .78, Math.cos(i * 1.047) * .41],
          [.018, .26, .018],
          [.06 * Math.cos(i * 1.047), 0, -.06 * Math.sin(i * 1.047)],
          0,
        ],
      ),
    ],
  },
  windmill: {
    name: '풍차',
    w: 2,
    spin: [0, 2.12, .62],
    p: () => [
      [C(.62, 1), '#fff1dc', [0, 1.05, 0], [.78, 2.1, .78], , .12],
      [C(.95, 1), '#c9b9a6', [0, .12, 0], [.86, .24, .86]],
      ...cap(.72, .86, 2.08, '#e27a5f'),
      [S(), '#ffd66b', [0, 2.98, 0], .05],
      ...door(.36, .62, .53, .75, -.14),
      [RB(.36, .38, .06, .03), '#ffffff', [0, 1.5, .605], , [-.14, 0, 0]],
      [RB(.28, .3, .08, .03), '#ffe9a6', [0, 1.5, .61], , [-.14, 0, 0]],
      [RB(.03, .3, .09, .01), '#fff', [0, 1.5, .615], , [-.14, 0, 0]],
      [RB(.28, .03, .09, .01), '#fff', [0, 1.5, .615], , [-.14, 0, 0]],
      ...Array.from(
        { length: 16 },
        (_, i) => [RB(.27, .17, .1, .05), i % 2 ? '#d8c8b6' : '#bfae9b', [Math.sin(i * .3927 + .2) * .85, .12, Math.cos(i * .3927 + .2) * .85], , [0, i * .3927 + .2, 0]],
      ),
      ...[[.5, 1.1], [-.4, 1.75], [-.55, .7], [.35, 1.9]].map((
        [a, y],
        i,
      ) => [RB(.17, .09, .05, .03), '#e9d3b4', [Math.sin(a) * (.8 - .142 * y), y, Math.cos(a) * (.8 - .142 * y)], , [-.14, a, 0, 'YXZ']]),
    ],
    fan: () => [
      [SS(), '#8a5f42', [0, 0, 0], .1],
      ...[0, 1, 2, 3].flatMap((i) => {
        const a = i * 1.571;
        return [
          [RB(.06, 1.15, .05, .02), '#8a5f42', [Math.sin(a) * .55, Math.cos(a) * .55, 0], , [0, 0, -a]],
          [RB(.26, .82, .03, .01), '#fff', [Math.sin(a) * .68 + Math.cos(a) * .13, Math.cos(a) * .68 - Math.sin(a) * .13, 0], , [0, 0, -a]],
        ];
      }),
    ],
  },
  bell: {
    name: '종탑',
    w: 2,
    ring: 1,
    p: () => [
      [RB(1.2, 1.5, 1.2, .08), '#fff6ea', [0, .8, 0], , , .1],
      [RB(1.34, .2, 1.34, .06), '#c9b9a6', [0, .1, 0]],
      ...door(.46, .8, .6, .6),
      ...[-1, 1].map((k) => [RB(.24, .4, .05, .025), '#ffe9a6', [k * .605, .95, 0], , [0, 1.571, 0], 0]),
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => [RB(.14, 1.42, .14, .04), '#e6d6bf', [x * .55, .85, z * .55]])),
      [RB(1.3, .1, 1.3, .04), '#e6d6bf', [0, 1.55, 0]],
      ...[-.45, .45].flatMap((x) => [-.45, .45].map((z) => [RB(.14, .75, .14, .03), '#fff6ea', [x, 1.9, z]])),
      [LA('bell', [[0, .02], [.36, 0], [.35, .03], [.26, .12], [.22, .3], [.16, .48], [0, .5]]), '#ffc93d', [0, 1.65, 0], 1],
      [RB(1.35, .12, 1.35, .05), '#e9dfd2', [0, 2.3, 0]],
      ...cap(.94, 1.08, 2.36, '#7a5bb0', 5),
      [RB(.07, .5, .07, .02), '#fff', [0, 3.55, 0]],
      [RB(.3, .07, .07, .02), '#fff', [0, 3.62, 0]],
    ],
  },
  greenhouse: {
    name: '유리 온실',
    w: 2,
    p: () => [
      [RB(1.8, .3, 1.5, .05), '#d8a98a', [0, .15, 0]],
      [RB(1.66, 1, 1.36, .05), '#d3f0ec', [0, .8, 0], , , 0],
      [PR(1.6, .6, 1.7), '#bfe7e6', [0, 1.3, 0], 1, [0, 1.571, 0], .05],
      ...[-.83, -.28, .28, .83].map((x) => [RB(.06, 1.05, 1.42, .02), '#fff', [x, .8, 0]]),
      [RB(1.72, .06, 1.42, .02), '#fff', [0, 1.3, 0]],
      ...[-1, 1].flatMap((k) => [-.55, 0, .55].map((x) => [RB(.04, .05, 1.02, .015), '#fff', [x, 1.63, k * .41], , [k * .64, 0, 0], 0])),
      ...Array.from({ length: 7 }, (_, i) => [RB(.24, .1, .05, .025), i % 2 ? '#e6bfa2' : '#c9957a', [(i - 3) * .255, i % 2 ? .1 : .2, .74]]),
      [RB(1.8, .07, .07, .02), '#fff', [0, 1.92, 0]],
      ...[-.55, 0, .55].flatMap((
        x,
        i,
      ) => [
        [S(), '#69b04f', [x, .6, .7], [.2, .22, .1]],
        [SS(), ['#ff8fa8', '#ffd23f', '#9a5fd6'][i], [x - .06, .7, .79], .06, , 0],
        [SS(), ['#ff8fa8', '#ffd23f', '#9a5fd6'][i], [x + .08, .6, .79], .055, , 0],
      ]),
    ],
  },
  snowman: {
    name: '눈사람',
    w: 1,
    p: () => [
      [S(), '#f7fbff', [0, .38, 0], [.42, .4, .42]],
      [S(), '#f7fbff', [0, .98, 0], .31],
      [CO(), '#ff8a2b', [0, .97, .36], [.04, .2, .04], [1.57, 0, 0]],
      [TO(.3), '#e0525e', [0, .72, 0], [.24, .24, .3], [1.57, 0, 0]],
      [C(), '#4b4460', [0, 1.28, 0], [.3, .03, .3]],
      [C(), '#4b4460', [0, 1.42, 0], [.19, .28, .19]],
      ...face(.29, 1.03, .1, 1),
    ],
  },
  hive: {
    name: '꿀벌 집',
    w: 1,
    p: () => [
      [C(), '#a06d4a', [0, .2, 0], [.24, .4, .24]],
      ...[0, 1, 2, 3].map((i) => [S(), i % 2 ? '#ffd25e' : '#f7bd3c', [0, .52 + i * .17, 0], [.34 - .05 * i, .13, .34 - .05 * i]]),
      [SS(), '#7a4f2a', [0, .6, .32], [.08, .09, .04], , 0],
    ],
  },
  sheaf: { name: '곡식 단', w: 1, p: () => [...sheaf(.62, [0, 0, 0]), ...sheaf(.42, [.34, 0, .18], [0, 0, -.12])] },
  harp: {
    name: '수금',
    w: 1,
    p: () => [
      [RB(.62, .16, .42, .05), '#8a5f42', [0, .1, 0]],
      [RB(.5, .26, .2, .08), '#d99c4f', [0, .3, 0]],
      [TO(.16, Math.PI), '#e0a653', [0, 1.02, 0], [.4, .42, .5], [0, 0, -.12]],
      [RB(.13, .78, .14, .06), '#e0a653', [-.38, .7, 0], , [0, 0, .05]],
      [RB(.13, .78, .14, .06), '#e0a653', [.38, .62, 0], , [0, 0, -.05]],
      [RB(.78, .08, .1, .03), '#c98a3a', [0, 1.02, 0]],
      ...[-.2, -.1, 0, .1, .2].map((x) => [C(), '#fff6dc', [x, .7, .03], [.011, .62, .011], , 0]),
      [SS(), '#fff3c4', [0, .32, .11], [.06, .06, .02], , 0],
    ],
  },
  ark: {
    name: '작은 방주',
    w: 2,
    p: () => [
      [S(), '#b9794f', [0, .36, 0], [.95, .4, .5]],
      [RB(1.7, .14, .86, .06), '#d99c66', [0, .52, 0]],
      [RB(1.05, .46, .58, .07), '#f0cf9a', [0, .8, 0]],
      [PR(.72, .3, 1.08), '#e8d3b4', [0, 1.02, 0], 1, [0, 1.571, 0], .2],
      ...roof(.84, .36, 1.16, 1.02, 0, '#c1673f', 4, .5),
      ...[-.3, 0, .3].flatMap((x) => [[RB(.2, .22, .04, .03), '#fff1dc', [x, .82, .285]], [RB(.14, .16, .05, .03), '#7a4f3d', [x, .82, .29]]]),
      [TO(.07), '#a4683f', [0, .4, 0], [.93, .49, .9], [1.571, 0, 0], 0],
      [TO(.07), '#a4683f', [0, .27, 0], [.9, .47, .9], [1.571, 0, 0], 0],
      ...bird([.62, .72, .1], '#ffffff'),
      ...[-.7, -.35, 0, .35, .7].map((x) => [RB(.03, .32, .03, .01), '#9a6b4a', [x, .38, .47 - .12 * Math.abs(x)]]),
    ],
  },
  jars: {
    name: '물동이',
    w: 1,
    p: () => [
      [LA('pot', [[0, 0], [.2, 0], [.34, .2], [.36, .42], [.22, .66], [.14, .74], [.14, .84], [.2, .9], [0, .9]]), '#cf8156', [-.12, 0, -.05], .95],
      [C(), '#fff1dc', [-.12, .38, -.05], [.35, .07, .35], , 0],
      [LA('pot', []), '#e2a06c', [.27, 0, .2], .55],
      [C(), '#6fcbe4', [-.12, .86, -.05], [.13, .02, .13], , 0],
    ],
  },
  flourjar: {
    name: '가루 통과 기름병',
    w: 1,
    p: () => [
      [LA('tub', [[0, 0], [.3, 0], [.36, .3], [.32, .58], [0, .58]]), '#c79a63', [-.12, 0, -.04], 1],
      [S(), '#fffaf0', [-.12, .57, -.04], [.29, .12, .29], , .05],
      [LA('cruse', [[0, 0], [.15, 0], [.22, .16], [.17, .34], [.07, .46], [.07, .58], [.1, .62], [0, .62]]), '#8aa25a', [.3, 0, .14], 1],
      [TO(.2), '#6f8746', [.42, .42, .14], [.08, .1, .1]],
    ],
  },
  scroll: {
    name: '두루마리',
    w: 1,
    p: () => [
      [RB(.74, .1, .6, .04), '#a86f48', [0, .44, 0], , [.25, 0, 0]],
      [RB(.12, .42, .12, .03), '#8a5f42', [0, .22, -.02]],
      [RB(.5, .08, .42, .03), '#8a5f42', [0, .05, 0]],
      [RB(.5, .03, .44, .01), '#fff3d6', [0, .52, .01], , [.25, 0, 0], 0],
      ...[-.28, .28].map((x) => [C(), '#f7e3b4', [x, .55, .01], [.07, .5, .07], [1.82, 0, 0]]),
      ...[-.14, -.05, .04, .13].map((z, i) => [RB(i % 2 ? .3 : .38, .012, .026, .004), '#8d7458', [i % 2 ? -.03 : 0, .545 - z * .25, z + .01], , [.25, 0, 0], 0]),
    ],
  },
  dyecloth: {
    name: '물들인 옷감',
    w: 2,
    p: () => [
      ...[-.8, .8].map((x) => [C(.8, 1), '#a06d4a', [x, .72, 0], [.05, 1.44, .05]]),
      [C(), '#efe1c3', [0, 1.36, 0], [.018, 1.6, .018], [0, 0, 1.571]],
      ...[['#8a4fc0', -.48], ['#4a86e8', 0], ['#e0525e', .48]].flatMap((
        [c, x],
      ) => [
        [RB(.42, .92, .05, .02), c, [x, .9, 0], , , .3],
        [RB(.42, .06, .09, .02), lerpC(c, '#ffffff', .3), [x, 1.36, 0]],
        [RB(.42, .05, .055, .02), '#ffe08a', [x, .52, 0], , , 0],
      ]),
    ],
  },
  tea: {
    name: '차 마시는 자리',
    w: 2,
    sit: 1,
    p: () => [
      [C(), '#fff', [0, .58, 0], [.5, .06, .5]],
      [C(), '#e9e2f2', [0, .3, 0], [.06, .56, .06]],
      [C(1, 1.2), '#e9e2f2', [0, .04, 0], [.25, .06, .25]],
      ...[-.75, .75].flatMap((x) => [[C(), '#c6b0f2', [x, .34, .05], [.23, .09, .23]], [C(), '#fff', [x, .17, .05], [.04, .32, .04]]]),
      [S(), '#ffb4c8', [-.08, .72, 0], [.14, .12, .14]],
      [C(.7, 1), '#fff', [.22, .66, .14], [.07, .09, .07]],
      [C(.7, 1), '#fff', [-.26, .66, .2], [.07, .09, .07]],
    ],
  },
};

// ── 그림을 본으로 만든 소품 ──
const N_ = (n, f) => Array.from({ length: n }, (_, i) => f(i)),
  at_ = (ps, [x, y, z], s = 1) =>
    ps.map(([g, c, p = [0, 0, 0], k = 1, ...r]) => [g, c, [p[0] * s + x, p[1] * s + y, p[2] * s + z], Array.isArray(k) ? k.map((q) => q * s) : k * s, ...r]);
const WOOD = '#b9804f', WOODL = '#cf9a68', WOODD = '#8f5f3d', ROPE = '#e6d3ab';
// 늘어진 천, 파라솔 한 폭, 바람개비 날개, 뱃전
const STR = () => geo('str', () => new T.ConeGeometry(1, 1, 5, 1)),
  SAG = (w, d, g) =>
    geo(`sag${w}_${d}_${g}`, () => {
      const b = new T.BoxGeometry(w, .035, d, 18, 1, 1), p = b.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = p.getX(i) / (w / 2);
        p.setY(i, p.getY(i) + g * t * t);
      }
      b.computeVertexNormals();
      return b;
    });
const GORE = () => geo('gore', () => new T.SphereGeometry(1, 5, 7, 0, Math.PI / 4, 0, 1.22)),
  FLAG = () =>
    geo('flag', () => {
      const s = new T.Shape();
      s.moveTo(-.5, 0);
      s.lineTo(.5, 0);
      s.lineTo(0, -1);
      s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: false });
      g.translate(0, 0, -.07);
      return g;
    });
const VANE = (k) =>
  geo('vane' + k, () => {
    const s = new T.Shape();
    if (k) {
      s.moveTo(0, 0);
      s.lineTo(.27, .36);
      s.quadraticCurveTo(.3, .12, 0, 0);
    } else {
      s.moveTo(0, 0);
      s.lineTo(0, .52);
      s.quadraticCurveTo(.2, .5, .27, .36);
      s.closePath();
    }
    const g = new T.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.max(0, p.getX(i)) * (k ? .62 : .42));
    g.computeVertexNormals();
    return g;
  });
const HULL = (k, f = 1) => geo('hull' + k, () => {
  const n = 26, m = 12, P = [], I = [], ao = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n * 2 - 1,
      w = .47 * f * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), .62),
      top = .44 + .2 * u * u,
      d = (.42 - .3 * Math.pow(Math.abs(u), 3)) * f;
    for (let j = 0; j <= m; j++) {
      const a = j / m * Math.PI;
      P.push(u * .98 * (k ? .95 : 1), top - d * Math.pow(Math.sin(a), .75), Math.cos(a) * w);
      const q = Math.abs(j / m - .5) * 2 * 4;
      ao.push(1.05 - .22 * Math.exp(-Math.pow((q - Math.round(q)) * 7, 2)));
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * (m + 1) + j, b = a + m + 1;
      k ? I.push(a, b, a + 1, b, b + 1, a + 1) : I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('ao', new T.BufferAttribute(new Float32Array(ao), 1));
  g.setIndex(new T.BufferAttribute(new Uint32Array(I), 1));
  g.computeVertexNormals();
  return g;
});
const gun = (u, s) => [u * .98, .45 + .2 * u * u, s * .47 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), .62)];
const shroom = (
  x,
  y,
  z,
  s,
  c,
) => [
  [C(.8, 1), '#fff3df', [x, y + .09 * s, z], [.06 * s, .2 * s, .06 * s]],
  [HS(), c, [x, y + .17 * s, z], [.15 * s, .12 * s, .15 * s]],
  ...N_(4, (i) => [SS(), '#fff', [x + Math.cos(i * 1.7 + .6) * .09 * s, y + (.24 + .02 * (i % 2)) * s, z + Math.sin(i * 1.7 + .6) * .09 * s], .025 * s, , 0]),
];
const vine = (pts, r = .12, c = ['#6fae4f', '#8cc764']) =>
  pts.map(([x, y, z], i) => [LE(), c[i % 2], [x, y, z], [r * .95, r * 1.6, r], [.45 + i % 3 * .35, i * 2.4, 0, 'YXZ']]);
Object.assign(MAIN, {
  parasol: ['#ee6a6a'],
  hammock: ['#6f9bd8'],
  flowercart: ['#b9804f', '#cf9a68'],
  birdhouse: ['#e08a63'],
  scarecrow: ['#5f8fc4'],
  rowboat: ['#b97b4b', '#d79b66'],
  pergola: ['#b9804f', '#cf9a68'],
  millstone: ['#b3b0ae', '#c6c3c0', '#a19e9c'],
  booth: ['#d9b25f', '#e6c67c', '#d1a95a', '#c79c4c'],
  lighthouse: ['#e25555'],
  loaves: ['#d8a765', '#c08c4c'],
  oillamp: ['#d0713f', '#df8a58'],
  sandcastle: ['#efcf94', '#e4bd7c'],
  pinwheel: ['#ff7f8e', '#ffd23f', '#5cb8e6', '#7ccb6a'],
  stump: ['#a9764c'],
  hay: ['#efc55c', '#e0b04a'],
  mushlamp: ['#f7a04a'],
  bunting: ['#ee5a55', '#ffd23f', '#4aa3de', '#5fb85a', '#f7964a'],
});
Object.assign(DECO, {
  pinwheel: {
    name: '바람개비',
    w: 1,
    spin: [0, 1.12, .1],
    speed: 2.4,
    p: () => [
      rod([0, 0, 0], [0, 1.2, 0], .032, WOODL),
      [S(), '#8fd268', [0, .02, 0], [.16, .05, .16]],
      [SS(), '#fff3df', [0, 1.12, .05], [.04, .04, .07]],
      ...vine([[.06, 0, .05], [-.05, 0, .03], [.0, 0, -.06]], .09),
    ],
    fan: () => [
      ...N_(4, (i) => {
        const c = ['#ff7f8e', '#ffd23f', '#5cb8e6', '#7ccb6a'][i], a = i * 1.571;
        return [[VANE(0), c, [0, 0, 0], 1, [0, 0, a], .08], [VANE(1), lerpC(c, '#ffffff', .3), [0, 0, .02], 1, [0, 0, a], .05]];
      }).flat(),
      [SS(), '#fff', [0, 0, .07], [.055, .055, .04], , 0],
    ],
  },
  stump: {
    name: '통나무 의자',
    w: 1,
    sit: 1,
    p: () => [
      [LA('stp', [[0, 0], [.5, 0], [.42, .06], [.37, .16], [.36, .36], [.38, .43], [.35, .46], [0, .46]]), '#a9764c', [0, 0, 0], 1],
      ...N_(7, (i) => [HS(), '#a9764c', [Math.cos(i * .898 + .3) * .36, .02, Math.sin(i * .898 + .3) * .36], [.2, .16, .09], [0, -i * .898 - .3, 0]]),
      ...N_(8, (i) => [RB(.035, .34, .04, .015), '#8a5c39', [Math.cos(i * .785) * .355, .26, Math.sin(i * .785) * .355], , [0, 1.571 - i * .785, 0]]),
      [C(), '#f0d3a3', [0, .455, 0], [.325, .03, .325], , 0],
      ...[.25, .16, .075].map((r) => [TO(.05), '#cfa268', [0, .47, 0], [r, r, .12], [1.571, 0, 0], 0]),
      ...shroom(.4, 0, .3, 1.15, '#ee5a55'),
      ...vine([[-.38, 0, .3], [-.46, 0, .2], [-.3, 0, .4]], .09),
    ],
  },
  hay: {
    name: '건초 더미',
    w: 2,
    sit: 1,
    p: () =>
      [[-.36, .31, 0, 0], [.36, .31, .04, .5], [0, .88, 0, 1.1]].flatMap((
        [x, y, z, q],
        k,
      ) => [
        [
          LA('hay', [[0, -.42], [.27, -.42], [.33, -.36], [.35, 0], [.33, .36], [.27, .42], [0, .42]]),
          k === 2 ? '#efc55c' : '#e7ba50',
          [x, y, z],
          [1, 1, 1],
          [1.571, 0, 0],
          .06,
        ],
        ...[-.17, .17].map((d) => [TO(.045), '#b9804f', [x, y, z + d], [.35, .35, .5], , 0]),
        ...[.27, .19, .11, .04].map((r, i) => [TO(.14), i % 2 ? '#f3d179' : '#dcae4a', [x, y, z + .42], [r, r, .16], , 0]),
        ...N_(34, (i) => {
          const a = i * 2.4 + q;
          return [
            STR(),
            i % 3 ? '#f6d57a' : '#cf9a3a',
            [x + Math.cos(a) * .345, y + Math.sin(a) * .345, z + ((i * 37) % 34) / 34 * .7 - .35],
            [.022, .3, .014],
            [1.5, 0, a - 1.571 + (i % 5 - 2) * .05, 'ZXY'],
            0,
          ];
        }),
        ...N_(20, (i) => {
          const a = i * .314 + q;
          return [
            STR(),
            i % 2 ? '#f6d57a' : '#dcae4a',
            [x + Math.cos(a) * .35, y + Math.sin(a) * .35, z + .37],
            [.04, .13, .03],
            [.5, 0, a - 1.571 + (i % 3 - 1) * .3, 'ZXY'],
            0,
          ];
        }),
      ]),
  },
  birdhouse: {
    name: '새집',
    w: 1,
    p: () => [
      [C(), WOODD, [0, .36, 0], [.055, .75, .055]],
      [RB(.62, .07, .52, .03), WOOD, [0, .74, 0]],
      [RB(.5, .42, .4, .04), '#e6bb86', [0, .98, 0]],
      ...[-.16, 0, .16].map((x) => [RB(.012, .4, .41, .004), '#c4925e', [x, .98, 0], , , 0]),
      [PR(.42, .24, .42), '#e6bb86', [0, 1.18, 0], [1, 1, .95]],
      ...at_(
        roof(.56, .3, .52, 0, 0, '#e08a63', 3, .55).map((
          q,
        ) => [q[0], q[1], [q[2][2], q[2][1], q[2][0]], q[3], q[4]?.[2] ? [1.571, 0, 0] : [q[4]?.[0] ?? 0, 1.571, 0, 'YXZ'], q[5]]),
        [0, 1.17, 0],
      ),
      [C(), '#4e3425', [0, 1.0, .2], [.095, .03, .095], [1.571, 0, 0], 0],
      [TO(.16), WOOD, [0, 1.0, .21], [.1, .1, .1], , 0],
      [C(), WOODD, [0, .86, .27], [.02, .14, .02], [1.571, 0, 0]],
      ...at_(bird([0, 0, 0], '#7cc4ea'), [.2, .88, .24], .62),
      ...vine([[.08, 0, .04], [-.07, 0, .05]], .1),
    ],
  },
  oillamp: {
    name: '등잔',
    w: 1,
    glow: .98,
    ref: '마태복음 5장 15절',
    p: () => [
      [RB(.66, .09, .5, .03), WOODL, [0, .44, 0]],
      ...[-.23, .23].flatMap((x) => [-.16, .16].map((z) => rod([x * 1.25, 0, z * 1.25], [x, .42, z], .045, WOOD))),
      rod([-.26, .18, .19], [.26, .18, .19], .026, WOODD),
      rod([-.26, .18, -.19], [.26, .18, -.19], .026, WOODD),
      [LA('oil', [[0, 0], [.16, 0], [.17, .03], [.28, .12], [.29, .19], [.17, .3], [.09, .33], [.12, .35], [.05, .4], [0, .41]]), '#d0713f', [.03, .49, 0], .95],
      [SS(), '#df8a58', [.03, .9, 0], .035],
      [CO(), '#d0713f', [-.27, .69, 0], [.085, .28, .085], [0, 0, 1.05]],
      [C(), '#5a2f1c', [-.375, .745, 0], [.04, .02, .04], [0, 0, .5], 0],
      [TO(.2), '#df8a58', [.35, .69, 0], [.1, .12, .12], , 0],
      [LA('flm', [[0, 0], [.26, .1], [.32, .28], [.2, .6], [0, 1]]), '#ff9a2b', [-.385, .75, 0], [.2, .27, .2], , 0],
      [LA('flm', []), '#fff0a8', [-.385, .755, .03], [.12, .17, .12], , 0],
    ],
  },
  sandcastle: {
    name: '모래성',
    w: 1,
    p: () => [
      [S(), '#e4bd7c', [0, 0, .03], [.52, .11, .46]],
      [S(), '#e9c586', [-.26, 0, .22], [.24, .08, .2]],
      [S(), '#e9c586', [.28, 0, .2], [.22, .08, .2]],
      ...[[-.32, .13, .44, .06], [.32, .13, .44, .06], [0, .18, .74, -.08], [.1, .09, .24, .24]].flatMap((
        [x, r, h, z],
        k,
      ) => [
        [C(.86, 1.04), '#efcf94', [x, .04 + h / 2, z], [r, h, r]],
        ...(k === 3
          ? [[C(), '#cfa566', [x, .045 + h, z], [r * .5, .012, r * .5], , 0]]
          : [
            [C(1.05, .9), '#e9c586', [x, .07 + h, z], [r * 1.08, .1, r * 1.08]],
            [C(), '#d9b272', [x, .125 + h, z], [r * .86, .012, r * .86], , 0],
            ...N_(
              k === 2 ? 7 : 6,
              (
                i,
              ) => [
                RB(.07, .08, .05, .02),
                '#f3d8a3',
                [x + Math.cos(i * 6.283 / (k === 2 ? 7 : 6)) * r * 1.0, .145 + h, z + Math.sin(i * 6.283 / (k === 2 ? 7 : 6)) * r * 1.0],
                ,
                [0, 1.571 - i * 6.283 / (k === 2 ? 7 : 6), 0],
              ],
            ),
            [RB(.06, .1, .03, .028), '#b98a50', [x, h * .68, z + r * .92], , [-.1, 0, 0], 0],
          ]),
      ]),
      [RB(.62, .27, .09, .03), '#efcf94', [0, .18, .2]],
      ...N_(5, (i) => [RB(.075, .075, .1, .02), '#f3d8a3', [-.24 + i * .12, .33, .2]]),
      [RB(.14, .18, .03, .06), '#a97a43', [-.1, .15, .245], , , 0],
      rod([0, .8, -.08], [0, 1.2, -.08], .015, WOODD),
      [FLAG(), '#ee5a55', [0, 1.12, -.08], [.14, .22, .12], [0, 0, 1.571], 0],
      ...at_(shell('#ffb7c4'), [-.3, .07, .34], .55),
    ],
  },
  loaves: {
    name: '빵과 물고기',
    w: 1,
    ref: '요한복음 6장 9절',
    p: () => [
      [LA('bsk', [[0, 0], [.27, 0], [.33, .1], [.4, .3], [.41, .34], [.36, .33], [.31, .24], [0, .2]]), '#d8a765', [0, .02, 0], 1],
      ...N_(3, (k) => [TO(.12), k % 2 ? '#d8a765' : '#c08c4c', [0, .1 + k * .085, 0], [.325 + k * .032, .325 + k * .032, .24], [1.571, 0, 0], 0]),
      ...N_(
        18,
        (
          i,
        ) => [
          RB(.045, .27, .03, .012),
          i % 2 ? '#c08c4c' : '#e6bd80',
          [Math.cos(i * .349) * .375, .2, Math.sin(i * .349) * .375],
          ,
          [.24 * Math.sin(i * .349), 1.571 - i * .349, -.24 * Math.cos(i * .349), 'YXZ'],
          0,
        ],
      ),
      [TO(.1, Math.PI), '#c08c4c', [0, .34, 0], [.38, .46, .4], [0, .35, 0]],
      ...[[-.2, .38, .02], [-.03, .4, -.2], [.18, .36, -.16], [-.06, .41, .16], [-.02, .53, -.02]].flatMap((
        [x, y, z],
        i,
      ) => [
        [S(), ['#e0a050', '#d8924a'][i % 2], [x, y, z], [.15, .105, .13], [0, i, 0]],
        ...[-.05, .03].map((q) => [RB(.13, .02, .022, .008), '#fbe3b4', [x + q * .3, y + .1, z + q], , [0, .5, 0], 0]),
      ]),
      ...[[.2, .43, .08, .5], [.17, .5, .2, .15]].flatMap(([x, y, z, r]) =>
        at_(
          [
            [S(), '#8fb2cc', [0, 0, 0], [.19, .075, .055]],
            [S(), '#dbe8f0', [0, -.02, .012], [.16, .055, .052]],
            [CO(), '#7a9fbc', [.22, 0, 0], [.075, .12, .03], [0, 0, 1.571]],
            [SS(), DARK, [-.12, .025, .045], .014, , 0],
            [SS(), '#6f94b2', [0, .06, 0], [.07, .035, .015]],
          ].map((q) => q),
          [x, y, z],
        ).map((q) => q)
      ),
    ],
  },
  bunting: {
    name: '가랜드',
    w: 2,
    pass: 1,
    p: () => [
      ...[-.92, .92].flatMap((
        x,
      ) => [
        [C(.85, 1), WOOD, [x, .72, 0], [.05, 1.44, .05]],
        [C(), WOODL, [x, 1.45, 0], [.045, .02, .045]],
        ...[1.32, 1.36, 1.4].map((y) => [TO(.22), ROPE, [x, y, 0], [.055, .055, .08], [1.571, 0, 0], 0]),
        ...vine([[x + .06, 0, .05], [x - .05, 0, .05]], .1),
      ]),
      ...N_(8, (i) => {
        const f = (k) => [-.9 + k * .225, 1.36 - .2 * (1 - Math.pow((k - 4) / 4, 2)), 0];
        return rod(f(i), f(i + 1), .014, ROPE, 0);
      }),
      ...N_(
        7,
        (
          i,
        ) => [
          FLAG(),
          ['#ee5a55', '#ffd23f', '#4aa3de', '#5fb85a', '#f7964a', '#ee5a55', '#ffd23f'][i],
          [-.675 + i * .225, 1.36 - .2 * (1 - Math.pow((i - 3) / 4, 2)), 0],
          [.2, .24, .18],
          [.08, 0, (i - 3) * .035],
          .06,
        ],
      ),
    ],
  },
  parasol: {
    name: '파라솔',
    w: 2,
    sit: 1,
    p: () => [
      rod([-.5, 0, -.42], [-.42, 1.9, -.34], .035, WOODL),
      [C(.7, 1), '#c9b9a6', [-.5, .05, -.42], [.2, .1, .2]],
      ...N_(8, (i) => [GORE(), i % 2 ? '#fffaf0' : '#ee6a6a', [-.44, 1.16, -.36], [.92, .66, .92], [0, i * .7854 + .2, 0], .1]),
      ...N_(
        8,
        (
          i,
        ) => [
          S(),
          i % 2 ? '#fffaf0' : '#ee6a6a',
          [-.44 - Math.cos(i * .7854 + .593) * .85, 1.37, -.36 + Math.sin(i * .7854 + .593) * .85],
          [.3, .07, .05],
          [0, i * .7854 + .593 + 1.571, 0],
          .1,
        ],
      ),
      [C(), '#e9d9c4', [-.44, 1.38, -.36], [.84, .02, .84], , 0],
      [SS(), '#cf9a68', [-.44, 1.86, -.36], .06],
      ...[-.29, .29].flatMap((
        x,
      ) => [
        rod([.34 + x, .3, -.3], [.34 + x, .24, .88], .035, WOOD),
        rod([.34 + x, .28, -.28], [.34 + x, .8, -.66], .035, WOOD),
        rod([.34 + x, 0, .72], [.34 + x, .28, .72], .035, WOODD),
        rod([.34 + x, 0, -.42], [.34 + x, .3, -.2], .035, WOODD),
      ]),
      [RB(.54, .09, 1.12, .04), '#fff1dc', [.34, .33, .3], , [.05, 0, 0]],
      [RB(.54, .09, .66, .04), '#fff1dc', [.34, .58, -.47], , [.94, 0, 0]],
      [RB(.42, .1, .17, .045), '#ee6a6a', [.34, .8, -.58], , [.94, 0, 0]],
    ],
  },
  scarecrow: {
    name: '허수아비',
    w: 1,
    p: () => [
      rod([0, 0, 0], [0, .6, 0], .04, WOODD),
      rod([-.52, .86, 0], [.52, .86, 0], .03, WOODD),
      [RB(.36, .42, .24, .1), '#5f8fc4', [0, .72, 0]],
      [RB(.35, .3, .26, .09), '#c79a63', [0, .56, 0]],
      ...[-.1, .1].flatMap((
        x,
      ) => [
        [RB(.05, .26, .27, .02), '#c79a63', [x * 1.15, .79, 0]],
        [C(1.1, .9), '#c79a63', [x, .36, 0], [.085, .2, .085]],
        ...N_(4, (i) => [LE(), '#f0cf78', [x + (i - 1.5) * .035, .28, .02], [.03, .13, .06], [3.0, 0, (i - 1.5) * .22]]),
      ]),
      ...[-1, 1].flatMap((
        q,
      ) => [
        [C(), '#5f8fc4', [q * .28, .86, 0], [.085, .3, .085], [0, 0, 1.571]],
        ...N_(5, (i) => [LE(), i % 2 ? '#f0cf78' : '#dfb758', [q * .4, .86, 0], [.045, .22, .08], [(i - 2) * .35, 0, -q * 1.571 + (i - 2) * .12]]),
      ]),
      [RB(.1, .09, .03, .02), '#ee7a5a', [.09, .5, .135], , [0, 0, .2], 0],
      [RB(.09, .08, .03, .02), '#ffd66b', [-.2, .86, .08], , [0, 0, .3], 0],
      [S(), '#ecd3a4', [0, 1.13, 0], [.23, .22, .21]],
      ...face(.2, 1.12, .08, .8),
      ...N_(9, (i) => [LE(), '#f0cf78', [Math.cos(i * .7) * .19, 1.24, Math.sin(i * .7) * .17], [.03, .16, .06], [2.7, 1.571 - i * .7, 0]]),
      [C(.96, 1), '#dfb758', [0, 1.27, 0], [.36, .045, .34]],
      [LA('straw', [[0, 0], [.2, 0], [.19, .1], [.13, .19], [0, .21]]), '#f0cf78', [0, 1.28, 0], 1],
      [TO(.1), '#b0603f', [0, 1.31, 0], [.195, .195, .24], [1.571, 0, 0], 0],
    ],
  },
  millstone: {
    name: '맷돌',
    w: 1,
    ref: '신명기 24장 6절',
    p: () => [
      [LA('ms1', [[0, 0], [.44, 0], [.47, .04], [.47, .2], [.44, .24], [.37, .24], [.35, .18], [0, .18]]), '#b3b0ae', [0, 0, 0], 1],
      [LA('ms2', [[0, 0], [.33, 0], [.34, .03], [.34, .2], [.31, .24], [.12, .24], [.1, .2], [0, .19]]), '#c6c3c0', [0, .2, 0], 1],
      [C(), '#5d5a5a', [0, .42, 0], [.075, .02, .075], , 0],
      [RB(.16, .1, .2, .03), '#a19e9c', [.2, .17, .44], , [0, .42, 0]],
      [RB(.07, .03, .22, .01), '#f7ead0', [.2, .225, .44], , [0, .42, 0], 0],
      rod([.21, .42, -.1], [.22, .7, -.1], .035, WOOD),
      [SS(), WOODL, [.22, .71, -.1], .05],
      ...N_(7, (i) => [SS(), i % 2 ? '#f0cf78' : '#e0b04a', [Math.cos(i * 2.4) * .05 * (i % 3), .44, Math.sin(i * 2.4) * .05 * (i % 3)], [.022, .018, .03]]),
      ...N_(6, (i) => [RB(.02, .012, .16, .004), '#a19e9c', [Math.cos(i * 1.047) * .22, .442, Math.sin(i * 1.047) * .22], , [0, 1.571 - i * 1.047, 0], 0]),
    ],
  },
  mushlamp: {
    name: '버섯등',
    w: 1,
    glow: .8,
    p: () => [
      [S(), '#b98d63', [0, 0, .02], [.4, .07, .36]],
      [SS(), '#cfd2d6', [-.24, .06, .18], [.05, .035, .04]],
      [LA('mst', [[0, 0], [.21, 0], [.2, .1], [.14, .3], [.13, .52], [0, .54]]), '#fff1da', [0, .03, 0], 1],
      [C(1, .55), '#fff0a8', [0, .6, 0], [.42, .1, .42], , 0],
      ...N_(12, (i) => [RB(.012, .03, .2, .005), '#ffd77a', [Math.cos(i * .5236) * .29, .575, Math.sin(i * .5236) * .29], , [0, 1.571 - i * .5236, 0], 0]),
      [LA('mcap', [[0, -.03], [.42, -.04], [.48, .0], [.47, .08], [.36, .26], [.18, .38], [0, .41]]), '#f7a04a', [0, .64, 0], 1, , .3],
      ...N_(10, (i) => {
        const a = i * 2.4 + .5, e = i < 1 ? 1.35 : i < 4 ? .92 : .36;
        return [
          S(),
          '#ffe9a0',
          [Math.cos(a) * Math.cos(e) * .455, .66 + Math.sin(e) * .375, Math.sin(a) * Math.cos(e) * .455],
          [.078, .03, .078],
          [Math.sin(a) * (1.45 - e), 0, -Math.cos(a) * (1.45 - e)],
          0,
        ];
      }),
      ...vine([[-.22, .03, .16], [-.27, .03, .1], [.24, .03, .16], [.2, .03, .22]], .1),
    ],
  },
  flowercart: {
    name: '꽃수레',
    w: 2,
    p: () => [
      [RB(1.12, .07, .74, .03), WOODD, [.08, .42, 0]],
      ...[-1, 1].flatMap((z) => [.12, .31].map((y, i) => [RB(1.14 + i * .06, .18, .05, .02), i ? WOODL : WOOD, [.08, .42 + y, z * (.36 + .02 * i)]])),
      ...[-1, 1].flatMap((x) => [.12, .31].map((y, i) => [RB(.05, .18, .74 + i * .04, .02), i ? WOODL : WOOD, [.08 + x * (.56 + .03 * i), .42 + y, 0]])),
      [RB(1.04, .1, .64, .03), '#7a4f3a', [.08, .72, 0]],
      ...[-1, 1].flatMap((
        z,
      ) => [
        [TO(.13), WOODD, [.36, .3, z * .47], [.27, .27, .32]],
        [C(), '#7d7a80', [.36, .3, z * .5], [.055, .09, .055], [1.571, 0, 0]],
        ...N_(4, (i) => [RB(.035, .5, .035, .01), WOODL, [.36, .3, z * .47], , [0, 0, i * .785]]),
        rod([-.42, .42, z * .24], [-.98, .46, z * .24], .032, WOODL),
        [C(), WOODD, [-.36, .2, z * .24], [.035, .42, .035]],
      ]),
      [C(), WOODD, [-.94, .46, 0], [.028, .6, .028], [1.571, 0, 0]],
      ...N_(11, (i) => {
        const x = -.36 + (i % 6) * .176 + (i > 5 ? .09 : 0),
          z = i > 5 ? .17 : -.12,
          h = .86 + (i % 3) * .07,
          c = ['#ff7f8e', '#ffd23f', '#ff9fc0', '#ee5a55', '#ffb14a'][i % 5];
        return [
          [LE(), '#6fae4f', [x, .72, z], [.06, .3, .1], [.35, i * 2.1, 0]],
          [LE(), '#86c25f', [x, .72, z], [.05, .26, .09], [.45, i * 2.1 + 2, 0]],
          rod([x, .72, z], [x, h, z], .014, '#6fae4f'),
          ...N_(3, (j) => [LE(), j ? c : lerpC(c, '#ffffff', .22), [x, h - .02, z], [.075, .19, .12], [.12, j * 2.094 + i, 0]]),
        ];
      }).flat(),
    ],
  },
  hammock: {
    name: '해먹',
    w: 2,
    sit: 1,
    p: () => [
      ...[-.92, .92].flatMap((
        x,
      ) => [
        [C(.9, 1), WOOD, [x, .62, 0], [.08, 1.24, .08]],
        [C(), WOODL, [x, 1.25, 0], [.075, .03, .075]],
        ...[.98, 1.03, 1.08].map((y) => [TO(.2), ROPE, [x, y, 0], [.085, .085, .1], [1.571, 0, 0], 0]),
        ...vine([[x + .08, 0, .07], [x - .07, 0, .08], [x, 0, .1]], .1),
        ...[-.28, -.1, .1, .28].map((z) => rod([x * .93, 1.03, 0], [x * .69, .83, z], .011, ROPE, 0)),
        rod([x * .69, .83, -.32], [x * .69, .83, .32], .026, WOODD),
      ]),
      ...N_(7, (i) => [SAG(1.28, .092, .36), i % 2 ? '#fffaf0' : '#6f9bd8', [0, .47, (i - 3) * .09], , , .05]),
      [RB(.24, .1, .4, .05), '#fff1dc', [-.42, .67, 0], , [0, 0, -.5]],
    ],
  },
  pergola: {
    name: '포도 시렁',
    w: 2,
    pass: 1,
    ref: '열왕기상 4장 25절',
    p: () => [
      ...[-.82, .82].flatMap((x) => [-.62, .62].map((z) => [RB(.12, 1.5, .12, .03), WOOD, [x, .75, z]])),
      ...[-.62, .62].map((z) => [RB(2.0, .12, .1, .03), WOODL, [0, 1.5, z]]),
      ...N_(7, (i) => [RB(.085, .09, 1.6, .025), i % 2 ? WOOD : WOODL, [-.9 + i * .3, 1.6, 0]]),
      ...[-.62, .62].flatMap((z) => [-1, 1].map((q) => rod([q * .82, 1.12, z], [q * .52, 1.46, z], .036, WOODD))),
      ...N_(44, (i) => {
        const x = -.95 + ((i * 61) % 97) / 97 * 1.9, z = (i % 2 ? 1 : -1) * (.35 + ((i * 37) % 50) / 100);
        return [LE(), ['#6fae4f', '#8cc764', '#5d9c45'][i % 3], [x, 1.63 + .02 * (i % 3), z], [.13, .23, .13], [1.2 + (i % 3) * .16, i * 2.4, 0, 'YXZ']];
      }),
      ...[-.82, .82].flatMap((x, k) => vine(N_(5, (i) => [x + (i % 2 ? .07 : -.07), .2 + i * .27, .68]), .12)),
      ...[[-.55, 1.42, .62], [.0, 1.44, .6], [.52, 1.42, .64], [.3, 1.42, -.2]].flatMap((p) => fruit('grape', .17, [p[0], p[1] - .3, p[2]])),
    ],
  },
  rowboat: {
    name: '고깃배',
    w: 2,
    ref: '누가복음 5장 4절',
    p: () => [
      [HULL(0), '#b97b4b', [0, .02, 0], , , .12],
      [HULL(1, .9), '#9a653e', [0, .045, 0], , , .05],
      [RB(.95, .03, .42, .01), '#a9764c', [0, .15, 0], , , 0],
      ...[-1, 1].flatMap((s) => N_(16, (i) => rod(gun(-.985 + i * .123, s), gun(-.985 + (i + 1) * .123, s), .034, '#d79b66'))),
      ...[[-.45, .36], [.18, .38], [.62, .3]].map(([x, d]) => [RB(.17, .05, d * 2, .02), '#d79b66', [x, .4 + .1 * x * x, 0]]),
      ...[[-.98], [.98]].map(([x]) => [RB(.08, .2, .08, .03), '#8f5f3d', [x * .985, .62, 0]]),
      rod([-.3, .62, -.75], [.1, .5, .62], .024, WOODL),
      [S(), WOODL, [.14, .47, .78], [.07, .02, .19], [.08, .28, 0]],
      rod([.1, .58, -.72], [-.5, .5, .3], .024, WOODL),
      [S(), WOODL, [.17, .6, -.84], [.07, .02, .17], [0, -.53, 0]],
      ...N_(6, (i) => rod([.34 + i * .09, .5, .3], [.3 + i * .105, .12, .6], .009, '#efe5cc', 0)),
      ...N_(4, (i) => rod([.33 - .01 * i, .44 - .1 * i, .36 + .075 * i], [.8 + .012 * i, .44 - .1 * i, .36 + .075 * i], .009, '#efe5cc', 0)),
      [S(), '#efe5cc', [.55, .46, .12], [.26, .07, .2], , .2],
      ...N_(5, (i) => [SS(), '#e07a4c', [.31 + i * .125, .11, .61], .03]),
      ...at_(
        [[S(), '#8fb2cc', [0, 0, 0], [.16, .06, .05]], [CO(), '#7a9fbc', [.18, 0, 0], [.06, .1, .025], [0, 0, 1.571]], [SS(), DARK, [-.1, .02, .04], .012, , 0]],
        [.5, .55, .14],
      ),
    ],
  },
  booth: {
    name: '초막',
    w: 2,
    sit: 1,
    ref: '레위기 23장 42절',
    p: () => [
      ...[-.8, .8].flatMap((x) => [-.6, .6].map((z) => [C(.9, 1), WOOD, [x, .56, z], [.06, 1.12, .06]])),
      ...[-.6, .6].map((z) => [C(), WOODL, [0, 1.1, z], [.045, 1.8, .045], [0, 0, 1.571]]),
      ...[-.6, .6].flatMap((z) => [-1, 1].map((q) => rod([q * .8, .78, z], [q * .52, 1.08, z], .03, WOODD))),
      [RB(1.3, .04, .9, .015), '#f3e2bd', [0, .02, 0]],
      ...[-.4, 0, .4].map((x) => [RB(.1, .045, .91, .015), '#e07a5c', [x, .02, 0], , , 0]),
      ...roof(1.6, .58, 1.78, 1.06, 0, '#d9b25f', 4, 1),
      ...N_(96, (i) => {
        const r = i % 4, q = i < 48 ? 1 : -1, c = (i % 48 - r) / 4, z = .1 + .2 * r;
        return [
          STR(),
          ['#ecd08a', '#cfa656', '#bd9145', '#e0bd6e'][(c * 3 + r) % 4],
          [-.86 + c * .156 + (r % 2) * .05, 1.19 + .58 * (1 - (z + .08) / .8), q * (z + .12)],
          [.05, .36, .03],
          [q * 2.22, 0, ((c * 7 + r) % 5 - 2) * .05],
          0,
        ];
      }),
      ...N_(26, (i) => [LE(), i % 2 ? '#d9b25f' : '#c79c4c', [-.93 + i % 13 * .155, 1.16, i < 13 ? .76 : -.76], [.055, .27, .1], [i < 13 ? 2.65 : -2.65, 0, 0]]),
      [C(), WOOD, [0, 1.74, 0], [.05, 1.98, .05], [0, 0, 1.571]],
      ...[-.5, 0, .5].map((x) => [TO(.3), ROPE, [x, 1.74, 0], [.055, .055, .09], [0, 1.571, 0], 0]),
      ...N_(7, (i) => [FR(), i % 2 ? '#6fae4f' : '#86c25f', [-.72 + i * .24, 1.66, .44], [.16, .36, .12], [2.25, 0, (i % 3 - 1) * .25, 'YXZ']]),
      ...N_(4, (i) => [FR(), '#6fae4f', [-.55 + i * .37, 1.66, -.44], [.16, .36, .12], [-2.25, 0, 0]]),
      ...[[-.45, '#ffd23f'], [-.38, '#ffcf4a'], [-.52, '#ffd96a']].map(([x, c], i) => [LE(), c, [x + .02, .98, .62], [.045, .22, .1], [2.9, 0, (i - 1) * .35]]),
      [S(), '#d8404a', [.42, .86, .62], [.09, .09, .09]],
      [S(), '#e0525e', [.54, .9, .62], [.08, .08, .08]],
      [CO(), '#b8323f', [.42, .76, .62], [.03, .05, .03], [3.14, 0, 0]],
      rod([.42, .93, .62], [.45, 1.1, .62], .01, '#6fae4f'),
      rod([.54, .96, .62], [.5, 1.1, .62], .01, '#6fae4f'),
      rod([-.45, .98, .62], [-.45, 1.1, .62], .012, '#6fae4f'),
    ],
  },
  lighthouse: {
    name: '등대',
    w: 2,
    glow: 2.62,
    p: () => {
      const r = (y) => .56 - .092 * y;
      return [
        [C(.94, 1), '#b3b0ae', [0, .1, 0], [.74, .2, .74]],
        ...N_(14, (i) => [RB(.27, .15, .1, .05), i % 2 ? '#c6c3c0' : '#a19e9c', [Math.sin(i * .4488) * .7, .11, Math.cos(i * .4488) * .7], , [0, i * .4488, 0]]),
        ...N_(5, (i) => {
          const y = .18 + i * .42;
          return [C(+(r(y + .42) / r(y)).toFixed(3), 1), i % 2 ? '#fffaf0' : '#e25555', [0, y + .21, 0], [r(y) * 1.02, .425, r(y) * 1.02], , .08];
        }),
        ...door(.28, .46, .42, .55, -.09),
        [C(1.05, .9), '#6c6a74', [0, 2.32, 0], [.46, .08, .46]],
        [TO(.06), '#5b5966', [0, 2.52, 0], [.45, .45, .5], [1.571, 0, 0]],
        ...N_(10, (i) => [C(), '#5b5966', [Math.cos(i * .628) * .45, 2.42, Math.sin(i * .628) * .45], [.014, .2, .014]]),
        [C(), '#fff3b8', [0, 2.6, 0], [.25, .46, .25], , 0],
        [SS(), '#ffd23f', [0, 2.6, 0], [.13, .17, .13], , 0],
        ...N_(8, (i) => [C(), '#5b5966', [Math.cos(i * .785) * .26, 2.6, Math.sin(i * .785) * .26], [.017, .48, .017]]),
        ...cap(.36, .34, 2.84, '#6c6a74', 3),
        [SS(), '#6c6a74', [0, 3.22, 0], .07],
        [C(), '#6c6a74', [0, 3.3, 0], [.012, .2, .012]],
        ...[[.0, 1.28], [.0, 1.86]].map(([a, y]) => [RB(.14, .18, .05, .05), '#7d5a44', [0, y, r(y) + .005], , [-.09, 0, 0], 0]),
      ];
    },
  },
});
// 값이 싼 것부터 보여 준다
export const GOODS = Object.keys(DECO).filter((k) => priceOf('deco', k)).sort((a, b) => priceOf('deco', a) - priceOf('deco', b));
DECO.well.ref = '창세기 24장 11절';

// ── 성경 인물 ──
export const FOLK = {
  ruth: {
    name: '룻',
    ref: '룻기 2장 18절',
    q: ['potato', 3],
    hint: '처음부터 함께 지내요',
    gifts: ['sheaf', 'hat:straw', 'tea'],
    look: { robe: '#79a7d8', trim: '#fff1c9', sash: '#c98a55', veil: '#fff0d4', hold: 'basket', hcc: '#4a3128', hair: 0, skin: '#f6cba6' },
    hi: '저는 룻이에요. 이삭을 주워 시어머니 나오미와 나누었지요.',
    idle: ['오늘도 이삭을 주우러 가요.', '바람에 잎이 흔들리는 모습이 참 좋아요.'],
  },
  noah: {
    name: '노아',
    ref: '창세기 8장 11절',
    q: ['grape', 2],
    need: 'rain',
    hint: '단비가 내린 뒤에 찾아와요',
    gifts: ['ark', 'hive', 'snowman'],
    look: {
      robe: '#7fa36b',
      trim: '#e9d9a8',
      sash: '#8a5f42',
      beard: '#f2eee8',
      cloak: '#5f8250',
      edge: '#e9d9a8',
      hold: 'staff',
      hcc: '#efeae3',
      hair: 0,
      skin: '#eebd96',
    },
    hi: '저는 노아예요. 비가 그쳤군요. 비둘기가 감람나무 잎을 물고 왔답니다.',
    idle: ['방주에서 나와 포도나무를 심었지요.', '비가 온 뒤에는 땅 냄새가 참 좋아요.'],
  },
  lydia: {
    name: '루디아',
    ref: '사도행전 16장 14절',
    q: ['grape', 2],
    need: 'flowers',
    hint: '꽃 다섯 송이가 피면 와요',
    gifts: ['dyecloth', 'hat:scarf', 'tea'],
    look: {
      robe: '#8a4fb8',
      trim: '#ffd66b',
      sash: '#ffd66b',
      veil: '#c9a4ea',
      bead: '#ffd66b',
      ear: '#ffd66b',
      hold: 'cloth',
      gold: '#ffd66b',
      hcc: '#2b2730',
      hair: 0,
      skin: '#f3c49c',
    },
    hi: '저는 자색 옷감을 파는 루디아예요. 꽃에 어울리는 염료를 나누어 드릴게요.',
    idle: ['꽃마다 어울리는 색이 있어요.', '다음에는 어떤 색으로 물들일까요?'],
  },
  david: {
    name: '다윗',
    ref: '사무엘상 17장 15~17절',
    q: ['onion', 3],
    need: 'fire',
    hint: '모닥불을 피우면 와요',
    gifts: ['harp', 'hat:beanie', 'sheaf'],
    look: { robe: '#f0dcb4', trim: '#c1673f', sash: '#c1673f', bag: 1, hold: 'crook', hcc: '#9a5230', hair: 3, skin: '#ffc9a3' },
    hi: '저는 양을 지키는 다윗이에요. 형들에게 가져다줄 곡식을 찾고 있어요.',
    idle: ['수금을 타면 마음이 편안해져요.', '양들이 풀을 잘 먹네요.'],
  },
  rebekah: {
    name: '리브가',
    ref: '창세기 24장 20절',
    q: ['berry', 3],
    need: 'well',
    hint: '우물을 놓으면 와요',
    gifts: ['jars', 'hat:flower', 'tea'],
    look: {
      robe: '#e8946f',
      trim: '#fff1dc',
      sash: '#ffd23f',
      veil: '#fff7ea',
      bead: '#ffd23f',
      ear: '#ffd23f',
      hold: 'jar',
      gold: '#ffd23f',
      hcc: '#5b3a28',
      hair: 0,
      skin: '#f6cba6',
    },
    hi: '저는 리브가예요. 낙타들이 목이 마른가 봐요. 우물에서 물을 길어 줄게요.',
    idle: ['물동이를 어깨에 메고 왔어요.', '낙타가 이 숲을 좋아해요.'],
  },
  elijah: {
    name: '엘리야',
    ref: '열왕기상 17장 6절',
    q: ['apple', 3],
    need: 'pond',
    hint: '연못을 만들면 와요',
    gifts: ['flourjar', 'hive', 'snowman'],
    look: {
      robe: '#a87a4f',
      trim: '#7d5636',
      sash: '#4b3527',
      beard: '#8b7462',
      cloak: '#8a6242',
      edge: '#6b4a33',
      fur: '#c4a27c',
      hold: 'staff',
      hcc: '#7a6352',
      hair: 1,
      skin: '#e9b58c',
    },
    hi: '저는 엘리야예요. 시냇가에 있을 때 까마귀들이 떡과 고기를 가져다주었지요.',
    idle: ['통의 가루가 떨어지지 않았답니다.', '까마귀가 또 무엇을 물고 올까요?'],
  },
  daniel: {
    name: '다니엘',
    ref: '다니엘 6장 22절',
    q: ['cucumber', 3],
    need: 'night',
    hint: '별밤 하늘을 걸면 와요',
    gifts: ['scroll', 'hat:crown', 'tea'],
    look: {
      robe: '#c94f5c',
      trim: '#ffd66b',
      sash: '#ffd66b',
      band: '#fff1c9',
      cloak: '#6f3f96',
      edge: '#ffd66b',
      chain: '#ffcf4a',
      hold: 'scroll',
      hcc: '#2b2730',
      hair: 0,
      skin: '#f0c096',
    },
    hi: '저는 다니엘이에요. 하나님이 지켜 주셔서 사자들이 저를 해치지 못했답니다.',
    idle: ['채소를 먹고 물을 마시며 지냈지요.', '하루에 세 번 기도하며 지내요.'],
  },
};
// ── 도감 생물: 몸이 닿으면 도감에 들어오고, 제 색의 염료를 준다 ──
// how: fly 날아다닌다, bird 걷다가 난다, walk 걷는다, crawl 기어간다, hop 뛴다
// 바다 생물(sea)은 낚시로만 만난다(fish.js). bait는 무는 미끼, cm는 가장 작은 크기와 큰 크기
export const CRIT = {
  sheep: { name: '양', c: 'cream', how: 'walk', ref: '사무엘상 17장 15절' },
  dove: { name: '비둘기', c: 'white', how: 'bird', ref: '창세기 8장 11절' },
  camel: { name: '낙타', c: 'brown', how: 'walk', ref: '창세기 24장 20절' },
  raven: { name: '까마귀', c: 'black', how: 'bird', ref: '열왕기상 17장 6절' },
  lion: { name: '사자', c: 'orange', how: 'walk', ref: '다니엘 6장 22절' },
  sparrow: { name: '참새', c: 'peach', how: 'bird', ref: '마태복음 10장 29절' },
  donkey: { name: '나귀', c: 'gray', how: 'walk', ref: '마태복음 21장 5절' },
  fox: { name: '여우', c: 'orange', how: 'walk', ref: '아가 2장 15절' },
  deer: { name: '사슴', c: 'brown', how: 'walk', ref: '시편 42편 1절' },
  hen: { name: '암탉과 병아리', c: 'yellow', how: 'walk', ref: '마태복음 23장 37절' },
  frog: { name: '개구리', c: 'green', how: 'hop', ref: '출애굽기 8장 6절' },
  eagle: { name: '독수리', c: 'brown', how: 'bird', ref: '이사야 40장 31절' },
  peacock: { name: '공작', c: 'teal', how: 'walk', ref: '열왕기상 10장 22절' },
  ants: { name: '개미', c: 'black', how: 'crawl', ref: '잠언 6장 6절' },
  lizard: { name: '도마뱀', c: 'mint', how: 'crawl', ref: '잠언 30장 28절' },
  tilapia: { name: '갈릴리 물고기', c: 'gray', how: 'swim', sea: 1, bait: 'worm', cm: [12, 45], ref: '마태복음 17장 27절' },
  whale: { name: '큰 물고기', c: 'navy', how: 'swim', sea: 1, bait: 'anchovy', cm: [300, 1500], ref: '요나 1장 17절' },
  clown: { name: '흰동가리', c: 'orange', how: 'swim', sea: 1, bait: 'clam', cm: [6, 15] },
  tang: { name: '블루탱', c: 'blue', how: 'swim', sea: 1, bait: 'anchovy', cm: [12, 31] },
  yellowtang: { name: '옐로탱', c: 'yellow', how: 'swim', sea: 1, bait: 'dough', cm: [8, 20] },
  bream: { name: '참돔', c: 'pink', how: 'swim', sea: 1, bait: 'shrimp', cm: [20, 95] },
  parrot: { name: '파랑비늘돔', c: 'teal', how: 'swim', sea: 1, bait: 'weed', cm: [25, 70] },
  puffer: { name: '복어', c: 'peach', how: 'swim', sea: 1, bait: 'clam', cm: [12, 65] },
  seahorse: { name: '해마', c: 'gold', how: 'swim', sea: 1, bait: 'dough', cm: [5, 25] },
  turtle: { name: '바다거북', c: 'green', how: 'swim', sea: 1, bait: 'weed', cm: [50, 120] },
  dolphin: { name: '돌고래', c: 'sky', how: 'swim', sea: 1, bait: 'anchovy', cm: [150, 350] },
  octopus: { name: '문어', c: 'red', how: 'swim', sea: 1, bait: 'clam', cm: [30, 120] },
  jelly: { name: '해파리', c: 'lilac', how: 'swim', sea: 1, bait: 'shrimp', cm: [10, 60] },
  shark: { name: '상어', c: 'gray', how: 'swim', sea: 1, bait: 'worm', cm: [80, 450] },
  ray: { name: '가오리', c: 'brown', how: 'swim', sea: 1, bait: 'worm', cm: [30, 180] },
  rockfish: { name: '우럭', c: 'black', how: 'swim', sea: 1, bait: 'worm', cm: [15, 60] },
  salmon: { name: '연어', c: 'pink', how: 'swim', sea: 1, bait: 'shrimp', cm: [40, 110] },
  gramma: { name: '로열그라마', c: 'purple', how: 'swim', sea: 1, bait: 'shrimp', cm: [4, 9] },
  crab: { name: '꽃게', c: 'red', how: 'swim', sea: 1, bait: 'clam', cm: [8, 24] },
  chromis: { name: '크로미스', c: 'mint', how: 'swim', sea: 1, bait: 'weed', cm: [5, 11] },
  moray: { name: '곰치', c: 'lime', how: 'swim', sea: 1, bait: 'weed', cm: [50, 200] },
  tuna: { name: '참치', c: 'navy', how: 'swim', sea: 1, bait: 'anchovy', cm: [70, 300] },
  sunfish: { name: '개복치', c: 'sky', how: 'swim', sea: 1, bait: 'anchovy', cm: [90, 330] },
  mackerel: { name: '고등어', c: 'blue', how: 'swim', sea: 1, bait: 'anchovy', cm: [20, 55] },
  butter: { name: '나비고기', c: 'cream', how: 'swim', sea: 1, bait: 'dough', cm: [8, 22] },
  squid: { name: '오징어', c: 'white', how: 'swim', sea: 1, bait: 'dough', cm: [15, 50] },
  whitefly: { name: '흰나비', c: 'white', how: 'fly' },
  yellowfly: { name: '노랑나비', c: 'yellow', how: 'fly' },
  pinkfly: { name: '분홍나비', c: 'pink', how: 'fly' },
  skyfly: { name: '하늘나비', c: 'sky', how: 'fly' },
  bluefly: { name: '푸른나비', c: 'blue', how: 'fly' },
  lilacfly: { name: '연보라나비', c: 'lilac', how: 'fly' },
  purplefly: { name: '보라나비', c: 'purple', how: 'fly' },
  bee: { name: '꿀벌', c: 'yellow', how: 'fly', fast: 1 },
  ladybug: { name: '무당벌레', c: 'red', how: 'crawl' },
  hopper: { name: '메뚜기', c: 'green', how: 'hop' },
  reddragon: { name: '고추잠자리', c: 'red', how: 'fly', fast: 1 },
  skydragon: { name: '하늘잠자리', c: 'sky', how: 'fly', fast: 1 },
  snail: { name: '달팽이', c: 'peach', how: 'crawl' },
  worm: { name: '애벌레', c: 'lime', how: 'crawl' },
  beetle: { name: '장수풍뎅이', c: 'brown', how: 'crawl' },
  jewel: { name: '비단벌레', c: 'teal', how: 'crawl' },
  glowbug: { name: '반딧불이', c: 'gold', how: 'fly', fast: 1, night: 1 },
};
// 미끼: 이름. 어떤 물고기가 무는지는 CRIT의 bait에 있고, 미끼끼리 얻는 염료의 색이 겹치지 않는다. 값은 shared/forest.js에 있다
export const BAITS = {
  worm: '갯지렁이',
  shrimp: '새우',
  clam: '조갯살',
  weed: '해초',
  anchovy: '멸치',
  dough: '떡밥',
};
export const SEA = Object.keys(CRIT).filter((k) => CRIT[k].sea),
  ANIMALS = Object.keys(CRIT).filter((k) => CRIT[k].ref && !CRIT[k].sea),
  INSECTS = Object.keys(CRIT).filter((k) => !CRIT[k].ref && !CRIT[k].sea);
export function crit(k) {
  if (CRIT[k].sea && k !== 'whale') return fish(k);
  if (CRIT[k].ref) return mate(k);
  const g = new T.Group(), c = FLOWERS[CRIT[k].c][1], two = (f) => [-1, 1].flatMap(f), dk = '#4b3530', wh = '#ffffff';
  // 둥근 머리: 작은 눈, 볼, 웃는 입, 통통한 더듬이
  const hd = (
    [x, y, z],
    r,
    col,
    o = {},
  ) => [
    [r > .085 ? S() : S(), col, [x, y, z], [r, r * .96, r * .94]],
    ...two((
      q,
    ) => [
      [SS(), o.eye ?? DARK, [x + q * r * .42, y + r * .1, z + r * .86], [r * .14, r * .22, r * .09], [0, q * .4, 0], 0],
      [SS(), wh, [x + q * r * .42 + r * .05, y + r * .2, z + r * .95], [r * .055, r * .06, r * .04], U0, 0],
      [SS(), CHEEK, [x + q * r * .66, y - r * .2, z + r * .69], [r * .17, r * .11, r * .07], [0, q * .7, 0], 0],
    ]),
    [TO(.24, Math.PI), o.lip ?? '#5a3230', [x, y - r * .17, z + r * .93], [r * .17, r * .13, r * .12], [.1, 0, Math.PI], 0],
    ...(o.feel
      ? two((
        q,
      ) => [rod([x + q * r * .36, y + r * .78, z + r * .25], [x + q * r * .62, y + r * 1.55, z + r * .55], r * .085, o.feel, 0), [SS(), o.feel, [
        x + q * r * .62,
        y + r * 1.6,
        z + r * .57,
      ], r * .16]])
      : []),
  ];
  // 통통한 다리와 발
  const legs = (xs, zs, y, col, w = .017) =>
    two((q) =>
      zs.flatMap((z) => [rod([q * xs * .55, y, z], [q * xs, .03, z + z * .18], w, col), [SS(), col, [q * (xs + .012), .017, z + z * .18 + .012], [w * 1.25, w, w * 1.7]]])
    );
  const wings = (ps, y, ry = 0) => {
    for (const q of [-1, 1]) {
      const w = mesh(ps(q));
      w.position.set(0, y, ry);
      g[q < 0 ? 'l' : 'r'] = w;
      g.add(w);
    }
  };
  if (k.endsWith('fly')) { // 나비: 얼굴이 있는 몸통과 무늬가 있는 네 날개
    const d = lerpC(c, '#3b2a35', c === '#fffaf2' ? .16 : .34), l = lerpC(c, '#ffffff', .5), b = '#5b4650';
    g.add(
      mesh([
        [S(), b, [0, 0, .03], [.034, .034, .045]],
        [S(), lerpC(b, '#ffffff', .1), [0, -.002, -.03], [.03, .03, .04]],
        [S(), b, [0, -.004, -.085], [.024, .024, .045]],
        ...hd([0, .012, .105], .062, lerpC(b, '#ffffff', .08), { feel: b, eye: '#241a22', lip: '#f3c9bd' }),
      ]),
    );
    wings(
      (
        q,
      ) => [
        [S(), d, [q * .155, 0, .06], [.155, .012, .125], [0, q * -.35, 0], 0],
        [S(), c, [q * .155, .005, .06], [.132, .013, .102], [0, q * -.35, 0], 0],
        [S(), d, [q * .12, 0, -.1], [.115, .012, .1], [0, q * .4, 0], 0],
        [S(), c, [q * .12, .005, -.1], [.094, .013, .079], [0, q * .4, 0], 0],
        ...[[.2, .115, .045, -.5], [.215, .045, .045, -.1], [.17, -.0, .03, .3]].map(([x, z, r, a]) => [SS(), l, [q * x, .013, z], [r, .01, r * .62], [0, q * a, 0], 0]),
        [SS(), l, [q * .14, .013, -.12], [.04, .01, .03], [0, q * .6, 0], 0],
      ],
      0,
    );
    g.rotation.order = 'YXZ';
    return g;
  }
  if (k === 'bee') {
    g.add(
      mesh([
        [S(), c, [0, 0, -.05], [.135, .13, .15]],
        ...[-.115, -.02].map((z) => [TO(.22), dk, [0, 0, z], [z < -.1 ? .098 : .12, z < -.1 ? .095 : .116, .13], U0, 0]),
        [CO(), dk, [0, 0, -.215], [.03, .07, .03], [-1.57, 0, 0]],
        ...hd([0, .015, .1], .125, c, { feel: dk }),
        ...two((q) => [.05, -.04, -.12].map((z) => [SS(), dk, [q * .07, -.125, z], [.02, .035, .022]])),
      ]),
    );
    wings((q) => [[S(), '#f4f8ff', [q * .1, .05, -.04], [.12, .012, .075], [0, q * .45, q * .5], 0]], .09);
    return g;
  }
  if (k.endsWith('dragon')) {
    const d = lerpC(c, '#3b2a35', .2), pale = lerpC(c, '#ffffff', .8);
    g.add(
      mesh([
        [S(), c, [0, 0, .0], [.07, .068, .085]],
        ...[0, 1, 2, 3, 4].map((i) => [S(), i % 2 ? d : c, [0, .002 + i * .007, -.09 - i * .062], [.048 - .004 * i, .048 - .004 * i, .045]]),
        ...hd([0, .02, .11], .095, c),
        ...two((q) => [.05, .0, -.04].map((z) => rod([q * .03, -.05, z], [q * .065, -.12, z + z * .3], .012, d))),
      ]),
    );
    wings(
      (
        q,
      ) => [
        [S(), pale, [q * .19, .03, .03], [.19, .01, .058], [0, -q * .12, q * .16], 0],
        [S(), pale, [q * .16, .01, -.055], [.155, .01, .046], [0, q * .28, q * .08], 0],
        ...[.12, .2].map((x) => [SS(), lerpC(c, '#ffffff', .45), [q * x, .044, .03], [.05, .004, .006], [0, -q * .12, q * .16], 0]),
      ],
      .055,
    );
    return g;
  }
  if (k === 'glowbug') {
    const f = '#ffcf5e', b = '#6a4c3f';
    g.add(
      mesh([
        [S(), b, [0, 0, -.01], [.08, .076, .1]],
        [TO(.3), dk, [0, 0, -.06], [.065, .062, .08], U0, 0],
        ...hd([0, .035, .1], .1, f, { feel: dk }),
        [HS(), b, [0, .068, .08], [.104, .082, .092]],
        [S(), b, [0, .1, .165], [.03, .03, .03]],
        ...two((q) => [.03, -.03].map((z) => rod([q * .03, -.06, z], [q * .055, -.13, z + .02], .012, dk))),
      ]),
    );
    const lt = new T.Mesh(build([[S(), '#ffe98a', [0, -.012, -.145], [.085, .08, .095], U0, 0]]), mat({ emissive: new T.Color('#ffcf3a'), emissiveIntensity: .85 })),
      halo = new T.Mesh(
        build([[S(), '#ffe27a', [0, -.012, -.145], .17, U0, 0]]),
        mat({ transparent: true, opacity: .24, depthWrite: false, emissive: new T.Color('#ffc62e'), emissiveIntensity: .8 }, 0, 0),
      );
    halo.userData.noThumb = 1;
    g.add(lt);
    g.halo = halo;
    g.add(halo);
    wings(
      (
        q,
      ) => [
        [S(), '#8a6a58', [q * .09, .035, -.05], [.1, .012, .052], [0, q * .6, q * .4], 0],
        [S(), '#f4e3b8', [q * .085, .01, -.085], [.09, .01, .045], [0, q * .8, q * .2], 0],
      ],
      .06,
    );
    return g;
  }
  if (k === 'snail') {
    const b = '#ffe8cc', d = lerpC(c, '#a2543a', .32);
    g.add(
      mesh([
        [S(), b, [0, .045, .0], [.09, .055, .27]],
        [S(), b, [0, .11, .17], [.08, .12, .08]],
        ...hd([0, .225, .185], .098, b),
        ...two((q) => [rod([q * .04, .3, .18], [q * .058, .385, .19], .014, b), [S(), b, [q * .058, .4, .19], .027]]),
        [HS(), c, [0, .215, -.075], [.115, .18, .18]],
        ...two((
          q,
        ) => [
          [TO(.24), d, [q * .082, .215, -.075], [.115, .115, .11], [0, 1.571, 0]],
          [S(), c, [q * .095, .215, -.075], [.03, .085, .085]],
          [TO(.3), d, [q * .114, .22, -.07], [.05, .05, .07], [0, 1.571, 0]],
          [S(), lerpC(c, '#ffffff', .3), [q * .118, .222, -.068], .024],
        ]),
      ]),
    );
    return g;
  }
  if (k === 'worm') {
    const d = lerpC(c, '#5d8a2f', .16);
    g.add(mesh([
      ...[0, 1, 2, 3, 4].flatMap((i) => {
        const z = -.33 + i * .093, r = .075 + .012 * i;
        return [
          [S(), i % 2 ? d : c, [0, r * .95 + .02, z], [r, r * .95, .075]],
          ...two((
            q,
          ) => [[SS(), lerpC(c, '#ffffff', .5), [q * r * .8, r * 1.35 + .02, z], [.012, .018, .018], U0, 0], [S(), d, [q * r * .6, .022, z], [.026, .024, .026]]]),
        ];
      }),
      ...two((q) => [[S(), d, [q * .095, .13, .09], [.024, .024, .03]]]),
      ...hd([0, .24, .1], .135, lerpC(c, '#ffffff', .06), { feel: c }),
    ]));
    return g;
  }
  if (k === 'beetle') {
    const d = lerpC(c, '#4a2414', .3), b = lerpC(c, '#6e3018', .25);
    g.add(
      mesh([
        [S(), b, [0, .14, -.09], [.165, .125, .19]],
        [S(), d, [0, .142, -.092], [.007, .128, .194], U0, 0],
        [S(), c, [0, .14, .06], [.14, .115, .1]],
        [CO(), c, [0, .27, .075], [.03, .07, .03], [.4, 0, 0]],
        ...hd([0, .115, .16], .09, c),
        [S(), c, [0, .185, .2], [.04, .05, .045]],
        rod([0, .19, .215], [0, .345, .285], .026, c),
        rod([0, .335, .28], [-.05, .42, .27], .019, c),
        rod([0, .335, .28], [.05, .42, .27], .019, c),
        [SS(), c, [-.052, .424, .27], .021],
        [SS(), c, [.052, .424, .27], .021],
        ...legs(.2, [.1, -.04, -.17], .085, d, .02),
      ]),
    );
    return g;
  }
  if (k === 'jewel') {
    const d = lerpC(c, '#0d4a56', .3);
    g.add(
      mesh([
        [S(), c, [0, .13, -.08], [.15, .115, .2]],
        ...two((q) => [[S(), '#e0565b', [q * .07, .168, -.08], [.027, .075, .172], [0, 0, -q * .45], 0]]),
        [S(), d, [0, .132, -.082], [.007, .118, .204], U0, 0],
        [S(), lerpC(c, '#ffffff', .08), [0, .13, .075], [.125, .1, .085]],
        ...hd([0, .115, .165], .088, c, { feel: d }),
        ...legs(.185, [.1, -.03, -.16], .08, d, .018),
      ]),
    );
    return g;
  }
  if (k === 'ladybug') {
    const b = '#4a3f4a';
    g.add(
      mesh([
        [S(), b, [0, .075, -.04], [.165, .07, .185]],
        [S(), c, [0, .1, -.05], [.17, .15, .185]],
        [S(), '#3b2f3a', [0, .102, -.052], [.008, .153, .189], U0, 0],
        ...[[-.085, .215, .03], [.085, .215, .03], [-.095, .195, -.12], [.095, .195, -.12], [.148, .125, -.03], [-.148, .125, -.03]].map((
          p,
        ) => [SS(), '#3b2f3a', p, [.036, .026, .036], U0, 0]),
        ...hd([0, .115, .155], .098, b, { feel: '#3b2f3a', eye: '#1d151c', lip: '#f0a9a0' }),
        ...two((q) => [[SS(), wh, [q * .044, .127, .236], [.019, .026, .007], [0, q * .4, 0], 0]]),
        ...legs(.17, [.08, -.05, -.15], .05, '#3b2f3a', .017),
      ]),
    );
    return g;
  }
  const d = lerpC(c, '#2f6b34', .25);
  g.add(
    mesh([
      [S(), c, [0, .16, -.06], [.085, .08, .21], [.12, 0, 0]],
      ...two((q) => [[LE(), d, [q * .035, .2, .05], [.07, .33, .09], [-1.45, 0, q * .1]]]),
      [S(), lerpC(c, '#ffffff', .08), [0, .17, .06], [.095, .095, .075]],
      ...hd([0, .225, .155], .108, lerpC(c, '#ffffff', .1), { feel: d }),
      ...two((
        q,
      ) => [
        rod([q * .085, .17, -.06], [q * .135, .33, -.16], .03, c),
        [SS(), c, [q * .135, .335, -.16], .031],
        rod([q * .135, .33, -.16], [q * .14, .03, -.24], .02, d),
        [SS(), d, [q * .14, .018, -.215], [.022, .018, .05]],
        rod([q * .05, .13, .1], [q * .12, .03, .14], .018, c),
        [SS(), c, [q * .125, .018, .155], [.02, .017, .034]],
        rod([q * .05, .13, .0], [q * .125, .03, .0], .018, c),
        [SS(), c, [q * .13, .018, .012], [.02, .017, .034]],
      ]),
    ]),
  );
  return g;
}
const BIG = { donkey: 1.16, fox: 1.12, deer: 1.16, hen: 1.05, peacock: 1.12, eagle: 1.06 };
function mate(k) {
  const g = new T.Group(),
    body = [],
    head = [],
    leg = (c, h, x = .15, z = .2, w = .075) => [[-x, z], [x, z], [-x, -z], [x, -z]].forEach(([a, b]) => body.push([C(.9, 1), c, [a, h / 2, b], [w, h, w]])),
    mz = (c, y, z, s = 1) =>
      head.push(
        [S(), c, [0, y, z], [.12 * s, .09 * s, .1 * s]],
        [SS(), DARK, [0, y + .045 * s, z + .09 * s], [.03 * s, .02 * s, .015 * s], , 0],
        ...smile(z + .085 * s, y - .005, .9 * s),
      );
  let hy = .6, hz = .34;
  const four = (x, z, f) => [[-x, z], [x, z], [-x, -z], [x, -z]].forEach(([a, b]) => body.push(...f(a, b))),
    whisk = (y, z, w, c) => {
      for (const q of [-1, 1]) for (const t of [-1, 1]) head.push(rod([q * .06 * w, y + t * .008, z], [q * .16 * w, y + t * .028 + .01, z - .03], .004, c, 0));
    };
  if (k === 'sheep') {
    const c = '#f3cfae', b = '#fff0cd';
    leg('#6b5448', .24, .13, .18, .06);
    four(.13, .18, (x, z) => [[C(.85, 1), '#3f3029', [x, .03, z + .005], [.068, .06, .074]], [S(), b, [x, .21, z], [.095, .075, .095]]]);
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4, y = (i / 33 * 2 - 1) * .86, q = Math.sqrt(1 - y * y), w = i % 4 ? .115 : .14;
      body.push([S(), ['#fff0cd', '#f7e3b8', '#fff3d8', '#ffe9bd'][i % 4], [Math.cos(a) * q * .245, .42 + y * .21, Math.sin(a) * q * .345 - .04], w]);
    }
    body.push(
      [S(), b, [0, .42, -.04], [.27, .24, .37]],
      [S(), b, [0, .46, -.43], [.09, .085, .08]],
      [TO(.12), '#d9434f', [0, .42, .27], [.17, .17, .2], [1.1, 0, 0], 0],
      [S(), '#ffd23f', [0, .3, .36], .042, , 0],
      [SS(), '#a87a1f', [0, .28, .395], [.012, .02, .01], , 0],
    );
    hy = .5;
    head.push(
      [HS(), c, [0, .1, 0], [.21, .21, .2]],
      ...[-1, 1].flatMap((
        q,
      ) => [[S(), c, [q * .25, .14, -.03], [.115, .055, .07], [0, 0, -q * .35]], [S(), '#f0a598', [q * .255, .138, .005], [.08, .032, .05], [0, 0, -q * .35], 0]]),
      ...Array.from({ length: 10 }, (_, i) => [S(), i % 2 ? b : '#f7e3b8', [Math.cos(i * .628) * .125, .27 + .02 * (i % 2), Math.sin(i * .628) * .09 - .05], .082]),
      [S(), b, [0, .33, -.04], .1],
      ...face(.185, .13, .09, .95),
    );
    mz('#ffe6d0', .03, .15, .75);
  }
  if (k === 'lion') {
    const c = '#f0b65a', m = '#b9693a', n = '#a55a30';
    leg(c, .26, .15, .2, .08);
    four(
      .15,
      .2,
      (
        x,
        z,
      ) => [
        [S(), c, [x, .045, z + .035], [.1, .06, .115]],
        ...[-1, 0, 1].map((q) => [S(), '#fbe0ad', [x + q * .045, .035, z + .125 - Math.abs(q) * .015], [.03, .03, .03]]),
      ],
    );
    body.push(
      [S(), c, [0, .42, -.04], [.24, .23, .36]],
      [S(), '#fbe0ad', [0, .36, .12], [.17, .17, .18]],
      [S(), c, [-.13, .36, -.2], [.13, .16, .15]],
      [S(), c, [.13, .36, -.2], [.13, .16, .15]],
      rod([0, .45, -.36], [0, .62, -.56], .028, c),
      ...[0, 1, 2, 3].map((i) => [LE(), i % 2 ? m : n, [0, .6, -.55], [.09, .2, .1], [-.8, i * 1.571, 0]]),
    );
    hy = .56;
    for (let i = 0; i < 14; i++) {
      const a = i * .4488;
      head.push([LE(), i % 2 ? m : n, [Math.cos(a) * .17, .17 + Math.sin(a) * .17, -.06], [.13, .3, .16], [.25 * Math.sin(a), -.25 * Math.cos(a), a - 1.571], .3]);
    }
    for (let i = 0; i < 13; i++) {
      const a = i * .4833 + .2;
      head.push([S(), i % 2 ? m : '#c67a45', [Math.cos(a) * .235, .17 + Math.sin(a) * .235, .0], [.115, .115, .1]]);
    }
    head.push(
      [S(), m, [0, .17, -.12], [.3, .3, .18]],
      [HS(), c, [0, .17, .05], [.255, .235, .21]],
      ...[-1, 1].flatMap((q) => [[S(), c, [q * .2, .385, .04], .078], [S(), '#fbd9b0', [q * .2, .385, .085], [.048, .048, .04], , 0]]),
      ...[-1, 0, 1].map((q) => [S(), q ? m : n, [q * .085, .395 - .012 * Math.abs(q), .13], [.07, .05, .075], [.5, 0, -q * .5]]),
      ...face(.245, .2, .11, 1.05),
    );
    mz('#fff0d0', .09, .21, .95);
    whisk(.1, .29, 1.05, '#fffaf0');
  }
  if (k === 'camel') {
    const c = '#e0b077', d = '#c58d52', r = '#c1673f', y = '#ffd66b';
    four(
      .16,
      .25,
      (
        x,
        z,
      ) => [
        [C(1, .75), c, [x, .38, z], [.078, .26, .078]],
        [S(), d, [x, .27, z + .01], [.068, .055, .068]],
        [C(.9, 1), c, [x, .14, z], [.055, .24, .055]],
        [S(), '#a87443', [x - .025, .035, z + .03], [.045, .04, .07]],
        [S(), '#a87443', [x + .025, .035, z + .03], [.045, .04, .07]],
      ],
    );
    body.push(
      [S(), c, [0, .66, -.06], [.27, .25, .45]],
      [S(), d, [0, 1.0, -.1], [.2, .3, .22]],
      [S(), '#a87443', [0, 1.22, -.1], [.11, .12, .12]],
      [S(), '#a87443', [.03, 1.31, -.1], [.05, .06, .05]],
      [S(), c, [0, .82, .42], [.12, .36, .13], [.45, 0, 0]],
      [S(), d, [0, .62, .4], [.09, .15, .1]],
      rod([0, .72, -.48], [0, .47, -.58], .022, d),
      ...[0, 1, 2].map((i) => [LE(), '#a87443', [0, .5, -.57], [.05, .14, .06], [Math.PI - .2, i * 2.1, 0]]),
      [RB(.6, .1, .44, .04), r, [0, .8, -.1]],
      [RB(.61, .05, .12, .02), y, [0, .79, -.1], U0, U0, 0],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [RB(.04, .24, .42, .018), r, [q * .29, .69, -.1], U0, [0, 0, q * .1]],
        [RB(.045, .035, .425, .012), y, [q * .296, .62, -.1], U0, [0, 0, q * .1], 0],
        [RB(.045, .024, .425, .01), '#fff1dc', [q * .292, .7, -.1], U0, [0, 0, q * .1], 0],
        ...[-.26, -.18, -.1, -.02, .06].flatMap((z) => [[SS(), y, [q * .305, .565, z], .022, , 0], [CO(), r, [q * .306, .525, z], [.022, .06, .022], , 0]]),
      ]),
      [TO(.1), r, [0, .94, .45], [.125, .125, .17], [1.95, 0, 0], 0],
      ...[-2, -1, 0, 1, 2].map((i) => [CO(), i % 2 ? y : r, [i * .045, .86 - .0 * i, .575 - .012 * i * i], [.022, .07, .022], , 0]),
    );
    hy = 1.06;
    hz = .58;
    head.push(
      [HS(), c, [0, .1, -.02], [.18, .17, .19]],
      ...[0, 1, 2, 3, 4].map((i) => [S(), i % 2 ? d : '#b67c45', [(i - 2) * .045, .265 + .015 * (i % 2), -.03], [.06, .06, .075]]),
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), c, [q * .18, .2, -.07], [.06, .045, .03], [0, 0, -q * .5]],
        [S(), '#f0a598', [q * .183, .2, -.05], [.04, .026, .02], [0, 0, -q * .5], 0],
        ...[0, 1].map((i) => [SS(), DARK, [q * (.125 + i * .018), .196 - i * .014, .143 - i * .008], [.022, .006, .008], [0, q * .4, q * (.5 + i * .2)], 0]),
      ]),
      ...face(.15, .15, .095, .85),
      [S(), '#f0d3a8', [0, .0, .16], [.14, .11, .17]],
      [SS(), DARK, [-.04, .04, .31], [.014, .02, .01], , 0],
      [SS(), DARK, [.04, .04, .31], [.014, .02, .01], , 0],
      ...smile(.315, -.02, 1.1),
      [TO(.16), r, [0, .04, .1], [.165, .13, .14], [0, 0, 0], 0],
      ...[-1, 1].flatMap((q) => [[SS(), y, [q * .165, .05, .1], .026, , 0], [CO(), y, [q * .17, -.03, .1], [.024, .1, .024], , 0]]),
    );
  }
  if (k === 'dove' || k === 'raven' || k === 'sparrow') {
    const sp = k === 'sparrow',
      dv = k !== 'raven',
      c = sp ? '#f0ab82' : dv ? '#ffffff' : '#464859',
      d = sp ? '#c57f58' : lerpC(c, dv ? '#9db3cc' : '#20243a', .3),
      e = sp ? '#e2a07a' : lerpC(c, dv ? '#c9d8ea' : '#6f78a8', .45),
      f = dv ? '#ff9f5a' : '#6a5a5f';
    body.push(
      [S(), c, [0, .18, 0], [.15, .14, .22]],
      [S(), sp ? '#fff0dd' : dv ? '#f3f7fc' : '#5a6086', [0, .15, .09], [.12, .11, .14]],
      ...[-1, 0, 1].map((q) => [LE(), q ? d : e, [q * .02, .2, -.14], [.08, .3 - .03 * Math.abs(q), .1], [-1.75, 0, q * .32, 'YXZ']]),
    );
    for (const q of [-1, 1]) {
      body.push(
        [SS(), f, [q * .05, .045, .02], [.012, .05, .012]],
        ...[-1, 0, 1].map((t) => [SS(), f, [q * .05 + t * .022, .004, .05], [.01, .01, .032], [0, t * .5, 0], 0]),
      );
    }
    hy = .3;
    hz = .13;
    head.push(
      [S(), c, [0, .05, 0], .125],
      ...(dv
        ? [[S(), sp ? '#fff0dd' : '#dfe9f5', [0, -.03, .02], [.1, .05, .1], U0, 0], ...(sp ? [[S(), '#b86f4a', [0, .115, -.01], [.105, .07, .105]]] : [])]
        : [-1, 0, 1].map((q) => [LE(), d, [q * .025, .14, -.03], [.035, .09, .05], [-.7, 0, -q * .4]])),
      [CO(), dv ? '#ff9f5a' : '#2f2935', [0, .045, .16], [.036, .11, .032], [1.62, 0, 0]],
      [CO(), dv ? '#f08a45' : '#453d4a', [0, .022, .145], [.026, .075, .02], [1.5, 0, 0]],
      ...face(.1, .08, .055, .62),
    );
    if (dv && !sp) {
      head.push(
        rod([-.05, .0, .22], [.13, .045, .22], .007, '#7a9a55'),
        ...[-2, -1, 1, 2].map((i) => [LE(), i % 2 ? '#8fb35f' : '#a5c877', [i * .032 + .03, .01 + i * .012, .22], [.03, .085, .05], [.2, 0, i > 0 ? -.7 : .9]]),
      );
    }
    for (const q of [-1, 1]) {
      const w = mesh(
        Object.assign([...[0, 1, 2, 3].map((i) => [LE(), i % 2 ? d : e, [q * .03 * i, 0, -.045 * i + .03], [.075, .36 - .055 * i, .1], [0, 0, -q * (1.5 + .1 * i)]]), [
          LE(),
          c,
          [0, .012, .03],
          [.1, .24, .1],
          [0, 0, -q * 1.45],
        ]], { fine: 1 }),
      );
      w.position.set(q * .1, .24, 0);
      g[q < 0 ? 'wl' : 'wr'] = w;
      g.add(w);
    }
  }
  const muz = (c, y, z, w, h, d, ny = .03) =>
    head.push([S(), c, [0, y, z], [w, h, d]], [SS(), DARK, [0, y + h * .55 + ny * 0, z + d * .82], [.03, .021, .018], U0, 0], ...smile(z + d * .93, y - .012, .8));
  if (k === 'donkey') {
    const c = '#a3a1af', d = '#5a5564', e = '#f5e4d2', r = '#d2504f';
    four(.12, .2, (x, z) => [[C(.95, 1), c, [x, .2, z], [.066, .26, .066]], [C(.92, 1), d, [x, .045, z], [.074, .09, .074]]]);
    body.push(
      [S(), c, [0, .44, -.05], [.2, .19, .34]],
      [S(), c, [0, .6, .23], [.13, .2, .13], [.45, 0, 0]],
      [RB(.36, .05, .32, .024), r, [0, .625, -.08]],
      [RB(.3, .035, .05, .014), '#ffd66b', [0, .645, .06], U0, U0, 0],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [RB(.045, .23, .31, .02), r, [q * .195, .5, -.08], U0, [0, 0, q * .12]],
        [RB(.05, .03, .31, .012), '#ffd66b', [q * .209, .41, -.08], U0, [0, 0, q * .12], 0],
      ]),
      ...[0, 1, 2, 3, 4].map((i) => [S(), d, [0, .9 - i * .075, .13 - i * .02], [.05, .062, .055]]),
      rod([0, .5, -.37], [0, .3, -.47], .02, c),
      [S(), d, [0, .25, -.48], [.05, .09, .05]],
    );
    hy = .7;
    hz = .32;
    head.push(
      [HS(), c, [0, .1, 0], [.205, .2, .19]],
      ...[-1, 1].flatMap((
        q,
      ) => [[S(), c, [q * .125, .37, -.03], [.062, .18, .045], [-.08, 0, -q * .18]], [S(), '#f4b3ad', [q * .128, .37, .004], [.036, .13, .025], [-.08, 0, -q * .18], 0]]),
      ...[[0, .3, .05], [-.06, .285, .03], [.06, .29, .03], [0, .31, -.05]].map((q) => [S(), d, q, [.055, .05, .06]]),
      ...face(.175, .135, .1, 1),
      [S(), e, [0, .0, .14], [.155, .115, .135]],
      ...[-1, 1].map((q) => [SS(), '#8a6f66', [q * .052, .035, .262], [.016, .02, .01], U0, 0]),
      ...smile(.268, -.028, 1.25),
    );
  }
  if (k === 'fox') {
    const c = '#f28b3c', w = '#fff3e2', d = '#5e3c33';
    four(
      .105,
      .15,
      (x, z) => [[C(.95, 1), c, [x, .19, z], [.056, .14, .056]], [S(), d, [x, .07, z], [.062, .09, .062]], [S(), d, [x, .032, z + .025], [.062, .036, .078]]],
    );
    body.push(
      [S(), c, [0, .33, -.05], [.165, .155, .27]],
      [S(), w, [0, .33, .15], [.115, .145, .1]],
      ...[-1, 0, 1].map((q) => [S(), w, [q * .055, .235 - Math.abs(q) * -.02, .2], [.045, .055, .04]]),
      [S(), c, [0, .4, -.36], [.1, .1, .17], [.5, 0, 0]],
      [S(), c, [0, .54, -.5], [.13, .17, .14], [.35, 0, 0]],
      [S(), w, [0, .71, -.52], [.088, .12, .09], [-.15, 0, 0]],
    );
    hy = .5;
    hz = .2;
    head.push(
      [HS(), c, [0, .12, 0], [.245, .2, .2]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), w, [q * .13, .045, .055], [.135, .095, .13]],
        [CO(), c, [q * .15, .345, -.02], [.09, .2, .055], [0, 0, -q * .22]],
        [CO(), d, [q * .166, .405, -.02], [.058, .115, .045], [0, 0, -q * .22]],
        [CO(), w, [q * .146, .32, .022], [.052, .13, .02], [0, 0, -q * .22], 0],
      ]),
      ...face(.185, .14, .105, 1.05),
    );
    muz(w, .04, .165, .085, .065, .09);
  }
  if (k === 'deer') {
    const c = '#c48e60', e = '#f7e0c6', h = '#5f4236', a = '#efd6ab';
    four(.105, .18, (x, z) => [[C(.95, 1), c, [x, .23, z], [.05, .34, .05]], [C(.92, 1), h, [x, .04, z], [.056, .08, .056]]]);
    body.push(
      [S(), c, [0, .46, -.04], [.17, .165, .29]],
      [S(), e, [0, .42, .16], [.115, .13, .1]],
      [S(), c, [0, .62, .19], [.105, .2, .105], [.3, 0, 0]],
      [S(), c, [0, .6, -.32], [.055, .1, .05], [-.5, 0, 0]],
      [S(), e, [0, .6, -.345], [.035, .075, .03], [-.5, 0, 0]],
      ...[[-.09, .605, -.02], [.08, .61, -.06], [-.05, .62, -.14], [.1, .575, -.18], [-.12, .56, -.16], [.13, .55, .02], [0, .605, -.24], [-.13, .53, .04]].map((
        q,
      ) => [SS(), e, q, [.028, .02, .028], U0, 0]),
    );
    hy = .74;
    hz = .25;
    head.push(
      [HS(), c, [0, .1, 0], [.205, .19, .185]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), c, [q * .235, .19, -.03], [.12, .065, .04], [0, -q * .25, q * .35]],
        [S(), '#fbd6bd', [q * .24, .19, -.005], [.085, .04, .025], [0, -q * .25, q * .35], 0],
        [S(), e, [q * .1, .125, .115], [.075, .08, .08]],
        rod([q * .075, .26, -.02], [q * .115, .43, -.04], .022, a),
        rod([q * .1, .35, -.03], [q * .04, .42, .02], .017, a),
        rod([q * .115, .41, -.04], [q * .17, .5, -.03], .018, a),
        [SS(), a, [q * .04, .425, .02], .019],
        [SS(), a, [q * .115, .445, -.04], .021],
        [SS(), a, [q * .172, .505, -.03], .02],
      ]),
      ...[-1, 0, 1].map((q) => [SS(), e, [q * .05, .275 - .012 * Math.abs(q), .055], [.02, .012, .02], U0, 0]),
      ...face(.19, .125, .105, 1.05),
    );
    muz(e, .015, .145, .095, .075, .1);
  }
  if (k === 'hen') {
    const c = '#fffdf6', e = '#f3ebdd', o = '#ffb02e', r = '#e2434b';
    const feet = (x, z, s) =>
      [-1, 1].flatMap((
        q,
      ) => [
        rod([x + q * .07 * s, .09 * s, z], [x + q * .07 * s, .015, z], .014 * s, o, 0),
        ...[-1, 0, 1].map((t) => [SS(), o, [x + q * .07 * s + t * .026 * s, .012, z + .035 * s], [.013 * s, .012 * s, .036 * s], [0, t * .5, 0], 0]),
      ]);
    body.push(
      [S(), c, [0, .27, -.02], [.205, .195, .225]],
      [S(), c, [0, .4, .05], [.155, .16, .15]],
      ...Array.from(
        { length: 12 },
        (_, i) => [S(), i % 2 ? c : e, [Math.sin(i * .5236) * .165, .36 - .012 * Math.cos(i * .5236), .045 + Math.cos(i * .5236) * .155], [.055, .045, .045]],
      ),
      ...[-1, 1].flatMap((q) => [[S(), e, [q * .195, .28, -.05], [.05, .115, .145], [.25, 0, 0]], [S(), c, [q * .205, .25, -.12], [.045, .075, .1], [.4, 0, 0]]]),
      ...[-2, -1, 0, 1, 2].map((q) => [S(), q % 2 ? e : c, [q * .05, .43 - .02 * Math.abs(q), -.235], [.045, .13, .055], [-.55, 0, -q * .22]]),
      ...feet(0, .02, 1),
      ...[[-.34, .16], [.3, .26], [.4, -.02]].flatMap((
        [x, z],
      ) => [
        [S(), '#ffd94f', [x, .085, z], [.075, .075, .08]],
        [S(), '#ffe06a', [x, .175, z + .015], .068],
        [CO(), o, [x, .17, z + .09], [.018, .036, .016], [1.6, 0, 0], 0],
        ...[-1, 1].flatMap((
          q,
        ) => [
          [SS(), DARK, [x + q * .03, .19, z + .075], [.011, .015, .008], U0, 0],
          [SS(), CHEEK, [x + q * .045, .166, z + .066], [.012, .008, .006], U0, 0],
          [S(), '#ffcf3a', [x + q * .07, .09, z], [.02, .04, .045]],
        ]),
        ...feet(x, z, .42),
      ]),
    );
    hy = .5;
    hz = .07;
    head.push(
      [S(), c, [0, .08, 0], [.145, .145, .135]],
      [S(), r, [0, .245, .03], [.032, .055, .04]],
      [S(), r, [0, .26, -.025], [.034, .065, .042]],
      [S(), r, [0, .23, -.08], [.03, .05, .035]],
      [CO(), o, [0, .075, .155], [.042, .075, .034], [1.6, 0, 0]],
      ...[-1, 1].map((q) => [S(), r, [q * .024, .015, .135], [.024, .042, .02]]),
      ...face(.12, .105, .07, .85),
    );
  }
  if (k === 'frog') {
    const c = '#8ed068', e = '#d9f0ae';
    body.push(
      [S(), c, [0, .17, -.03], [.2, .165, .21]],
      [S(), e, [0, .155, .07], [.145, .13, .125]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), c, [q * .19, .11, -.08], [.085, .1, .135], [0, q * .3, 0]],
        [S(), c, [q * .125, .09, .13], [.04, .09, .045], [-.15, 0, q * .12]],
        ...[-1, 0, 1].flatMap((
          t,
        ) => [
          [SS(), c, [q * .15 + t * .032, .016, .19], [.018, .015, .038], [0, t * .5, 0]],
          [SS(), c, [q * .235 + t * .034, .016, .03], [.018, .015, .04], [0, t * .5 + q * .3, 0]],
        ]),
      ]),
    );
    hy = .27;
    hz = .06;
    head.push(
      [HS(), c, [0, .08, .0], [.235, .155, .185]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), c, [q * .13, .205, .03], [.085, .085, .08]],
        [SS(), DARK, [q * .135, .215, .1], [.042, .05, .02], [0, q * .2, 0], 0],
        [SS(), '#fff', [q * .135 + .014, .235, .118], [.013, .013, .008], U0, 0],
        [SS(), '#f7b48f', [q * .165, .06, .148], [.032, .022, .012], [0, q * .7, 0], 0],
        [SS(), '#5f9a45', [q * .022, .115, .183], [.006, .006, .005], U0, 0],
      ]),
      [TO(.13, Math.PI), '#4e7a3c', [0, .075, .178], [.085, .04, .05], [.15, 0, Math.PI], 0],
    );
  }
  if (k === 'eagle') {
    const c = '#8f5f41', d = '#75492f', w = '#fffdf6', o = '#ffb52e';
    body.push(
      [S(), c, [0, .29, 0], [.19, .2, .185]],
      ...[0, 1, 2].flatMap((r) =>
        Array.from(
          { length: 3 + r % 2 },
          (_, i) => [S(), (i + r) % 2 ? d : lerpC(c, '#ffffff', .08), [(i - (2 + r % 2) / 2) * .085, .37 - r * .07, .145 + .012 * r], [.05, .045, .03]],
        )
      ),
      ...Array.from({ length: 12 }, (_, i) => [S(), i % 2 ? w : '#f0ead9', [Math.sin(i * .5236) * .135, .455, Math.cos(i * .5236) * .13 + .01], [.05, .06, .04]]),
      ...[-1, 0, 1].map((q) => [LE(), q ? '#f0ead9' : w, [q * .03, .2, -.13], [.1, .28, .1], [-1.9, 0, q * .3, 'YXZ']]),
      ...[-1, 1].flatMap((
        q,
      ) => [[S(), d, [q * .075, .12, .01], [.055, .07, .06]], ...[-1, 0, 1].map((t) => [SS(), o, [q * .08 + t * .032, .02, .055], [.02, .02, .045], [0, t * .5, 0]])]),
    );
    hy = .52;
    hz = .02;
    head.push(
      [HS(), w, [0, .08, 0], [.165, .16, .155]],
      [S(), w, [0, .21, -.07], [.05, .04, .07], [.4, 0, 0]],
      [S(), o, [0, .07, .165], [.05, .045, .065]],
      [CO(), o, [0, .035, .215], [.036, .075, .034], [2.75, 0, 0]],
      ...face(.142, .115, .075, .95),
      ...[-1, 1].map((q) => [S(), w, [q * .075, .16, .125], [.045, .016, .03], [0, 0, -q * .3]]),
    );
    for (const q of [-1, 1]) {
      const w2 = mesh(
        Object.assign([...[0, 1, 2, 3].map((i) => [S(), i % 2 ? c : d, [q * (.17 - .018 * i), 0, -.05 * i + .05], [.17 - .018 * i, .026, .05]]), [
          S(),
          lerpC(c, '#ffffff', .06),
          [q * .09, .014, .045],
          [.1, .035, .075],
        ]], { fine: 1 }),
      );
      w2.position.set(q * .14, .37, -.01);
      g[q < 0 ? 'wl' : 'wr'] = w2;
      g.add(w2);
    }
  }
  if (k === 'peacock') {
    const c = '#2aa3a6', d = '#1e8792', l = '#7fd6c2', b = '#c9a27e';
    body.push(
      [S(), c, [0, .29, -.01], [.15, .15, .195]],
      [S(), c, [0, .42, .1], [.08, .16, .085], [.25, 0, 0]],
      [S(), '#79c47a', [0, .38, -.13], [.12, .11, .07]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), d, [q * .14, .3, -.03], [.045, .09, .13], [.25, 0, 0]],
        [S(), l, [q * .155, .29, -.07], [.03, .055, .09], [.3, 0, 0]],
        rod([q * .055, .16, 0], [q * .055, .015, 0], .012, b, 0),
        ...[-1, 0, 1].map((t) => [SS(), b, [q * .055 + t * .024, .011, .03], [.011, .01, .034], [0, t * .5, 0], 0]),
      ]),
      ...Array.from({ length: 9 }, (_, i) => i - 4).flatMap((i) => {
        const a = i * .33, x = Math.sin(a), y = Math.cos(a), r = .5 + .02 * (i % 2);
        return [
          [LE(), i % 2 ? '#3fb2a0' : '#58bf95', [x * .05, .33 + y * .04, -.16 - .004 * Math.abs(i)], [.115, r, .05], [-.12, 0, -a]],
          [S(), '#c8ec8a', [x * .4, .33 + y * .4, -.13], [.055, .062, .018], [-.12, 0, -a], 0],
          [S(), '#3f74cf', [x * .405, .33 + y * .405, -.115], [.032, .038, .016], [-.12, 0, -a], 0],
          [SS(), '#1f3f8a', [x * .4, .33 + y * .4, -.102], [.016, .018, .01], [-.12, 0, -a], 0],
        ];
      }),
    );
    hy = .55;
    hz = .14;
    head.push(
      [HS(), c, [0, .06, 0], [.125, .12, .115]],
      ...[-1, 1].map((q) => [S(), '#c5efe8', [q * .06, .07, .075], [.05, .052, .04]]),
      ...face(.112, .075, .062, .85),
      [CO(), '#f3d3a8', [0, .035, .135], [.03, .065, .026], [1.65, 0, 0]],
      ...[-1, 0, 1].flatMap((
        q,
      ) => [rod([q * .012, .17, -.01], [q * .06, .285 - .015 * Math.abs(q), -.02], .007, d, 0), [S(), c, [q * .062, .3 - .015 * Math.abs(q), -.02], .024]]),
    );
  }
  if (k === 'whale') {
    const c = '#42569f', e = '#fff4e2', d = '#33457f';
    body.push(
      [HS(), c, [0, .27, -.02], [.34, .27, .4]],
      [HS(), e, [0, .2, .035], [.305, .215, .36]],
      [S(), c, [0, .32, -.38], [.12, .11, .16], [.4, 0, 0]],
      [S(), c, [0, .41, -.5], [.06, .1, .065], [-.6, 0, 0]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), c, [q * .095, .525, -.55], [.115, .03, .06], [-.3, q * .45, q * .35]],
        [S(), c, [q * .17, .545, -.585], [.05, .022, .035], [-.3, q * .7, q * .5]],
        [S(), d, [q * .35, .17, .05], [.15, .032, .085], [0, q * .35, -q * .5]],
      ]),
      [S(), d, [0, .53, -.1], [.03, .095, .07], [-.6, 0, 0]],
      [S(), d, [0, .585, -.15], [.02, .05, .04], [-.9, 0, 0]],
    );
    hy = .27;
    hz = 0;
    head.push(
      ...[-1, 1].flatMap((
        q,
      ) => [
        [SS(), DARK, [q * .215, .035, .29], [.034, .045, .022], [0, q * .65, 0], 0],
        [SS(), '#fff', [q * .215 + .012, .052, .311], [.012, .012, .008], U0, 0],
        [SS(), '#f29a9a', [q * .255, -.03, .235], [.03, .018, .014], [0, q * .8, 0], 0],
      ]),
    );
  }
  if (k === 'ants') {
    const c = '#4a4b58', l = lerpC(c, '#ffffff', .14);
    const ant = (z, hd) => {
      const o = hd ? head : body, dz = hd ? 0 : z;
      body.push(
        [S(), c, [0, .1, z - .095], [.062, .058, .08]],
        [S(), l, [0, .095, z], [.042, .04, .045]],
        ...[-1, 1].flatMap((q) => [-.03, 0, .035].map((t) => rod([q * .03, .09, z + t], [q * .095, .012, z + t * 1.9], .008, c, 0))),
      );
      o.push(
        [S(), c, [0, hd ? 0 : .14, dz + .085], [.07, .066, .064]],
        ...[-1, 1].flatMap((
          q,
        ) => [
          [SS(), '#fff', [q * .03, (hd ? 0 : .14) + .014, dz + .138], [.02, .025, .012], U0, 0],
          [SS(), DARK, [q * .03, (hd ? 0 : .14) + .011, dz + .147], [.012, .017, .009], U0, 0],
          [SS(), CHEEK, [q * .048, (hd ? 0 : .14) - .016, dz + .136], [.012, .008, .006], U0, 0],
          rod([q * .025, (hd ? 0 : .14) + .05, dz + .1], [q * .055, (hd ? 0 : .14) + .12, dz + .13], .006, c, 0),
          [SS(), c, [q * .055, (hd ? 0 : .14) + .125, dz + .13], .012, U0, 0],
        ]),
      );
    };
    ant(.27, 1);
    ant(.0);
    ant(-.27);
    body.push(
      [S(), '#7cc15f', [0, .31, -.02], [.13, .018, .25]],
      [S(), '#7cc15f', [0, .312, .17], [.07, .015, .12]],
      rod([0, .325, .24], [0, .325, -.24], .008, '#5f9a45', 0),
      rod([0, .315, .27], [0, .34, .37], .011, '#69a84f', 0),
      rod([0, .2, .0], [0, .29, .0], .007, c, 0),
      rod([0, .2, -.24], [0, .29, -.22], .007, c, 0),
    );
    hy = .14;
    hz = .27;
  }
  if (k === 'lizard') {
    const c = '#8fe0c6', e = '#f3f8d6', d = '#62c2a6';
    body.push(
      [S(), c, [0, .14, -.06], [.125, .105, .25]],
      [S(), e, [0, .115, .02], [.105, .085, .19]],
      ...[-1, 1].flatMap((q) =>
        [.1, -.17].flatMap((
          z,
        ) => [
          rod([q * .09, .14, z], [q * .165, .03, z + .02], .032, c),
          ...[-1, 0, 1].map((t) => [SS(), c, [q * .175 + t * .028, .014, z + .05], [.015, .013, .034], [0, t * .5 + q * .2, 0]]),
        ])
      ),
      ...[-.02, -.1, -.18].map((z, i) => [SS(), d, [i % 2 ? .03 : -.03, .24 - .008 * i, z], [.03, .014, .035], U0, 0]),
      ...Array.from({ length: 13 }, (_, i) => {
        const t = i / 12, a = -1.2 + t * 6.6, r = .115 * (1 - t * .62);
        return [S(), i % 4 === 3 ? d : c, [0, .27 + Math.sin(a) * r, -.36 + Math.cos(a) * -r - .03], [.056 - .034 * t, .056 - .034 * t, .056 - .03 * t]];
      }),
      [S(), c, [0, .13, -.3], [.075, .07, .1]],
    );
    hy = .24;
    hz = .16;
    head.push(
      [HS(), c, [0, .05, .02], [.165, .12, .165]],
      [S(), e, [0, .005, .035], [.145, .075, .15]],
      ...[-1, 1].flatMap((
        q,
      ) => [
        [S(), c, [q * .1, .115, .055], [.06, .06, .06]],
        [SS(), DARK, [q * .112, .12, .106], [.033, .042, .018], [0, q * .4, 0], 0],
        [SS(), '#fff', [q * .112 + .01, .136, .123], [.011, .011, .007], U0, 0],
        [SS(), '#f7b3a5', [q * .125, .035, .135], [.026, .017, .012], [0, q * .7, 0], 0],
      ]),
      [TO(.13, Math.PI), '#4a9c84', [0, .05, .176], [.06, .028, .04], [.15, 0, Math.PI], 0],
    );
  }
  if (BIG[k]) {
    const m = BIG[k];
    head.forEach((p) => {
      p[2] = p[2].map((v) => v * m);
      p[3] = Array.isArray(p[3]) ? p[3].map((v) => v * m) : p[3] * m;
    });
  }
  body.fine = head.fine = 1;
  g.body = mesh(body);
  g.head = mesh(head);
  g.head.position.set(0, hy, hz);
  g.hy = hy;
  g.add(g.body, g.head);
  return g;
}

// ── 바다 생물: 앞은 +z. 몸은 물 위로 반쯤 보인다 ──
function fish(k) {
  const g = new T.Group(), b = [], two = (f) => [-1, 1].flatMap(f), wh = '#ffffff';
  const eyes = (x, y, z, s = 1, a = .75) =>
    two((
      q,
    ) => [
      [SS(), DARK, [q * x, y, z], [.03 * s, .04 * s, .022 * s], [0, q * a, 0], 0],
      [SS(), wh, [q * x + q * .006 * s, y + .015 * s, z + .018 * s], .011 * s, U0, 0],
      [SS(), CHEEK, [q * (x + .012 * s), y - .062 * s, z - .012 * s], [.026 * s, .017 * s, .014 * s], [0, q * a, 0], 0],
    ]);
  const fin = (c, p, s, r) => [S(), c, p, s, r, .2];
  // 보통 물고기: 통통한 몸, 옅은 배, 꼬리, 등과 배와 옆의 지느러미
  const body = (c, d, e, o = {}) => {
    const w = o.w ?? .17, h = o.h ?? .205, l = o.l ?? .27, t = o.t ?? d;
    b.push(
      [HS(), c, [0, .27, 0], [w, h, l]],
      [HS(), e, [0, .225, .035], [w * .93, h * .82, l * .92]],
      [S(), c, [0, .28, -l * .86], [w * .42, h * .44, .11]],
      fin(t, [0, .36, -l - .115], [.02, .05, .115], [.85, 0, 0]),
      fin(t, [0, .21, -l - .115], [.02, .05, .115], [-.85, 0, 0]),
      fin(t, [0, .285, -l - .06], [.022, .055, .07]),
      fin(d, [0, .27 + h * .88, -.02], [.02, h * (o.dh ?? .5), l * .62], [-.12, 0, 0]),
      fin(d, [0, .27 + h * .62, -l * .55], [.02, h * .42, .07], [-.5, 0, 0]),
      fin(d, [0, .27 - h * .8, -l * .42], [.02, h * .42, .075], [.6, 0, 0]),
      ...two((
        q,
      ) => [
        fin(o.sf ?? d, [q * (w + .035), .23, -.015], [.062, .02, .05], [.2, q * .5, q * -.75]),
        fin(d, [q * .06, .27 - h * .95, .05], [.02, .055, .035], [.5, 0, q * .35]),
      ]),
      ...eyes(w * .78, .315, l * .62),
    );
  };
  const lips = (c, z, y = .235, s = 1) =>
    b.push([S(), c, [0, y + .013 * s, z], [.045 * s, .02 * s, .03 * s]], [S(), lerpC(c, '#8a3a3a', .18), [0, y - .014 * s, z - .006], [.037 * s, .017 * s, .026 * s]]);
  if (k === 'tilapia') {
    const c = '#a7abba', d = '#878b9d';
    body(c, d, '#d9dbe4', { dh: .62 });
    lips('#c3c5d0', .262);
    b.push([C(), '#e9b43a', [0, .222, .3], [.048, .016, .048], [1.25, 0, 0]], [C(), '#ffd766', [0, .225, .306], [.034, .016, .034], [1.25, 0, 0], 0]);
    for (const [y, z] of [[.36, .03], [.33, -.05], [.38, -.06], [.3, -.12], [.35, -.14], [.27, -.04]])
      b.push(...two((q) => [[SS(), d, [q * .17 * Math.sqrt(Math.max(.05, 1 - ((y - .27) / .205) ** 2 - (z / .27) ** 2)), y, z], [.008, .02, .024], [0, 0, 0], 0]]));
  }
  if (k === 'clown') {
    const c = '#ff8a2e', d = '#3d3440', w2 = '#fff8ee';
    body(c, c, '#ffa050', { h: .19, w: .165, t: '#ff9a3e' });
    for (const [z, r] of [[.075, .2], [-.08, .195], [-.215, .115]]) {
      b.push(
        [TO(.24), d, [0, .27, z], [r * .8 * Math.sqrt(1 - (z / .31) ** 2), r * .93 * Math.sqrt(1 - (z / .31) ** 2), .085], U0, 0],
        [TO(.3), w2, [0, .27, z], [r * .815 * Math.sqrt(1 - (z / .31) ** 2), r * .945 * Math.sqrt(1 - (z / .31) ** 2), .055], U0, 0],
      );
    }
    b.push(fin(w2, [0, .285, -.4], [.026, .075, .03]), fin(d, [0, .285, -.44], [.024, .09, .022]));
    lips('#ffa862', .262, .24, .85);
  }
  if (k === 'tang') {
    const c = '#3f74e0', d = '#28365f', y = '#ffd23f';
    body(c, d, '#5f90ee', { h: .215, w: .15, t: y, sf: y });
    b.push(...two((q) => [[S(), d, [q * .105, .375, -.03], [.05, .045, .16], [-.18, 0, q * .4], 0], [S(), d, [q * .075, .3, -.17], [.055, .06, .09], [.3, 0, 0], 0]]));
    lips('#6d9bf0', .258, .24, .8);
  }
  if (k === 'yellowtang') {
    const c = '#ffd32e', d = '#f0b81c';
    body(c, d, '#ffe166', { h: .24, w: .14, l: .245, dh: .6 });
    lips('#ffe27a', .24, .245, .8);
  }
  if (k === 'bream') {
    const c = '#f58fa6', d = '#e06f8b';
    body(c, d, '#ffe3e4', { dh: .6 });
    lips('#ffb3bf', .262);
    b.push(
      ...two((
        q,
      ) => [
        [S(), '#8fd4f7', [q * .1, .42, -.05], [.013, .01, .013], U0, 0],
        [S(), '#8fd4f7', [q * .13, .38, -.12], [.012, .01, .012], U0, 0],
        [S(), '#8fd4f7', [q * .125, .4, .05], [.012, .01, .012], U0, 0],
      ]),
    );
  }
  if (k === 'parrot') {
    const c = '#2fb0b0', d = '#1f8f98';
    body(c, d, '#c8f2e2', { dh: .45, t: '#4cc9c0' });
    b.push([S(), '#5fd3cc', [0, .27, .235], [.075, .075, .06]], [S(), '#fff3e2', [0, .252, .29], [.036, .014, .014], U0, 0]);
    lips('#ff9fae', .288, .25, .7);
    b.push(...two((q) => [[S(), '#ff9fae', [q * .145, .3, .06], [.02, .035, .03], [0, q * .3, 0], 0]]));
  }
  if (k === 'puffer') {
    const c = '#ffb08a', e = '#fff0dc';
    b.push([HS(), c, [0, .29, 0], [.255, .245, .25]], [HS(), e, [0, .265, .018], [.246, .225, .244]]);
    for (let i = 0; i < 34; i++) {
      const y = 1 - (i + .5) / 17, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, x = Math.cos(a) * q, z = Math.sin(a) * q;
      if (z > .62 && y > -.35 && y < .5) continue;
      b.push([
        CO(),
        y > .0 ? '#ff9a72' : '#f7d3b0',
        [x * .268, .285 + y * .255, z * .262],
        [.017, .045, .017],
        new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(x, y, z).normalize())).toArray().slice(0, 3),
        0,
      ]);
    }
    b.push(
      fin('#ff9a72', [0, .3, -.31], [.02, .075, .075]),
      ...two((q) => [fin('#ff9a72', [q * .285, .27, .02], [.06, .055, .022], [0, q * .5, q * .2])]),
      ...eyes(.12, .345, .205, 1.1, .5),
    );
    lips('#ffc6ae', .262, .265, .8);
  }
  if (k === 'seahorse') {
    const c = '#ecb43a', d = '#d6942a', e = '#ffe08a';
    b.push(
      [S(), c, [0, .62, .02], [.115, .12, .13]],
      rod([0, .58, .1], [0, .56, .22], .036, c),
      [S(), d, [0, .56, .225], [.042, .042, .022]],
      [S(), c, [0, .47, -.02], [.075, .13, .08], [.2, 0, 0]],
      [S(), c, [0, .33, .0], [.12, .15, .125]],
      [S(), e, [0, .33, .045], [.098, .13, .09]],
      ...[.24, .3, .36, .42].map((y) => [S(), lerpC(e, d, .4), [0, y, .118 - Math.abs(y - .33) * .35], [.06, .008, .014], U0, 0]),
      fin(e, [0, .36, -.15], [.018, .085, .06], [.2, 0, 0]),
      ...two((q) => [fin(e, [q * .11, .62, -.03], [.03, .045, .02], [0, q * .5, 0])]),
      ...[0, 1, 2, 3, 4].map((i) => [CO(), d, [0, .735 - .01 * i * i * .8, .09 - i * .055], [.022, .06, .022], [.5 - i * .38, 0, 0]]),
      ...[0, 1, 2].map((i) => [CO(), d, [0, .5 - i * .075, -.1 - .022 * i], [.02, .05, .02], [-1.4, 0, 0]]),
      ...eyes(.098, .635, .085, .95, .85),
    );
    for (let i = 0; i < 11; i++) {
      const t = i / 10, a = 2.6 + t * 5.6, r = .115 * (1 - t * .6);
      b.push([S(), i % 2 ? c : lerpC(c, d, .4), [0, .13 + Math.sin(a) * r * .9, .035 + Math.cos(a) * r], .058 * (1 - t * .55)]);
    }
  }
  if (k === 'turtle') {
    const c = '#8fcb62', s1 = '#5f9a45', s2 = '#7cb356', e = '#f3e2ad';
    b.push(
      [S(), e, [0, .17, -.03], [.24, .075, .29]],
      [S(), s1, [0, .2, -.04], [.27, .1, .31]],
      [HS(), s2, [0, .225, -.04], [.235, .165, .275]],
      ...[[0, .385, -.04], [0, .355, .12], [0, .355, -.2], [.13, .345, .04], [-.13, .345, .04], [.13, .345, -.13], [-.13, .345, -.13]].map((
        [x, y, z],
      ) => [S(), s1, [x, y, z], [.066, .018, .066], [z * 1.3 + .05, 0, -x * 3.2], 0]),
      [S(), c, [0, .24, .27], [.085, .085, .1]],
      [HS(), c, [0, .31, .37], [.135, .125, .13]],
      ...two((
        q,
      ) => [
        [S(), c, [q * .29, .13, .15], [.16, .03, .075], [0, q * .55, q * -.18]],
        [S(), c, [q * .22, .12, -.27], [.085, .026, .05], [0, q * -.6, q * -.1]],
        [SS(), s1, [q * .3, .155, .16], [.03, .014, .02], U0, 0],
        [SS(), s1, [q * .37, .142, .12], [.022, .012, .016], U0, 0],
      ]),
      [S(), c, [0, .14, -.35], [.025, .02, .05]],
      ...eyes(.085, .335, .462, .95, .6),
      ...smile(.492, .265, 1.05),
    );
  }
  if (k === 'dolphin') {
    const c = '#7fbdec', e = '#f5fbff', d = '#5fa3d8';
    b.push(
      [HS(), c, [0, .28, .02], [.18, .18, .29]],
      [HS(), e, [0, .235, .05], [.165, .155, .27]],
      [S(), c, [0, .3, -.25], [.1, .1, .15], [.35, 0, 0]],
      [S(), c, [0, .39, -.38], [.055, .06, .1], [.8, 0, 0]],
      ...two((q) => [fin(d, [q * .085, .47, -.45], [.095, .022, .045], [-.35, q * .5, q * .25]), fin(d, [q * .19, .2, .03], [.1, .022, .05], [0, q * .7, q * -.45])]),
      fin(d, [0, .475, -.03], [.024, .095, .06], [-.55, 0, 0]),
      [S(), c, [0, .255, .31], [.07, .045, .1]],
      [S(), e, [0, .232, .3], [.062, .035, .095]],
      ...eyes(.142, .3, .19, 1, .9),
      ...two((q) => [[SS(), d, [q * .058, .247, .33], [.008, .005, .05], [0, q * .25, 0], 0]]),
    );
  }
  if (k === 'octopus') {
    const c = '#ee5a5f', d = '#d2444d', e = '#ffb9ae';
    b.push([HS(), c, [0, .4, 0], [.21, .225, .2]], [S(), c, [0, .22, 0], [.165, .1, .16]]);
    for (let i = 0; i < 8; i++) {
      const a = i * .785 + .39, x = Math.sin(a), z = Math.cos(a);
      for (let j = 0; j < 6; j++) {
        const t = j / 5, r = .13 + t * .2;
        b.push([S(), i % 2 ? c : lerpC(c, d, .45), [x * r, .17 - .1 * Math.sin(t * 2.1) + t * t * .09, z * r], .062 * (1 - t * .5)]);
      }
      b.push([SS(), e, [x * .3, .115, z * .3], [.02, .014, .02], U0, 0], [SS(), e, [x * .245, .075, z * .245], [.022, .014, .022], U0, 0]);
    }
    b.push(...face(.19, .4, .085, 1), ...smile(.196, .335, 1.1));
  }
  if (k === 'jelly') {
    const c = '#cbaef2', d = '#ad8be0', e = '#e6d6fb';
    b.push(
      [HS(), c, [0, .42, 0], [.24, .21, .235]],
      ...Array.from({ length: 14 }, (_, i) => [S(), i % 2 ? e : c, [Math.sin(i * .449) * .2, .31, Math.cos(i * .449) * .195], [.055, .04, .055]]),
      [S(), e, [-.09, .57, .08], [.05, .022, .035], [.5, 0, .4], 0],
    );
    for (let i = 0; i < 8; i++) {
      const a = i * .785, x = Math.sin(a) * .12, z = Math.cos(a) * .12;
      for (let j = 0; j < 8; j++) b.push([S(), i % 2 ? d : c, [x + Math.sin(j * .8 + i) * .02, .28 - j * .031, z + Math.cos(j * .7 + i) * .016], .034 - .0025 * j]);
    }
    b.push(...face(.222, .41, .09, 1), ...smile(.23, .345, 1.1));
  }
  if (k === 'shark') {
    const c = '#9aa0b4', d = '#7c8298', e = '#f4f6fb';
    b.push(
      [HS(), c, [0, .28, .02], [.18, .18, .3]],
      [HS(), e, [0, .228, .05], [.166, .145, .276]],
      [S(), c, [0, .3, -.26], [.095, .1, .15]],
      [S(), c, [0, .315, -.38], [.05, .055, .09]],
      [HS(), c, [0, .298, .14], [.155, .148, .215]],
      fin(d, [0, .43, -.5], [.022, .125, .05], [-.6, 0, 0]),
      fin(d, [0, .25, -.47], [.02, .075, .04], [.7, 0, 0]),
      fin(d, [0, .5, -.02], [.024, .12, .07], [-.5, 0, 0]),
      fin(d, [0, .42, -.27], [.016, .04, .03], [-.5, 0, 0]),
      ...two((q) => [
        fin(d, [q * .22, .19, .03], [.125, .022, .055], [0, q * .6, q * -.4]),
        ...[0, 1, 2].map((i) => [SS(), d, [q * (.176 - i * .004), .285, .075 - i * .04], [.006, .034, .007], [0, 0, q * .1], 0]),
      ]),
      ...eyes(.128, .325, .205, 1, .8),
      ...smile(.326, .212, 1.2),
    );
  }
  if (k === 'ray') {
    const c = '#b4835a', d = '#94673f', e = '#fbeedd';
    b.push(
      [HS(), c, [0, .21, 0], [.2, .1, .26]],
      [HS(), e, [0, .185, .01], [.185, .08, .245]],
      ...two((q) => [
        [S(), c, [q * .2, .225, -.01], [.2, .035, .17], [0, q * .35, q * .22]],
        [S(), c, [q * .35, .275, -.05], [.1, .024, .085], [0, q * .6, q * .42]],
        [S(), e, [q * .2, .207, .0], [.185, .03, .155], [0, q * .35, q * .22], 0],
        fin(d, [q * .08, .19, -.27], [.05, .018, .06], [0, q * .4, 0]),
        [S(), c, [q * .085, .3, .14], [.05, .05, .055]],
        ...[[.1, .29, -.06], [.17, .272, .05], [.24, .283, -.07], [.05, .305, -.14]].map(([x, y, z]) => [SS(), '#e3bd8e', [q * x, y, z], [.024, .009, .024], [0, 0, q * .2], 0]),
      ]),
      ...Array.from({ length: 9 }, (_, i) => [S(), i % 2 ? c : d, [0, .215 + i * i * .0022, -.26 - i * .045], .03 - i * .0022]),
      ...eyes(.09, .315, .185, .95, .5),
      ...smile(.262, .2, 1.05),
    );
  }
  if (k === 'rockfish') {
    const c = '#4b4b5b', d = '#353543';
    body(c, d, '#8d8b9a', { h: .215, w: .18, dh: .45 });
    lips('#77758a', .268, .24, 1.1);
    for (let i = 0; i < 6; i++) b.push([CO(), d, [0, .49 - Math.abs(i - 2) * .014, .1 - i * .055], [.014, .075, .018], [-.35, 0, 0]]);
    for (const [y, z] of [[.37, -.02], [.31, -.12], [.4, -.1], [.27, .02], [.33, -.2]])
      b.push(...two((q) => [[SS(), '#6b6a7e', [q * .18 * Math.sqrt(Math.max(.05, 1 - ((y - .27) / .215) ** 2 - (z / .27) ** 2)), y, z], [.01, .024, .03], U0, 0]]));
  }
  if (k === 'salmon') {
    const c = '#f58b86', d = '#dd6d70';
    body(c, d, '#ffe6df', { h: .175, w: .15, l: .32, dh: .4 });
    lips('#ffb0a6', .305, .24, .95);
    for (const [y, z] of [[.4, .05], [.415, -.06], [.385, -.14], [.37, .0], [.36, -.2]])
      b.push(...two((q) => [[SS(), '#b04f5a', [q * .152 * Math.sqrt(Math.max(.05, 1 - ((y - .27) / .175) ** 2 - (z / .32) ** 2)), y, z], [.009, .013, .015], U0, 0]]));
  }
  if (k === 'gramma') {
    const c = '#9a5fd6', d = '#7c43ba', y = '#ffd23f';
    body(c, d, '#b98ae6', { h: .185, w: .155, t: y, sf: '#c9a4ee' });
    b.push([HS(), y, [0, .272, -.13], [.135, .158, .165]], [S(), y, [0, .285, -.235], [.072, .09, .1]], fin(y, [0, .405, -.17], [.022, .07, .07], [-.5, 0, 0]));
    lips('#c39bea', .26, .24, .85);
  }
  if (k === 'crab') {
    const c = '#f0585a', d = '#d23f48', e = '#ffd9c9';
    b.push(
      [HS(), c, [0, .25, 0], [.265, .185, .2]],
      [HS(), e, [0, .195, .02], [.235, .135, .187]],
      ...two((q) => [
        [CO(), d, [q * .26, .27, .02], [.03, .075, .03], [0, 0, q * -1.3]],
        rod([q * .09, .38, .1], [q * .1, .47, .13], .018, c),
        [S(), '#ffffff', [q * .1, .5, .135], .056],
        [SS(), DARK, [q * .102, .503, .182], [.03, .038, .016], U0, 0],
        [SS(), wh, [q * .102 + .01, .518, .196], .01, U0, 0],
        [SS(), CHEEK, [q * .155, .272, .158], [.032, .02, .014], [0, q * .6, 0], 0],
        rod([q * .2, .22, .1], [q * .32, .2, .2], .034, d),
        [S(), c, [q * .33, .27, .24], [.075, .095, .06], [0, 0, q * .15]],
        [CO(), c, [q * .375, .375, .24], [.034, .11, .034], [0, 0, q * -.1]],
        [CO(), c, [q * .285, .37, .24], [.03, .1, .03], [0, 0, q * -.35]],
        ...[0, 1, 2].flatMap((i) => [
          rod([q * .2, .2, .02 - i * .07], [q * (.37 - i * .02), .3 - i * .015, .0 - i * .09], .024, c),
          rod([q * (.37 - i * .02), .3 - i * .015, .0 - i * .09], [q * (.43 - i * .03), .05, .01 - i * .11], .018, d),
        ]),
        ...[[.07, .425, -.03], [.15, .385, .0]].map(([x, y, z]) => [SS(), '#ff8d86', [q * x, y, z], [.026, .012, .024], [0, 0, q * -.3], 0]),
      ]),
      ...smile(.2, .258, 1.2),
    );
  }
  if (k === 'chromis') {
    const c = '#7fdcc0', d = '#57bfa2';
    body(c, d, '#dcf8ec', { h: .195, w: .145, l: .25, dh: .45 });
    b.push(fin(d, [0, .41, -.385], [.016, .032, .09], [.6, 0, 0]), fin(d, [0, .165, -.385], [.016, .032, .09], [-.6, 0, 0]));
    b.push(...two((q) => [0, 1, 2].map((i) => [SS(), '#a9efd8', [q * (.132 - i * .018), .32, .03 - i * .07], [.008, .016, .028], U0, 0])));
    lips('#b5f0dc', .242, .245, .8);
  }
  if (k === 'moray') {
    const c = '#b9d94e', d = '#93b434', e = '#eef7c0', at = (t) => [Math.sin(t * 6) * .2 * Math.min(1, t * 1.8), .3 - .17 * Math.min(1, t * 1.6) + Math.sin(t * 7) * .02, .2 - t * .78];
    for (let i = 0; i < 24; i++) {
      const t = i / 23, r = .105 * (1 - t * .7);
      b.push([S(), i % 3 === 1 ? lerpC(c, d, .45) : c, at(t), [r, r * 1.1, r * 1.05]]);
      if (i > 3) b.push([S(), d, [at(t)[0], at(t)[1] + r * 1.05, at(t)[2]], [.014, r * .45, .034], U0, 0]);
    }
    b.push(
      [HS(), c, [0, .35, .24], [.135, .13, .15]],
      [S(), e, [0, .295, .29], [.1, .06, .11]],
      ...[[.09, .44, .2], [-.1, .43, .16], [.12, .36, .12], [-.125, .34, .2], [.03, .44, .15]].map(([x, y, z]) => [SS(), d, [x, y, z], [.022, .016, .022], U0, 0]),
      ...eyes(.098, .385, .335, 1, .6),
      ...smile(.398, .318, 1.25),
    );
  }
  if (k === 'tuna') {
    const c = '#42569f', d = '#2f3f7d', y = '#ffd34d';
    body(c, d, '#e3e9f8', { h: .19, w: .175, l: .33, dh: .42 });
    b.push(
      fin(d, [0, .43, -.5], [.022, .11, .035], [-.45, 0, 0]),
      fin(d, [0, .15, -.5], [.022, .11, .035], [.45, 0, 0]),
      ...[0, 1, 2, 3].flatMap((i) => [[CO(), y, [0, .432 - i * .024, -.17 - i * .05], [.01, .035, .016], [-.6, 0, 0], 0], [CO(), y, [0, .128 + i * .026, -.17 - i * .05], [.01, .035, .016], [Math.PI + .6, 0, 0], 0]]),
    );
    lips('#8795cf', .318, .245, .95);
  }
  if (k === 'sunfish') {
    const c = '#93d3f4', d = '#66b2de', e = '#eef9ff';
    b.push(
      [HS(), c, [0, .34, 0], [.13, .27, .27]],
      [HS(), e, [0, .29, .04], [.122, .215, .235]],
      fin(d, [0, .68, -.12], [.026, .17, .065], [-.25, 0, 0]),
      fin(d, [0, .02, -.12], [.026, .15, .06], [.25, 0, 0]),
      ...[-2, -1, 0, 1, 2].map((i) => fin(d, [0, .34 + i * .085, -.255 + Math.abs(i) * .025], [.03, .056, .06])),
      ...two((q) => [fin(d, [q * .145, .31, .0], [.03, .05, .055], [0, q * .6, 0]), ...[[.45, -.02], [.5, .07], [.4, -.1]].map(([y, z]) => [SS(), '#c5eafc', [q * .112, y, z], [.01, .022, .024], U0, 0])]),
      ...eyes(.092, .385, .185, 1, .8),
    );
    lips('#b9e3f7', .272, .33, .85);
  }
  if (k === 'mackerel') {
    const c = '#4f8fe0', d = '#2c5ba8';
    body(c, d, '#f0f6ff', { h: .165, w: .14, l: .33, dh: .38 });
    for (let i = 0; i < 6; i++) {
      const z = .1 - i * .062, r = Math.sqrt(1 - (z / .33) ** 2);
      b.push(...two((q) => [[S(), d, [q * .088 * r, .27 + .136 * r, z], [.045, .01, .013], [0, q * .4, q * -.75], 0], [S(), d, [q * .128 * r, .27 + .078 * r, z - .016], [.012, .03, .012], [.5, 0, q * .2], 0]]));
    }
    lips('#a5c6f2', .315, .24, .8);
  }
  if (k === 'butter') {
    const c = '#ffe39a', d = '#f2c65a', k2 = '#4a3f3c';
    body(c, d, '#fff6da', { h: .25, w: .125, l: .235, dh: .5 });
    for (const [z, w] of [[.13, .03], [-.16, .026]]) {
      const r = Math.sqrt(1 - (z / .25) ** 2);
      b.push([TO(.1), k2, [0, .27, z], [.121 * r, .24 * r, w * 11], U0, 0]);
    }
    b.push([C(.55, 1), c, [0, .262, .255], [.04, .1, .04], [1.571, 0, 0]], ...two((q) => [[SS(), k2, [q * .082, .4, -.095], [.02, .035, .035], [0, 0, q * .4], 0]]));
    lips('#f8d07c', .3, .262, .6);
  }
  if (k === 'squid') {
    const c = '#fffaf2', d = '#eadfd8', e = '#ffd3cf';
    b.push(
      [LA('squid', [[0, 0], [.15, .01], [.18, .1], [.172, .22], [.13, .35], [.065, .46], [0, .5]]), c, [0, .29, 0], 1],
      ...two((q) => [fin(d, [q * .12, .66, -.01], [.1, .085, .022], [0, 0, q * -.55])]),
      ...[[.07, .56, .1], [-.05, .62, .085], [.0, .5, .15], [-.1, .5, .115]].map(([x, y, z]) => [SS(), e, [x, y, z], [.02, .016, .01], U0, 0]),
      [S(), c, [0, .28, 0], [.14, .09, .13]],
    );
    for (let i = 0; i < 8; i++) {
      const a = i * .785 + .39, x = Math.sin(a), z = Math.cos(a);
      for (let j = 0; j < 6; j++) b.push([S(), i % 2 ? c : d, [x * (.09 + j * .016), .23 - j * .038, z * (.08 + j * .016)], .034 - j * .0032]);
    }
    b.push(...face(.158, .4, .062, .82), ...smile(.178, .345, .9));
  }
  b.fine = 1;
  g.body = mesh(b);
  g.add(g.body);
  return g;
}

// ── 사람 ──
export const HAIR = [['짧은 머리'], ['단발'], ['묶은 머리'], ['곱슬머리']],
  HCOL = ['#4a3128', '#2b2730', '#8a5636', '#d9a05b', '#9a9aa3'],
  TOPS = ['#7a5bb0', '#f08b8b', '#5f9fd8', '#f2b84b', '#6fbf7a', '#ffffff', '#4b4460', '#ff9fc0'];
// 왼손에 든 물건. 말씀 속 이야기에서 가져왔다
const HOLD = {
  basket:
    () => [
      [C(1, .78), '#c99a5f', [-.13, -.36, .06], [.135, .15, .115]],
      [TO(.14), '#a87a45', [-.13, -.285, .06], [.137, .117, .14], [1.571, 0, 0]],
      [TO(.12), '#b58850', [-.13, -.36, .06], [.125, .107, .12], [1.571, 0, 0], 0],
      [TO(.1, Math.PI), '#a87a45', [-.13, -.29, .06], [.115, .12, .13], [0, .3, 0]],
      ...[0, 1, 2, 3, 4].flatMap((i) => {
        const a = i * 1.257, x = -.13 + Math.cos(a) * .065, z = .06 + Math.sin(a) * .05;
        return [[S(), i % 2 ? '#f2bd42' : '#f7d06a', [x, -.2, z], [.026, .075, .026], [Math.sin(a) * .45, 0, -Math.cos(a) * .45]]];
      }),
    ],
  staff:
    () => [
      rod([-.1, -.66, .07], [-.1, .36, .07], .02, '#8a5f42'),
      [S(), '#9a6b4a', [-.1, .38, .07], [.036, .045, .036]],
      [TO(.2), '#c79a63', [-.1, -.19, .07], [.024, .024, .05], [1.571, 0, 0], 0],
    ],
  crook: () => [rod([-.1, -.66, .07], [-.1, .3, .07], .019, '#a8754c'), [TO(.2, 4), '#a8754c', [-.175, .3, .07], [.077, .09, .09], [0, 0, -.0]]],
  cloth:
    () => [
      [C(), '#7a3fae', [-.1, -.25, .11], [.075, .3, .075], [0, 0, 1.45]],
      ...[-1, 1].flatMap((
        k,
      ) => [
        [C(), '#a779d6', [-.1 + k * .148, -.25 + k * .018, .11], [.055, .012, .055], [0, 0, 1.45], 0],
        [C(), '#7a3fae', [-.1 + k * .151, -.25 + k * .018, .11], [.028, .014, .028], [0, 0, 1.45], 0],
        [C(), '#ffd66b', [-.1 + k * .1, -.25 + k * .012, .11], [.0775, .022, .0775], [0, 0, 1.45], 0],
      ]),
      [RB(.26, .17, .022, .01), '#8f55c4', [-.105, -.33, .182], U0, [0, 0, -.12]],
      [RB(.262, .022, .026, .01), '#ffd66b', [-.115, -.405, .183], U0, [0, 0, -.12], 0],
    ],
  jar: () => jar('#c97b52', '#fff1dc', [-.13, -.42, .09], .27),
  scroll:
    () => [
      [C(), '#fff3d6', [-.1, -.25, .09], [.045, .24, .045], [0, 0, 1.2]],
      [C(), '#a8754c', [-.1, -.25, .09], [.018, .33, .018], [0, 0, 1.2]],
      [C(), '#d9434f', [-.1, -.25, .09], [.048, .035, .048], [0, 0, 1.2], 0],
    ],
};
export function person(l) {
  const skin = l.skin || '#ffd9bd',
    hc = l.hcc || HCOL[l.hc],
    top = l.robe || TOPS[l.top],
    g = new T.Group(),
    H = [
      [HS(), skin, [0, .34, 0], [.36, .34, .34], , .08],
      [S(), skin, [-.35, .3, 0], [.06, .08, .05]],
      [S(), skin, [.35, .3, 0], [.06, .08, .05]],
      ...[-1, 1].flatMap((
        k,
      ) => [
        [SS(), '#f3a58c', [k * .375, .3, .03], [.03, .045, .03], , 0],
        [SS(), lerpC(hc, '#3b2a35', .35), [k * .135, .432, .312], [.036, .0095, .013], [-.25, k * .35, k * -.1], 0],
        ...(l.veil || !l.robe && l.hair & 1 ? [[SS(), DARK, [k * .182, .372, .298], [.024, .009, .01], [0, k * .5, k * .6], 0]] : []),
      ]),
      [SS(), '#f7bfa0', [0, .285, .345], [.03, .022, .02], , 0],
      ...face(.318, .33, .135, 1.15),
      ...smile(.325, .215, 1.15),
    ];
  H.push(
    [HS(), hc, [0, .43, -.055], [.39, .335, .355]],
    [S(), hc, [-.15, .6, .2], [.2, .1, .13], [.5, .2, .35]],
    [S(), hc, [.12, .61, .2], [.23, .1, .13], [.5, -.2, -.3]],
    [S(), hc, [-.29, .5, .12], [.085, .15, .13], [.2, 0, -.35]],
    [S(), hc, [.3, .5, .12], [.085, .15, .13], [.2, 0, .35]],
  );
  if (l.hair === 1) H.push([S(), hc, [-.31, .26, -.04], [.12, .27, .2]], [S(), hc, [.31, .26, -.04], [.12, .27, .2]], [S(), hc, [0, .22, -.24], [.32, .26, .14]]);
  if (l.hair === 2)
    H.push([S(), hc, [-.38, .52, -.1], .15], [S(), hc, [.38, .52, -.1], .15], [SS(), '#ffd23f', [-.29, .5, -.08], .06], [SS(), '#ffd23f', [.29, .5, -.08], .06]);
  if (l.hair === 3) {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4, y = .36 + i * .026, q = Math.sqrt(Math.max(0, .135 - (y - .42) ** 2 * 1.4));
      H.push([S(), hc, [Math.cos(a) * q, y, Math.sin(a) * q - .09], .14]);
    }
  }
  if (l.hat === 'straw')
    H.push([C(), '#f3d38a', [0, .62, -.02], [.6, .045, .58]], [S(), '#f3d38a', [0, .64, -.02], [.33, .27, .32]], [C(), '#e0525e', [0, .67, -.02], [.335, .07, .325]]);
  if (l.hat === 'beanie')
    H.push([S(), '#e0525e', [0, .54, -.04], [.405, .34, .38]], [C(), '#fff3e2', [0, .54, -.03], [.41, .11, .385]], [S(), '#fff3e2', [0, .92, -.05], .11]);
  if (l.hat === 'flower') {
    for (let i = 0; i < 11; i++) {
      const a = i * .571;
      H.push(
        [S(), ['#ff9fc0', '#fff', '#ffd23f'][i % 3], [Math.cos(a) * .35, .63 + Math.sin(a) * -.04, Math.sin(a) * .33 - .03], .08],
        [LE(), '#69b852', [Math.cos(a + .28) * .35, .6, Math.sin(a + .28) * .33 - .03], [.05, .12, .06], [.6, a, 0]],
      );
    }
  }
  const veil = (v, t) =>
    H.push(
      [HS(), v, [0, .45, -.08], [.415, .36, .36]],
      [S(), v, [-.34, .22, -.05], [.11, .32, .2]],
      [S(), v, [.34, .22, -.05], [.11, .32, .2]],
      [HS(), v, [0, .12, -.24], [.36, .36, .16]],
      [TO(.07, Math.PI), t, [0, .4, .1], [.375, .37, .4], [-.22, 0, 0], 0],
      ...[-1, 1].flatMap((k) => [[S(), v, [k * .3, .0, -.0], [.1, .17, .14], [0, 0, k * .12]]]),
      ...(l.bead
        ? [-3, -2, -1, 0, 1, 2, 3].map((i) => [SS(), l.bead, [Math.sin(i * .24) * .345, .56 - .012 * i * i, Math.cos(i * .24) * .335 + .02], i ? .017 : .028, , 0])
        : []),
    );
  if (l.veil) veil(l.veil, l.trim);
  if (l.hat === 'scarf') veil('#e98a76', '#fff1dc');
  if (l.ear) { for (const k of [-1, 1]) H.push([TO(.25), l.ear, [k * .375, .2, .05], [.026, .03, .03], [0, .6, 0], 0], [SS(), l.ear, [k * .375, .155, .05], .018, , 0]); }
  if (l.band) H.push([TO(.08), l.band, [0, .53, -.02], [.4, .386, .45], [1.42, 0, 0]], [SS(), l.trim, [0, .585, .378], [.034, .034, .022], , 0]);
  if (l.beard) {
    const b = l.beard;
    H.push(
      [S(), b, [0, .07, .2], [.2, .16, .15]],
      [S(), b, [-.2, .14, .17], [.12, .15, .13]],
      [S(), b, [.2, .14, .17], [.12, .15, .13]],
      [S(), b, [0, -.05, .22], [.13, .14, .1]],
      ...[-.13, -.045, .045, .13].map((
        x,
        i,
      ) => [S(), i % 2 ? b : lerpC(b, '#ffffff', .18), [x, .02 - Math.abs(x) * .2, .29 - Math.abs(x) * .35], [.05, .15, .05], [.18, 0, x * 2.2]]),
      [S(), b, [-.06, .245, .33], [.06, .022, .025], [0, 0, .25]],
      [S(), b, [.06, .245, .33], [.06, .022, .025], [0, 0, -.25]],
    );
  }
  if (l.hat === 'crown') {
    H.push(
      [C(1, .95), '#ffc93d', [0, .75, -.03], [.27, .1, .26]],
      ...[0, 1, 2, 3, 4, 5].map((i) => [CO(), '#ffd65e', [Math.sin(i * 1.047) * .24, .87, Math.cos(i * 1.047) * .23 - .03], [.075, .17, .05], [0, i * 1.047, 0]]),
      [SS(), '#f0626a', [0, .77, .23], .035, , 0],
    );
  }
  if (l.robe) { // 발목까지 오는 긴 옷
    const wear = [];
    if (l.cloak) {
      const k = l.cloak;
      wear.push(
        [FD('cl', [[.1, .71], [.165, .64], [.222, .42], [.275, .17], [.305, .05], [.29, .03]], .62, 5.04), k, [0, .09, -.012], 1],
        [FD('ce', [[.3, .085], [.314, .075], [.318, .045], [.3, .03]], .62, 5.04), l.edge || l.trim, [0, .09, -.012], 1, U0, 0],
      );
      for (const q of [-1, 1]) wear.push(rod([q * .075, .785, .1], [q * .168, .13, .262], .02, l.edge || l.trim, 0));
    }
    if (l.fur) {
      for (let i = 0; i < 13; i++) {
        const q = i / 13 * 6.283;
        wear.push([S(), i % 2 ? l.fur : lerpC(l.fur, '#ffffff', .16), [Math.sin(q) * .15, .735 - .02 * Math.cos(q), Math.cos(q) * .125], [.06, .055, .06]]);
      }
    }
    if (l.chain) {
      for (let i = -5; i <= 5; i++) wear.push([SS(), l.chain, [Math.sin(i * .24) * .17, .6 + .007 * i * i, Math.cos(i * .24) * .175 + .01], .019, , 0]);
      wear.push([C(), l.chain, [0, .565, .2], [.042, .018, .042], [1.35, 0, 0], 0], [SS(), '#d9434f', [0, .565, .212], .018, , 0]);
    }
    if (l.bag) {
      wear.push(
        rod([-.13, .73, .09], [.2, .36, .155], .018, '#8a5f42', 0),
        rod([-.13, .73, -.09], [.2, .36, -.14], .018, '#8a5f42', 0),
        [RB(.09, .17, .19, .04), '#a8754c', [.245, .33, .02], , [0, 0, .12]],
        [RB(.1, .08, .2, .035), '#8a5f42', [.25, .385, .02], , [0, 0, .12]],
        [SS(), '#ffd66b', [.302, .355, .02], .016, , 0],
      );
    }
    g.torso = mesh([
      [FD('robe', [[0, .7], [.09, .69], [.15, .6], [.19, .4], [.225, .24], [.25, .12], [.285, 0], [.27, -.02], [0, -.02]]), top, [0, .09, 0], 1],
      [FD('hem', [[.262, .066], [.279, .06], [.294, 0], [.276, -.024]]), l.trim, [0, .09, 0], 1, U0, 0],
      [FD('hem2', [[.254, .115], [.264, .108], [.268, .094], [.256, .088]]), l.sash, [0, .09, 0], 1, U0, 0],
      [TO(.16), l.sash, [0, .47, 0], [.188, .188, .24], [1.571, 0, 0]],
      [SS(), lerpC(l.sash, '#ffffff', .2), [.085, .47, .18], [.038, .034, .026], , 0],
      [RB(.06, .23, .03, .012), l.sash, [.075, .36, .212], U0, [-.2, 0, .1]],
      [RB(.05, .17, .03, .012), l.sash, [.12, .385, .196], U0, [-.2, .3, -.16]],
      [SS(), l.trim, [.064, .247, .236], [.032, .014, .018], , 0],
      [RB(.08, .2, .03, .012), l.trim, [0, .655, .158], U0, [-.27, 0, 0], 0],
      ...[0, 1, 2].map((i) => [SS(), l.sash, [0, .72 - .06 * i, .157 + .0165 * i], .013, , 0]),
      [C(), lerpC(top, '#ffffff', .35), [0, .76, 0], [.1, .05, .1]],
      ...[-.1, .1].flatMap((
        x,
      ) => [[S(), skin, [x, .05, .12], [.07, .042, .1]], [S(), '#8a5a44', [x, .022, .11], [.084, .024, .13]], [RB(.15, .022, .035, .01), '#8a5a44', [x, .086, .125]]]),
      ...wear,
    ]);
    g.head = mesh(H);
    g.head.position.y = .72;
    const arm = (s) => {
      const m = mesh([
        [S(), top, [s * .04, -.09, 0], [.095, .16, .1], [0, 0, s * .3]],
        [C(), l.trim, [s * .085, -.2, 0], [.07, .035, .07], [0, 0, s * .3], 0],
        [S(), skin, [s * .09, -.25, 0], .06],
        [SS(), skin, [s * .045, -.245, .03], [.022, .03, .022]],
        ...(l.gold ? [[TO(.2), l.gold, [s * .092, -.215, 0], [.055, .055, .055], [1.571, s * .3, 0], 0]] : []),
        ...(s < 0 && l.hold ? HOLD[l.hold]() : []),
      ]);
      m.position.set(s * .17, .68, 0);
      return m;
    };
    g.armL = arm(-1);
    g.armR = arm(1);
    g.add(g.torso, g.head, g.armL, g.armR);
    return g;
  }
  const pants = l.top === 6 ? '#c9b48f' : '#5a5f86';
  g.torso = mesh([
    [LA('body', [[0, 0], [.2, 0], [.235, .02], [.225, .08], [.19, .22], [.15, .42], [.1, .49], [0, .5]]), top, [0, .28, 0], 1],
    [C(), lerpC(top, '#ffffff', .45), [0, .74, 0], [.11, .05, .11]],
    [C(), pants, [0, .27, 0], [.19, .08, .17]],
    [TO(.1), lerpC(top, '#2b2730', .18), [0, .318, 0], [.232, .232, .24], [1.571, 0, 0], 0],
    ...[0, 1, 2].map((i) => [SS(), lerpC(top, '#ffffff', .6), [0, .63 - .09 * i, .142 + .03 * i], .016, , 0]),
    ...[-1, 1].map((k) => [S(), lerpC(top, '#ffffff', .45), [k * .045, .735, .095], [.06, .022, .035], [.5, 0, k * -.5], 0]),
  ]);
  g.head = mesh(H);
  g.head.position.y = .72;
  const limb = (parts, x, y) => {
    const m = mesh(parts);
    m.position.set(x, y, 0);
    return m;
  };
  g.armL = limb([[S(), top, [-.03, -.08, 0], [.075, .14, .08], [0, 0, -.3]], [S(), skin, [-.075, -.22, 0], .065]], -.17, .68);
  g.armR = limb([[S(), top, [.03, -.08, 0], [.075, .14, .08], [0, 0, .3]], [S(), skin, [.075, -.22, 0], .065]], .17, .68);
  g.legL = limb(
    [
      [C(.9, 1), pants, [0, -.08, 0], [.08, .2, .08]],
      [S(), '#8a5a44', [0, -.215, .04], [.088, .062, .125]],
      [S(), '#f4e6d3', [0, -.258, .04], [.094, .022, .134], , 0],
      [RB(.08, .012, .02, .005), '#fff6ea', [0, -.157, .06], U0, [.3, 0, 0], 0],
      [C(), '#ffffff', [0, -.15, 0], [.072, .035, .072], , 0],
    ],
    -.095,
    .27,
  );
  g.legR = limb(
    [
      [C(.9, 1), pants, [0, -.08, 0], [.08, .2, .08]],
      [S(), '#8a5a44', [0, -.215, .04], [.088, .062, .125]],
      [S(), '#f4e6d3', [0, -.258, .04], [.094, .022, .134], , 0],
      [RB(.08, .012, .02, .005), '#fff6ea', [0, -.157, .06], U0, [.3, 0, 0], 0],
      [C(), '#ffffff', [0, -.15, 0], [.072, .035, .072], , 0],
    ],
    .095,
    .27,
  );
  g.add(g.torso, g.head, g.armL, g.armR, g.legL, g.legR);
  return g;
}
export const can =
  () => [
    [C(1, 1.05), '#7cc0e8', [0, 0, 0], [.12, .18, .12]],
    [TO(.16), '#5a9fcb', [0, .08, -.1], [.09, .1, .1], [0, 1.57, 0]],
    [C(.6, 1), '#7cc0e8', [0, .04, .17], [.03, .22, .03], [1, 0, 0]],
    [C(1, .6), '#5a9fcb', [0, .1, .26], [.055, .05, .055], [1, 0, 0]],
  ];
// 낚싯대: 손잡이가 원점이고 위로 뻗는다. 줄은 ROD의 끝에서 나온다(fish.js)
export const ROD = 1.25;
export const fishrod = () => [
  rod([0, -.16, 0], [0, .1, 0], .03, '#7a4f3a'),
  [C(), '#e25555', [0, .11, 0], [.033, .03, .033]],
  rod([0, .1, 0], [0, .7, 0], .019, '#c98a55'),
  rod([0, .7, 0], [0, ROD, 0], .012, '#e8bd85'),
  ...[.45, .75, 1, ROD].map((y) => [TO(.3), '#f2f4f6', [0, y, .022], [.018, .018, .02], [1.571, 0, 0], 0]),
  [C(), '#5f6a78', [0, .02, .055], [.052, .05, .052], [0, 0, 1.571]],
  rod([.03, .02, .055], [.075, .05, .07], .009, '#e8ecef'),
  [SS(), '#ffd23f', [.085, .055, .072], .018],
];
export const line = () => [[C(), '#ffffff', [0, 0, 0], [.007, 1, .007], , 0]];
export const bobber = () => [
  [S(), '#ffffff', [0, 0, 0], .1],
  [C(.98, .9), '#f04a55', [0, .035, 0], [.102, .06, .102]],
  [S(), '#f04a55', [0, .055, 0], [.088, .06, .088]],
  rod([0, .1, 0], [0, .24, 0], .014, '#ffd23f'),
];
export const bait = (k) => ({
  worm: () =>
    N_(17, (i) => {
      const t = i / 16;
      return [S(), i % 2 ? '#e88f86' : '#d9776f', [-.36 + t * .72, .2 + Math.sin(t * 9) * .13, Math.cos(t * 9) * .06], .078 - Math.abs(t - .5) * .05];
    }),
  shrimp: () => [
    ...N_(8, (i) => {
      const a = .3 + i * .36, r = .11 - i * .0085;
      return [S(), i % 2 ? '#ffb59e' : '#ff9a80', [Math.cos(a) * .24, .12 + Math.sin(a) * .24, 0], [r, r, r * .9]];
    }),
    ...[-1, 1].flatMap((q) => [
      [S(), '#ff8468', [-.25, .1, q * .05], [.05, .1, .035], [q * .5, 0, -.4]],
      rod([.27, .22, q * .03], [.2, .52, q * .14], .009, '#ff8468', 0),
      [SS(), DARK, [.27, .22, q * .088], .024, , 0],
    ]),
    ...N_(5, (i) => rod([.17 - i * .075, .24 + (i % 4 ? .03 : 0), .03], [.12 - i * .06, .1, .06], .014, '#ff8468', 0)),
  ],
  clam: () => [
    [S(), '#e8c79d', [0, .06, 0], [.34, .1, .26]],
    [S(), '#fff3e4', [0, .12, 0], [.29, .06, .21], , 0],
    [HS(), '#ffc2a0', [.02, .17, .02], [.19, .09, .13]],
    [S(), '#ff9d82', [-.1, .18, .04], [.08, .06, .07]],
    [S(), '#e8c79d', [0, .3, -.22], [.33, .24, .07], [-.35, 0, 0]],
    [S(), '#fff3e4', [0, .3, -.17], [.28, .2, .05], [-.35, 0, 0], 0],
  ],
  weed: () => [
    ...N_(9, (i) => [LE(), ['#4fa64a', '#74c063', '#3f8f4a'][i % 3], [(i - 4) * .035, 0, (i % 3 - 1) * .05], [.11, .5 + (i * 5 % 4) * .09, .2], [0, i * 1.3, (4 - i) * .13, 'ZYX']]),
    [S(), '#3f8f4a', [0, .03, 0], [.16, .06, .1]],
  ],
  anchovy: () =>
    N_(3, (i) =>
      at_([
        [S(), '#9db8d6', [0, 0, 0], [.27, .07, .05]],
        [S(), '#eef4fa', [.01, -.02, .008], [.25, .05, .05]],
        [S(), '#7f9dc0', [-.28, .04, 0], [.07, .022, .012], [0, 0, -.6]],
        [S(), '#7f9dc0', [-.28, -.04, 0], [.07, .022, .012], [0, 0, .6]],
        [SS(), DARK, [.19, .015, .04], .016, , 0],
      ], [(i - 1) * .05, .08 + i * .13, .1 - i * .08])).flat(),
  dough: () => [[-.15, .1, .05, .13], [.14, .1, .08, .12], [0, .1, -.12, .13], [0, .29, .01, .125]].flatMap(([x, y, z, r], j) => [
    [S(), j % 2 ? '#e2bd82' : '#ecca93', [x, y, z], r],
    ...N_(6, (i) => [SS(), i % 2 ? '#b98a52' : '#fff0cf', [x + Math.cos(i * 1.4 + j) * r * .6, y + r * .45 * Math.sin(i * 2.3), z + r * .78], .014, , 0]),
  ]),
})[k]();
// 비료 자루. 새싹이 그려져 있다
export const sack = () => [
  [RB(.3, .36, .2, .07), '#d9b27c', [0, 0, 0]],
  [RB(.2, .08, .14, .03), '#c69a61', [0, .2, 0]],
  [RB(.22, .035, .16, .015), '#8a5f42', [0, .165, 0]],
  [LE(), '#4fa64a', [-.045, -.02, .1], [.07, .12, .03], [0, 0, .7]],
  [LE(), '#74c063', [.045, -.02, .1], [.07, .12, .03], [0, 0, -.7]],
];
export const fence = (
  posts,
  rails,
) => [
  ...posts.map(([x, z, c]) => [RB(.13, .56, .13, .04), c || '#fffaf0', [x, .28, z]]),
  ...rails.flatMap(([x, z, a, c]) => [.2, .4].map((y) => [RB(1, .08, .06, .03), c ? lerpC(c, '#ffffff', .14) : '#fff4e2', [x, y, z], , [0, a, 0]])),
];
export const balloon =
  () => [
    [S(), '#ff7f8e', [0, 1.5, 0], [.36, .42, .36], , .2],
    [CO(), '#ff7f8e', [0, 1.08, 0], [.06, .09, .06]],
    [C(), '#fff', [0, .75, 0], [.008, .62, .008]],
    [RB(.42, .34, .42, .05), '#ffd66b', [0, .28, 0]],
    [RB(.44, .36, .1, .03), '#7a5bb0', [0, .28, 0]],
    [RB(.1, .36, .44, .03), '#7a5bb0', [0, .28, 0]],
    [S(), '#7a5bb0', [-.08, .48, 0], [.09, .05, .05], [0, 0, .4]],
    [S(), '#7a5bb0', [.08, .48, 0], [.09, .05, .05], [0, 0, -.4]],
  ];
export const cloud = (s) => {
  const R = seeded(s);
  return Array.from(
    { length: 6 },
    (_, i) => [S(), '#ffffff', [(i - 2.5) * .9, .3 * R() + (i > 0 && i < 5 ? .35 : 0), R() * .4], [1 + R() * .5, .7 + R() * .5, .8], , .12],
  );
};
export const drop = () => [[SS(), '#fff', [0, 0, 0], 1, , 0]];
export const heart =
  () => [
    [SS(), '#fff', [-.42, .3, 0], [.55, .55, .35], , 0],
    [SS(), '#fff', [.42, .3, 0], [.55, .55, .35], , 0],
    [CO(), '#fff', [0, -.42, 0], [.88, 1.15, .4], [Math.PI, 0, 0], 0],
  ];
// 내 모습을 만드는 look.js가 쓰는 조각들
export { C, CHEEK, CO, DARK, face, FD, HOLD, jar, LA, LE, lerpC, PR, rod, S, smile, SS, TO };
