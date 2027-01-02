import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { WebSocketServer } from 'ws';
import { TALK_MAX } from '../shared/forest.js';
import { currentUser, readToken } from './auth.js';
import { db } from './db.js';
import { enter, stay } from './forest.js';
import { sameOrigin } from './rpc.js';

// 말씀의숲에서 함께 놀기. 같은 숲에 있는 사람들의 걸음, 말, 감정표현을 서로에게 그대로 전하고 아무것도 저장하지 않는다.
// 사람마다 다른 서버에 이어질 수 있어 Postgres의 NOTIFY로 서버끼리도 전한다. 받은 것이 올바른지는 받는 화면(src/forest/live.js)이 살핀다

const PATH = '/api/live';
const LIFE = 285000; // Vercel이 5분에 끊기 전에 먼저 닫는다. 화면은 그보다 앞서 새로 잇는다
const KINDS = new Set(['hi', 'me', 'who', 'go', 'at', 'look', 'say', 'emo', 'do']);
const BURST = 20; // 한꺼번에 보낼 수 있는 수와 1초마다 다시 차는 수
const REFILL = 8;
const ROOM_MAX = 30;
const BEAT = 20000; // 이어진 사람이 숲에 있다고 적는 간격
const ID = /^[0-9a-f-]{36}$/;

const here = randomUUID(); // 이 서버의 이름
const rooms = new Map(); // 숲 주인의 번호 → 이 서버에 이어진 사람들

function deliver(room, m) {
  const text = JSON.stringify(m);
  for (const one of rooms.get(room) ?? []) if (one.c !== m.c && (!m.to || m.to === one.c)) one.ws.send(text);
}
function tell(room, m) {
  deliver(room, m);
  db.run("select pg_notify('forest', $1)", [JSON.stringify({ i: here, r: room, m })]).catch((e) => console.error('live notify', e.message));
}

// 다른 서버에서 온 것을 듣는다. 이어진 사람이 있는 동안에만 연결을 둔다
let ear = null;
function listen() {
  return ear ??= (async () => {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL, keepAlive: true, connectionTimeoutMillis: 15000 });
    const mine = { client };
    const lost = () => {
      if (mine.done) return;
      mine.done = true;
      client.end().catch(() => {});
      ear = null;
      if (rooms.size) setTimeout(() => rooms.size && listen().then(greet, () => {}), 2000);
    };
    client.on('error', lost);
    client.on('end', lost);
    client.on('notification', ({ payload }) => {
      const { i, r, m } = JSON.parse(payload);
      if (i !== here) deliver(r, m);
    });
    try {
      await client.connect();
      await client.query('listen forest');
    } catch (e) {
      console.error('live listen', e.message);
      lost();
      throw e;
    }
    return mine;
  })();
}
function hush() {
  if (rooms.size || !ear) return;
  const old = ear;
  ear = null;
  old.then((mine) => {
    mine.done = true;
    return mine.client.end();
  }).catch(() => {});
}
// 이어진 사람들이 숲에 있다고 대신 적어, 화면이 따로 묻지 않아도 되게 한다. 다른 숲까지 더해 함께 있는 사람의 수도 알려 준다
let beat = null;
async function tick() {
  const all = [...rooms].flatMap(([room, ones]) => [...ones].map((one) => [one, room]));
  const n = await stay(all.map(([one, room]) => [one.id, room]));
  for (const [one] of all) one.ws.send(JSON.stringify({ t: 'near', n: n - 1 }));
}
// 들을 준비가 되었다고 알린다. 화면은 이것을 받고 인사(hi)를 보낸다
const ready = (one) => one.ws.send(JSON.stringify({ t: 'ok', c: one.c }));
const greet = () => rooms.forEach((all) => all.forEach(ready));

async function check(req) {
  const origin = req.headers.origin;
  const request = { headers: new Headers(Object.entries(req.headers).map(([k, v]) => [k, String(v)])) };
  const room = new URL(req.url, 'http://x').searchParams.get('room') ?? '';
  if (!origin || !sameOrigin(request) || !ID.test(room)) return 403;
  const user = await currentUser(readToken(request));
  if (user?.status !== 'approved') return 401;
  await enter(user);
  if ((rooms.get(room)?.size ?? 0) >= ROOM_MAX) return 503;
  await stay([[user.id, room]]);
  req.who = { id: user.id, name: user.name, room };
  return 0;
}

function join(ws, { id, name, room }) {
  const one = { ws, id, c: randomUUID() };
  const stamp = { c: one.c, id, name };
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(one);
  beat ??= setInterval(() => tick().catch((e) => console.error('live beat', e.message)), BEAT);

  let left = BURST, last = Date.now();
  ws.on('message', (data) => {
    const now = Date.now();
    left = Math.min(BURST, left + (now - last) / 1000 * REFILL);
    last = now;
    if (left < 1) return;
    left--;
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (!m || !KINDS.has(m.t)) return;
    if (m.t === 'say') {
      const text = typeof m.m === 'string' ? [...m.m.trim()].slice(0, TALK_MAX).join('') : '';
      if (!text) return;
      m = { t: 'say', m: text };
    }
    tell(room, { ...m, ...stamp });
  });
  const end = setTimeout(() => ws.close(1000), LIFE);
  ws.on('error', () => {});
  ws.on('close', () => {
    clearTimeout(end);
    const all = rooms.get(room);
    all.delete(one);
    if (!all.size) rooms.delete(room);
    tell(room, { t: 'bye', ...stamp });
    if (!rooms.size) {
      clearInterval(beat);
      beat = null;
    }
    hush();
  });
  listen().then(() => ws.readyState === ws.OPEN && ready(one), () => ws.close(1011));
}

export function attach(server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
    verifyClient: ({ req }, done) => check(req).then((no) => done(!no, no), (e) => done(false, e.status ?? 503)),
  });
  server.on('upgrade', (req, socket, head) => {
    // 로컬에서는 vite도 같은 서버에서 WebSocket을 쓴다
    if (new URL(req.url, 'http://x').pathname === PATH) wss.handleUpgrade(req, socket, head, (ws) => join(ws, req.who));
  });
}
