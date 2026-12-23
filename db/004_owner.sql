-- 대표 관리자: 앱을 연 뒤 가장 먼저 가입한 관리자. 다른 관리자를 지정하고 해제할 수 있는 한 사람이다
alter table users add column is_owner boolean not null default false check (not is_owner or is_admin);
create unique index users_owner on users (is_owner) where is_owner;
update users set is_owner = true where id = (select id from users where is_admin order by created_at limit 1);
