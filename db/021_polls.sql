-- 각종투표. 관리자가 올리고 교인이 참여한다. ends_at이 지나거나 관리자가 closed_at을 적으면 끝난다
create table polls (
  id bigint generated always as identity primary key,
  author_id uuid references users (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  kind text not null check (kind in ('text', 'date')),
  is_multi boolean not null default false,
  is_anon boolean not null default false,
  can_add boolean not null default false,
  ends_at timestamptz,
  closed_at timestamptz,
  -- 끝났다고 알렸는지
  told boolean not null default false,
  created_at timestamptz not null default now()
);
create index polls_author on polls (author_id);
create index polls_due on polls (ends_at) where not told;

-- 투표 항목. 날짜 투표의 label은 'YYYY-MM-DD'이다
create table poll_options (
  id bigint generated always as identity primary key,
  poll_id bigint not null references polls (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  unique (poll_id, label),
  unique (poll_id, id)
);

create table poll_photos (
  id uuid primary key default gen_random_uuid(),
  option_id bigint not null unique references poll_options (id) on delete cascade,
  bytes bytea not null check (octet_length(bytes) <= 160000)
);

create table poll_votes (
  poll_id bigint not null,
  option_id bigint not null,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (option_id, user_id),
  foreign key (poll_id, option_id) references poll_options (poll_id, id) on delete cascade
);
create index poll_votes_poll on poll_votes (poll_id, user_id);
create index poll_votes_user on poll_votes (user_id);

alter table notifications add column poll_id bigint references polls (id) on delete cascade;
create index notifications_poll on notifications (poll_id) where poll_id is not null;
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off', 'sticker', 'poll_new', 'poll_end'));
