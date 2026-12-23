-- 사랑이톡 데이터베이스. 배포할 때 scripts/migrate.mjs가 한 번만 실행한다.

-- 공동체, 목장, 기타모임을 한 테이블에 둔다. 목장의 parent_id가 공동체다
create table groups (
  id bigint generated always as identity primary key,
  type text not null check (type in ('community', 'farm', 'club')),
  parent_id bigint references groups (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  leader text not null default '' check (char_length(leader) <= 20),
  description text not null default '' check (char_length(description) <= 100),
  owner_id uuid,
  created_at timestamptz not null default now(),
  check ((type = 'farm') = (parent_id is not null)),
  check ((type = 'club') = (owner_id is not null))
);
create unique index groups_name on groups (type, coalesce(parent_id, 0), name);
create index groups_parent on groups (parent_id);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 3 and 200),
  password_hash text not null,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'approved', 'blocked')),
  is_admin boolean not null default false,
  farm_id bigint references groups (id) on delete restrict,
  talent integer not null default 0 check (talent >= 0),
  created_at timestamptz not null default now()
);
create index users_farm on users (farm_id);
alter table groups add foreign key (owner_id) references users (id) on delete cascade;

-- 로그인 표는 해시만 저장한다
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null
);
create index sessions_user on sessions (user_id);

create table attempts (
  key text not null,
  at timestamptz not null default now()
);
create index attempts_key on attempts (key, at);

-- 기타모임 가입. 목장과 공동체는 users.farm_id로 정해진다
create table members (
  group_id bigint not null references groups (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  status text not null default 'wait' check (status in ('wait', 'in')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index members_user on members (user_id);

-- 주차별 게시판. 주일 설교 하나가 게시판 하나가 된다
create table sermons (
  id bigint generated always as identity primary key,
  preached_on date not null unique,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  subtitle text not null default '' check (char_length(subtitle) <= 100),
  passage text not null check (char_length(btrim(passage)) between 1 and 60),
  scripture text not null default '' check (char_length(scripture) <= 20000),
  summary text not null default '' check (char_length(summary) <= 20000),
  created_at timestamptz not null default now()
);

create table photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users (id) on delete cascade,
  bytes bytea not null check (octet_length(bytes) <= 3145728),
  created_at timestamptz not null default now()
);
create index photos_owner on photos (owner_id);

create table posts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('morning', 'thanks', 'share', 'comm')),
  author_id uuid not null references users (id) on delete cascade,
  sermon_id bigint references sermons (id) on delete restrict,
  group_id bigint references groups (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 60),
  ref text not null default '' check (char_length(ref) <= 60),
  body text not null default '' check (char_length(body) <= 3000),
  items text[] not null default '{}' check (cardinality(items) <= 10 and char_length(array_to_string(items, '')) <= 2000),
  place text not null default '' check (char_length(place) <= 60),
  photo_id uuid unique references photos (id) on delete set null,
  sticker text,
  cards text[] not null default '{}' check (cardinality(cards) <= 6),
  is_private boolean not null default false,
  share_status text not null default 'open' check (share_status in ('open', 'reserved', 'done')),
  created_at timestamptz not null default now(),
  check ((kind = 'morning') = (sermon_id is not null)),
  check ((kind = 'comm') = (group_id is not null)),
  check (kind in ('morning', 'thanks') or not is_private),
  check (
    (kind = 'morning' and btrim(body) <> '')
    or (kind = 'thanks' and cardinality(items) > 0)
    or (kind = 'share' and btrim(title) <> '')
    or kind = 'comm'
  )
);
create index posts_feed on posts (kind, created_at desc);
create index posts_board on posts (sermon_id, created_at desc) where sermon_id is not null;
create index posts_group on posts (group_id, created_at desc) where group_id is not null;
create index posts_author on posts (author_id);

create table comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references posts (id) on delete cascade,
  author_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_post on comments (post_id, id);
create index comments_author on comments (author_id);

create table likes (
  post_id bigint not null references posts (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  primary key (post_id, user_id)
);
create index likes_user on likes (user_id);

create table messages (
  id bigint generated always as identity primary key,
  group_id bigint not null references groups (id) on delete cascade,
  author_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index messages_group on messages (group_id, id);
create index messages_author on messages (author_id);

-- 단체 채팅을 어디까지 읽었는지
create table reads (
  group_id bigint not null references groups (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  last_id bigint not null default 0,
  primary key (group_id, user_id)
);
create index reads_user on reads (user_id);

create table notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  actor_id uuid not null references users (id) on delete cascade,
  kind text not null check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept')),
  post_id bigint references posts (id) on delete cascade,
  group_id bigint references groups (id) on delete cascade,
  item text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user on notifications (user_id, id desc);
create index notifications_post on notifications (post_id);
create index notifications_actor on notifications (actor_id);
create index notifications_group on notifications (group_id);

-- 달란트를 받고 쓴 내역. 잔액은 users.talent
create table ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  rule text,
  note text not null,
  amount integer not null,
  created_at timestamptz not null default now()
);
create index ledger_user on ledger (user_id, id desc);

create table inventory (
  user_id uuid not null references users (id) on delete cascade,
  item text not null,
  qty integer not null check (qty >= 0),
  primary key (user_id, item)
);

create table gifts (
  id bigint generated always as identity primary key,
  from_id uuid not null references users (id) on delete cascade,
  to_id uuid not null references users (id) on delete cascade,
  item text not null,
  body text not null default '' check (char_length(body) <= 200),
  created_at timestamptz not null default now()
);
create index gifts_from on gifts (from_id);
create index gifts_to on gifts (to_id);
