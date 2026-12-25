-- 운행자로 자원한 사람. 시간표에서 '운행자 필요'인 차량(rides.cars의 need)마다 한 사람, 한 사람은 운행마다 한 대
create table ride_drivers (
  ride_id bigint not null references rides (id) on delete cascade,
  car text not null,
  user_id uuid not null references users (id) on delete cascade,
  phone text not null default '' check (char_length(phone) <= 20),
  created_at timestamptz not null default now(),
  primary key (ride_id, car),
  unique (ride_id, user_id)
);
create index ride_drivers_user on ride_drivers (user_id);
