// 배포할 때 데이터베이스 표를 만들거나 고친다. 이미 실행한 파일은 건너뛴다.
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log('데이터베이스가 아직 연결되지 않아 건너뜁니다. Vercel의 Storage에서 Neon을 연결한 뒤 다시 배포해주세요.');
} else if (process.env.VERCEL_ENV === 'preview') {
  console.log('미리보기 배포에서는 데이터베이스를 바꾸지 않습니다.');
} else {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('begin');
    await client.query("select pg_advisory_xact_lock(hashtext('migrate'))");
    await client.query('create table if not exists migrations (name text primary key, at timestamptz not null default now())');
    const done = new Set((await client.query('select name from migrations')).rows.map((r) => r.name));
    const dir = new URL('../db/', import.meta.url);
    for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await client.query(await readFile(new URL(name, dir), 'utf8'));
      await client.query('insert into migrations (name) values ($1)', [name]);
      console.log(`적용: ${name}`);
    }
    await client.query('commit');
    console.log('데이터베이스 준비 완료');
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    await client.end();
  }
}
