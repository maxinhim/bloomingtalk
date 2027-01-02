-- 금주의 낚시 왕. 사람마다 그 주에 낚은 가장 큰 물고기 하나만 적는다.
-- week는 그 주를 마감하는 토요일이다. 토요일 밤 10시부터는 다음 주로 친다. place는 마감한 뒤의 등수(승인되지 않은 사람은 0)이고, 비어 있으면 아직 마감하지 않은 것이다
create table fish_catches (
  week date not null,
  user_id uuid not null references users (id) on delete cascade,
  cm numeric(4, 1) not null check (cm between 1 and 100),
  fish text not null check (fish ~ '^[a-z]{2,20}$'),
  at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  place int,
  primary key (week, user_id)
);
create index fish_catches_user on fish_catches (user_id);
create index fish_catches_open on fish_catches (week) where place is null;

alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off', 'sticker', 'poll_new', 'poll_end', 'forest_note', 'forest_thanks', 'forest_visit', 'forest_gift', 'fish_king'));
