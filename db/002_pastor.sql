-- 공동체마다 목장 명단에 '담당 교역자'를 둔다. 목장처럼 고를 수 있지만 따로 모임이 생기지는 않는다
alter table groups add column is_pastor boolean not null default false check (not is_pastor or type = 'farm');
create unique index groups_pastor on groups (parent_id) where is_pastor;
insert into groups (type, parent_id, name, is_pastor)
select 'farm', id, '담당 교역자', true from groups where type = 'community' order by id;
