-- 차량 운행. 예배나 행사마다 한 줄이고, 관리자가 만들면 메인 화면에서 신청을 받는다
create table rides (
  id bigint generated always as identity primary key,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  day date not null,
  starts text not null default '' check (starts ~ '^(([01]\d|2[0-3]):[0-5]\d)?$'),
  note text not null default '' check (char_length(note) <= 500),
  is_open boolean not null default true,
  -- 확정한 시간표: [{id, name, area, driver, phone, stops: [{id, place, time}]}]. version이 0이면 아직 확정하지 않았다
  cars jsonb not null default '[]' check (jsonb_typeof(cars) = 'array' and jsonb_array_length(cars) <= 20),
  back text not null default '' check (char_length(back) <= 300),
  version integer not null default 0,
  planned_at timestamptz,
  created_at timestamptz not null default now()
);
create index rides_day on rides (day);

-- 운행 신청. 한 사람이 운행마다 하나씩 내고, stop은 배정된 정류장의 id다
create table ride_asks (
  id bigint generated always as identity primary key,
  ride_id bigint not null references rides (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  place text not null check (char_length(btrim(place)) between 1 and 40),
  people integer not null default 1 check (people between 1 and 20),
  goes_home boolean not null default false,
  note text not null default '' check (char_length(note) <= 100),
  stop text,
  rev integer not null default 0,
  created_at timestamptz not null default now(),
  unique (ride_id, user_id)
);
create index ride_asks_user on ride_asks (user_id);

-- 운행 알림. ride_off는 운행이 취소된 것이라 이어진 운행이 없다
alter table notifications add column ride_id bigint references rides (id) on delete cascade;
create index notifications_ride on notifications (ride_id) where ride_id is not null;
alter table notifications drop constraint notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'reply', 'gift', 'apply', 'accept', 'ride_ask', 'ride_plan', 'ride_off'));
