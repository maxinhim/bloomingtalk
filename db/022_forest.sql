-- 말씀의숲. 교인마다 숲이 하나씩 있고, 숲의 모습은 화면(src/forest)이 정한 그대로 state에 담는다.
-- rev는 저장할 때마다 늘어나는 번호, tab과 n은 마지막으로 저장한 창과 그 창에서 몇 번째 저장인지, bill은 그 창에서 어디까지 달란트를 치렀는지,
-- help는 이웃이 준 물을 어디까지 받았는지
create table forests (
  user_id uuid primary key references users (id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  rev integer not null default 1,
  tab text not null check (char_length(tab) between 1 and 40),
  n integer not null,
  bill integer not null default 0,
  help bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- 이웃 숲의 게시판에 붙인 포스트잇. paper, pen, sticker는 종이 색, 글씨, 스티커
create table forest_notes (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users (id) on delete cascade,
  author_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 60),
  paper smallint not null default 0,
  pen smallint not null default 0,
  sticker text,
  thanked boolean not null default false,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index forest_notes_owner on forest_notes (owner_id, id desc);
create index forest_notes_author on forest_notes (author_id);

-- 이웃 밭에 준 물. 한 사람이 한 숲에 하루 한 번
create table forest_helps (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  plot smallint not null check (plot between 0 and 7),
  crop text not null,
  day date not null default ((now() at time zone 'Asia/Seoul')::date),
  created_at timestamptz not null default now(),
  unique (owner_id, user_id, day)
);
create index forest_helps_owner on forest_helps (owner_id, id);
create index forest_helps_user on forest_helps (user_id);

-- 대표 관리자가 모든 교인에게 열기 전에는 대표 관리자에게만 보인다. 늘 한 줄만 둔다
create table forest_settings (
  only_row boolean primary key default true check (only_row),
  is_open boolean not null default false
);
insert into forest_settings default values;

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off', 'sticker', 'poll_new', 'poll_end', 'forest_note', 'forest_thanks'));
