-- 시간표를 빨리 짜도록 확정할 때마다 남겨 두는 운행자와 코스. 관리자만 본다. 운행을 지워도 남고, 관리자가 목록에서 뺄 수 있다
create table ride_people (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 20),
  phone text not null default '' check (char_length(phone) <= 20),
  used_at timestamptz not null default now(),
  unique (name, phone)
);
-- 코스는 예배 이름, 차량 이름, 방면이 같으면 하나로 보고 마지막 것을 둔다
create table ride_courses (
  id bigint generated always as identity primary key,
  title text not null,
  name text not null,
  area text not null default '',
  starts text not null default '',
  -- 운행 시간표의 차량 하나와 모양이 같다
  car jsonb not null,
  used_at timestamptz not null default now(),
  unique (title, name, area)
);

-- 이미 확정한 시간표에서 옮겨 담는다
insert into ride_people (name, phone, used_at)
select c->>'driver', c->>'phone', max(coalesce(r.planned_at, r.created_at)) from rides r, jsonb_array_elements(r.cars) c
where r.version > 0 and c->>'driver' <> '' group by 1, 2;
delete from ride_people p where phone = '' and exists (select 1 from ride_people x where x.name = p.name and x.phone <> '');
insert into ride_courses (title, name, area, starts, car, used_at)
select distinct on (r.title, c->>'name', c->>'area') r.title, c->>'name', c->>'area', r.starts, c, coalesce(r.planned_at, r.created_at)
from rides r, jsonb_array_elements(r.cars) c
where r.version > 0 and jsonb_array_length(c->'stops') > 0
order by r.title, c->>'name', c->>'area', r.planned_at desc nulls last;
