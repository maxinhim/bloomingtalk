-- 교육부서: 목장 없이 공동체처럼 고르는 모임. users.farm_id로 소속을 적을 수 있게 화면에 보이지 않는 자리('교인', '담당 교역자')를 하나씩 둔다
alter table groups add column is_dept boolean not null default false check (not is_dept or type <> 'club');
create unique index groups_dept on groups (parent_id) where is_dept and type = 'farm' and not is_pastor;
-- 편성을 아직 넣지 않은 곳에는 초기 자료를 불러올 때 함께 만든다
insert into groups (type, name, is_dept)
select 'community', d.name, true from unnest(array['영아부', '유치부', '초등1부', '초등2부', '청소년부']) with ordinality d (name, n)
where exists (select 1 from groups where type = 'community') order by d.n
on conflict do nothing;
insert into groups (type, parent_id, name, is_pastor, is_dept)
select 'farm', g.id, s.name, s.pastor, true from groups g cross join (values ('교인', false), ('담당 교역자', true)) s (name, pastor)
where g.type = 'community' and g.is_dept order by g.id, s.pastor;

-- 대표 관리자가 정한 교역자 명칭(예: 전도사). 비어 있지 않으면 교역자다. 맡은 부서가 없어도 된다
alter table users add column pastor_title text not null default '' check (char_length(pastor_title) <= 20);
