import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

// 개수와 번호는 숫자로, 날짜는 'YYYY-MM-DD' 글자 그대로 받는다
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1082, (v) => v);

let pool;
export const hasDatabase = () => !!process.env.DATABASE_URL;

function getPool() {
  if (!pool) {
    // 연결이 쉬는 동안에도 Vercel의 메모리 사용량(월 360GB시간)이 쌓이므로 1초만 둔다
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 1000, connectionTimeoutMillis: 15000 });
    pool.on('error', (e) => console.error('db pool', e.message));
    attachDatabasePool(pool);
  }
  return pool;
}

const wrap = (client) => {
  const rows = async (text, params) => (await client.query(text, params)).rows;
  return {
    rows,
    one: async (text, params) => (await rows(text, params))[0] ?? null,
    run: async (text, params) => (await client.query(text, params)).rowCount,
  };
};

export const db = {
  rows: (t, p) => wrap(getPool()).rows(t, p),
  one: (t, p) => wrap(getPool()).one(t, p),
  run: (t, p) => wrap(getPool()).run(t, p),
};

// 여러 변경을 한꺼번에 저장하거나 모두 취소한다
export async function tx(work) {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const result = await work(wrap(client));
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// 사진을 base64 글자로 준다. 기본 방식(16진수)은 두 배로 커지므로 전송량을 줄인다
export async function readPhoto(id, table = 'photos') {
  return (await db.one(`select encode(bytes, 'base64') as data from ${table} where id = $1`, [id]))?.data;
}
