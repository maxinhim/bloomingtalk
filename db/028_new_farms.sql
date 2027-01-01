-- 새해 목장 명단. 명단에서 빠진 목장은 글과 대화, 소속된 교인을 그대로 둔 채 고를 수만 없게 한다(is_old)
alter table groups add column is_old boolean not null default false check (not is_old or type = 'farm');
-- 명단에 적힌 순서. 비어 있으면(화면에서 더한 목장) 맨 뒤에 온다
alter table groups add column seq integer;

-- 새 목장을 고르라는 안내 창. 명단을 넣은 때(since)부터 일주일(until) 동안, 그 뒤로 아직 목장을 고르지 않은 교인에게 띄운다
create table farm_news (
  one boolean primary key default true check (one),
  year integer not null,
  since timestamptz not null default now(),
  until timestamptz not null default now() + interval '7 days'
);
alter table users add column farm_at timestamptz; -- 목장을 마지막으로 고른 때
