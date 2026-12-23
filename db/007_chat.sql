-- 물건나눔 글의 연락처
alter table posts add column contact text not null default '' check (char_length(contact) <= 60);

-- 1:1 채팅
create table directs (
  id bigint generated always as identity primary key,
  from_id uuid not null references users (id) on delete cascade,
  to_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index directs_pair on directs (least(from_id, to_id), greatest(from_id, to_id), id);
create index directs_from on directs (from_id);
create index directs_to on directs (to_id, from_id, id);

-- 1:1 채팅을 어디까지 읽었는지
create table direct_reads (
  user_id uuid not null references users (id) on delete cascade,
  other_id uuid not null references users (id) on delete cascade,
  last_id bigint not null default 0,
  primary key (user_id, other_id)
);

-- 휴대폰 알림을 켠 기기. 로그아웃하면 함께 지워진다
create table push_devices (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null references users (id) on delete cascade,
  session_hash text not null references sessions (token_hash) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100)
);
create index push_devices_user on push_devices (user_id);
create index push_devices_session on push_devices (session_hash);

-- 알림을 보낼 때 쓰는 열쇠. 처음 필요할 때 서버가 한 번 만든다
create table push_key (
  one boolean primary key default true check (one),
  public text not null,
  private text not null
);
