-- 메인 화면의 '이번 주 교회 광고'. 주보마다 한 줄이고 마지막에 올린 광고를 보여준다
create table notices (
  id bigint generated always as identity primary key,
  week date not null unique,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 40),
  updated_at timestamptz not null default now()
);
