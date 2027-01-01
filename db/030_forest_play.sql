-- 한 이웃에게 하루에 여러 번 물을 줄 수 있다. 몇 번까지인지는 server/forest.js가 센다
alter table forest_helps drop constraint forest_helps_owner_id_user_id_day_key;
create index forest_helps_day on forest_helps (owner_id, user_id, day);

-- 여럿이 달란트를 모아 피우는 모닥불. 숲마다 하나이고, 다 모이면 until까지 탄다
create table forest_fires (
  owner_id uuid primary key references users (id) on delete cascade,
  paid int not null default 0 check (paid >= 0),
  until timestamptz
);

-- 이웃에게 선물한 소품. 받는 사람의 화면이 마지막으로 받은 번호(state.gift) 뒤의 것을 소지품에 넣는다
create table forest_gifts (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  item text not null check (char_length(item) between 1 and 30),
  created_at timestamptz not null default now()
);
create index forest_gifts_owner on forest_gifts (owner_id, id);
create index forest_gifts_user on forest_gifts (user_id);

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off', 'sticker', 'poll_new', 'poll_end', 'forest_note', 'forest_thanks', 'forest_visit', 'forest_gift'));
