-- 프로필 사진. 바꿀 때마다 새 번호를 붙여 브라우저와 CDN에 남은 옛 사진이 보이지 않게 한다
create table avatars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references users (id) on delete cascade,
  bytes bytea not null check (octet_length(bytes) <= 200000)
);
alter table users add column avatar uuid references avatars (id) on delete set null;
