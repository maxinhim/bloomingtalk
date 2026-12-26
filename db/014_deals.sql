-- 나눔 채팅. 물건 하나와 받고 싶은 사람 하나마다 방이 따로 있다. 글이 지워져도 대화는 남도록 제목을 적어 둔다
create table deals (
  id bigint generated always as identity primary key,
  post_id bigint references posts (id) on delete set null,
  title text not null,
  giver_id uuid not null references users (id) on delete cascade,
  taker_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, taker_id),
  check (giver_id <> taker_id)
);
create index deals_giver on deals (giver_id);
create index deals_taker on deals (taker_id);

create table deal_messages (
  id bigint generated always as identity primary key,
  deal_id bigint not null references deals (id) on delete cascade,
  author_id uuid not null references users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index deal_messages_deal on deal_messages (deal_id, id);
create index deal_messages_author on deal_messages (author_id);

-- 나눔 채팅을 어디까지 읽었는지
create table deal_reads (
  deal_id bigint not null references deals (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  last_id bigint not null default 0,
  primary key (deal_id, user_id)
);
create index deal_reads_user on deal_reads (user_id);
