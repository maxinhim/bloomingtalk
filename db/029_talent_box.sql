-- 내 달란트함. talent_at은 마지막으로 달란트를 받은 때, talent_seen은 마지막으로 달란트함을 연 때다. 그 뒤에 받은 것이 있으면 새 달란트 표시를 띄운다
alter table users add column talent_at timestamptz;
alter table users add column talent_seen timestamptz not null default now();
-- 목장·공동체 사람이 글을 써서 받은 달란트 가운데 아직 화면에서 알리지 않은 것
alter table users add column gift_new integer not null default 0;
-- 글쓴이마다 종류별로 하루에 한 번만 나누게 적어 둔다. 글을 지웠다가 다시 써도 또 나누지 않는다
create table post_gifts (
  author_id uuid not null references users (id) on delete cascade,
  kind text not null,
  day date not null,
  primary key (author_id, kind, day)
);
-- 나눔으로 받은 것은 사람마다 하루에 한 줄로 더해 적어 저장 용량을 아낀다
create unique index ledger_gift on ledger (user_id, rule, day) where rule in ('farm', 'community');
